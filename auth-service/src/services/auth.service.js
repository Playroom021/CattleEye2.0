const crypto = require('crypto');
const argon2 = require('argon2');
const { authenticator } = require('otplib');
const QRCode = require('qrcode');

const env = require('../config/env');
const User = require('../models/User');
const RefreshToken = require('../models/RefreshToken');
const AppError = require('../utils/AppError');
const mailer = require('../utils/mailer');
const { sha256, encrypt, decrypt } = require('../utils/crypto');
const { signAccessToken, generateOpaqueToken } = require('../utils/tokens');

authenticator.options = { window: 1 }; // accept the previous/next 30-s code (clock drift)

const DAY = 86_400_000;
const REUSE_GRACE_MS = 10_000; // two browser tabs refreshing at once must not look like theft
// OWASP-recommended Argon2id parameters
const HASH_OPTS = { type: argon2.argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 };

const hashPassword = (pw) => argon2.hash(pw, HASH_OPTS);
const verifyPassword = (hash, pw) => argon2.verify(hash, pw).catch(() => false);

let dummyHash;
const getDummyHash = async () => (dummyHash ||= await hashPassword('dummy-password-for-timing-equalisation'));

const invalidCreds = (msg = 'Invalid credentials, or the account is temporarily locked') =>
  AppError.unauthorized(msg, 'INVALID_CREDENTIALS');

const publicUser = (u) => ({
  id: u.id,
  name: u.name,
  email: u.email,
  role: u.role,
  isEmailVerified: u.isEmailVerified,
  twoFactorEnabled: u.twoFactorEnabled,
});

const newOneTimeToken = (ttlMs) => {
  const { raw, hash } = generateOpaqueToken();
  return { raw, hash, expires: new Date(Date.now() + ttlMs) };
};

// ─────────────────────────── Sessions ───────────────────────────
async function issueSession(user, ctx, { family = crypto.randomUUID(), familyExpiresAt } = {}) {
  const now = Date.now();
  familyExpiresAt = familyExpiresAt || new Date(now + env.SESSION_MAX_DAYS * DAY);
  const expiresAt = new Date(Math.min(now + env.REFRESH_TOKEN_TTL_DAYS * DAY, familyExpiresAt.getTime()));
  const { raw, hash } = generateOpaqueToken();

  await RefreshToken.create({
    user: user._id,
    tokenHash: hash,
    family,
    expiresAt,
    familyExpiresAt,
    ip: ctx.ip,
    userAgent: ctx.userAgent,
  });

  return { accessToken: signAccessToken(user, family), refreshToken: raw, refreshExpiresAt: expiresAt };
}

const revokeAllSessions = (userId, reason) =>
  RefreshToken.updateMany({ user: userId, revokedAt: null }, { revokedAt: new Date(), revokedReason: reason });

// ─────────────────────────── Register / verify ───────────────────────────
// Always behaves the same whether or not the e-mail exists (no account enumeration).
async function register({ name, email, password }, ctx) {
  const passwordHash = await hashPassword(password); // hash first -> similar timing in both branches
  const existing = await User.findOne({ email }).select('_id');
  if (existing) {
    mailer.sendAccountExistsEmail(email, ctx.clientUrl);
    return;
  }

  const verify = newOneTimeToken(DAY);
  try {
    await User.create({
      name,
      email,
      passwordHash,
      isEmailVerified: !env.REQUIRE_EMAIL_VERIFICATION,
      emailVerifyTokenHash: verify.hash,
      emailVerifyExpires: verify.expires,
    });
  } catch (e) {
    if (e.code === 11000) return; // lost a race with a parallel sign-up – same silent outcome
    throw e;
  }
  if (env.REQUIRE_EMAIL_VERIFICATION) mailer.sendVerificationEmail(email, verify.raw, ctx.clientUrl);
}

async function verifyEmail(token) {
  const user = await User.findOne({
    emailVerifyTokenHash: sha256(token),
    emailVerifyExpires: { $gt: new Date() },
  });
  if (!user) throw AppError.badRequest('Verification link is invalid or expired', 'INVALID_TOKEN');
  user.isEmailVerified = true;
  user.emailVerifyTokenHash = undefined;
  user.emailVerifyExpires = undefined;
  await user.save();
}

async function resendVerification(email, ctx) {
  const user = await User.findOne({ email });
  if (!user || user.isEmailVerified || !user.isActive) return;
  const verify = newOneTimeToken(DAY);
  user.emailVerifyTokenHash = verify.hash;
  user.emailVerifyExpires = verify.expires;
  await user.save();
  mailer.sendVerificationEmail(email, verify.raw, ctx.clientUrl);
}

// ─────────────────────────── Login ───────────────────────────
async function registerFailure(userId) {
  const u = await User.findByIdAndUpdate(userId, { $inc: { failedLoginAttempts: 1 } }, { new: true });
  if (u && u.failedLoginAttempts >= env.MAX_LOGIN_ATTEMPTS) {
    await User.updateOne(
      { _id: userId },
      { $set: { lockUntil: new Date(Date.now() + env.LOCK_MINUTES * 60_000), failedLoginAttempts: 0 } }
    );
  }
}

// Verifies a TOTP code or a one-time recovery code. May modify `user` (caller saves).
function verifySecondFactor(user, code) {
  if (/^\d{6}$/.test(code)) {
    const delta = authenticator.checkDelta(code, decrypt(user.twoFactorSecretEnc));
    if (delta === null) return false;
    const step = Math.floor(Date.now() / 30_000) + delta;
    if (step <= (user.twoFactorLastStep ?? -1)) return false; // already used
    user.twoFactorLastStep = step;
    return true;
  }
  const normalized = code.replace(/[\s-]/g, '').toLowerCase();
  const idx = user.recoveryCodeHashes.indexOf(sha256(normalized));
  if (idx === -1) return false;
  user.recoveryCodeHashes.splice(idx, 1); // single use
  return true;
}

async function login({ email, password, code }, ctx) {
  const user = await User.findOne({ email }).select('+passwordHash +twoFactorSecretEnc +twoFactorLastStep +recoveryCodeHashes');

  // Always do one Argon2 verification (real or dummy hash) so timing does not reveal if the user exists
  const valid = await verifyPassword(user ? user.passwordHash : await getDummyHash(), password);

  if (!user || !user.isActive) throw invalidCreds();
  if (user.lockUntil && user.lockUntil > new Date()) throw invalidCreds();
  if (!valid) {
    await registerFailure(user._id);
    throw invalidCreds();
  }
  if (env.REQUIRE_EMAIL_VERIFICATION && !user.isEmailVerified) {
    throw AppError.forbidden('Please verify your email address before logging in', 'EMAIL_NOT_VERIFIED');
  }

  if (user.twoFactorEnabled) {
    if (!code) return { twoFactorRequired: true };
    if (!verifySecondFactor(user, code)) {
      await registerFailure(user._id);
      throw invalidCreds('Invalid two-factor code');
    }
  }

  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  user.lastLoginAt = new Date();
  user.lastLoginIp = ctx.ip;
  await user.save();

  return { user: publicUser(user), ...(await issueSession(user, ctx)) };
}

// ─────────────────────────── Refresh (rotation + reuse detection) ───────────────────────────
async function refresh(rawToken, ctx) {
  const stored = await RefreshToken.findOne({ tokenHash: sha256(rawToken) });
  if (!stored) throw AppError.unauthorized('Invalid session', 'INVALID_SESSION');

  if (stored.revokedAt) {
    // A token that was already used/revoked is being presented again => possible theft.
    // Kill the whole family (unless it is just a harmless double-click / two-tab race).
    if (Date.now() - stored.revokedAt.getTime() > REUSE_GRACE_MS) {
      await RefreshToken.updateMany(
        { family: stored.family, revokedAt: null },
        { revokedAt: new Date(), revokedReason: 'reuse_detected' }
      );
    }
    throw AppError.unauthorized('Invalid session', 'INVALID_SESSION');
  }

  const now = new Date();
  if (stored.expiresAt <= now || stored.familyExpiresAt <= now) {
    throw AppError.unauthorized('Session expired', 'SESSION_EXPIRED');
  }

  const user = await User.findById(stored.user);
  if (!user || !user.isActive) throw AppError.unauthorized('Invalid session', 'INVALID_SESSION');

  // Atomic "claim": only one concurrent request can rotate this token
  const claimed = await RefreshToken.findOneAndUpdate(
    { _id: stored._id, revokedAt: null },
    { revokedAt: now, revokedReason: 'rotated' }
  );
  if (!claimed) throw AppError.unauthorized('Invalid session', 'INVALID_SESSION');

  const session = await issueSession(user, ctx, { family: stored.family, familyExpiresAt: stored.familyExpiresAt });
  return { user: publicUser(user), ...session };
}

async function logout(rawToken) {
  if (!rawToken) return;
  const stored = await RefreshToken.findOne({ tokenHash: sha256(rawToken) });
  if (!stored) return;
  await RefreshToken.updateMany(
    { family: stored.family, revokedAt: null },
    { revokedAt: new Date(), revokedReason: 'logout' }
  );
}

async function logoutAll(userId) {
  await User.updateOne({ _id: userId }, { $inc: { tokenVersion: 1 } }); // kills access tokens now
  await revokeAllSessions(userId, 'logout_all');
}

// ─────────────────────────── Password flows ───────────────────────────
async function forgotPassword(email, ctx) {
  const user = await User.findOne({ email });
  if (!user || !user.isActive) return; // same response either way
  const reset = newOneTimeToken(30 * 60_000);
  user.passwordResetTokenHash = reset.hash;
  user.passwordResetExpires = reset.expires;
  await user.save();
  mailer.sendPasswordResetEmail(email, reset.raw, ctx.clientUrl);
}

async function resetPassword({ token, password }) {
  const user = await User.findOne({
    passwordResetTokenHash: sha256(token),
    passwordResetExpires: { $gt: new Date() },
  });
  if (!user) throw AppError.badRequest('Reset link is invalid or expired', 'INVALID_TOKEN');

  user.passwordHash = await hashPassword(password);
  user.passwordChangedAt = new Date();
  user.passwordResetTokenHash = undefined;
  user.passwordResetExpires = undefined;
  user.failedLoginAttempts = 0;
  user.lockUntil = undefined;
  user.tokenVersion += 1; // every access token dies immediately
  user.isEmailVerified = true; // they proved ownership of the mailbox
  await user.save();
  await revokeAllSessions(user._id, 'password_change');
  mailer.sendPasswordChangedEmail(user.email);
}

async function changePassword(userId, { currentPassword, newPassword }, ctx) {
  const user = await User.findById(userId).select('+passwordHash');
  if (!user || !(await verifyPassword(user.passwordHash, currentPassword))) {
    throw AppError.unauthorized('Current password is incorrect', 'INVALID_CREDENTIALS');
  }
  if (await verifyPassword(user.passwordHash, newPassword)) {
    throw AppError.badRequest('New password must be different from the current one', 'PASSWORD_REUSE');
  }
  user.passwordHash = await hashPassword(newPassword);
  user.passwordChangedAt = new Date();
  user.tokenVersion += 1;
  await user.save();
  await revokeAllSessions(user._id, 'password_change');
  mailer.sendPasswordChangedEmail(user.email);
  return { user: publicUser(user), ...(await issueSession(user, ctx)) }; // keep THIS device logged in
}

// ─────────────────────────── Two-factor (TOTP) ───────────────────────────
async function setup2FA(userId) {
  const user = await User.findById(userId).select('+twoFactorSecretEnc');
  if (user.twoFactorEnabled) throw AppError.conflict('Two-factor authentication is already enabled', 'ALREADY_ENABLED');
  const secret = authenticator.generateSecret();
  user.twoFactorSecretEnc = encrypt(secret);
  await user.save();
  const otpauthUrl = authenticator.keyuri(user.email, env.APP_NAME, secret);
  return { secret, otpauthUrl, qrCodeDataUrl: await QRCode.toDataURL(otpauthUrl) };
}

async function enable2FA(userId, code) {
  const user = await User.findById(userId).select('+twoFactorSecretEnc +twoFactorLastStep +recoveryCodeHashes');
  if (user.twoFactorEnabled) throw AppError.conflict('Two-factor authentication is already enabled', 'ALREADY_ENABLED');
  if (!user.twoFactorSecretEnc) throw AppError.badRequest('Call /2fa/setup first', 'SETUP_REQUIRED');
  if (!verifySecondFactor(user, code)) throw AppError.badRequest('Invalid code', 'INVALID_CODE');

  const recoveryCodes = Array.from({ length: 8 }, () => {
    const c = crypto.randomBytes(6).toString('hex');
    return `${c.slice(0, 6)}-${c.slice(6)}`;
  });
  user.recoveryCodeHashes = recoveryCodes.map((c) => sha256(c.replace('-', '')));
  user.twoFactorEnabled = true;
  await user.save();
  return { recoveryCodes }; // shown ONCE – only hashes are stored
}

async function disable2FA(userId, { password, code }) {
  const user = await User.findById(userId).select('+passwordHash +twoFactorSecretEnc +twoFactorLastStep +recoveryCodeHashes');
  if (!user.twoFactorEnabled) throw AppError.badRequest('Two-factor authentication is not enabled', 'NOT_ENABLED');
  if (!(await verifyPassword(user.passwordHash, password)) || !verifySecondFactor(user, code)) {
    throw AppError.unauthorized('Invalid password or code', 'INVALID_CREDENTIALS');
  }
  user.twoFactorEnabled = false;
  user.twoFactorSecretEnc = undefined;
  user.twoFactorLastStep = undefined;
  user.recoveryCodeHashes = [];
  await user.save();
}

async function getMe(userId) {
  const user = await User.findById(userId);
  if (!user) throw AppError.notFound('User not found');
  return publicUser(user);
}

module.exports = {
  register, verifyEmail, resendVerification, login, refresh, logout, logoutAll,
  forgotPassword, resetPassword, changePassword, setup2FA, enable2FA, disable2FA, getMe,
};
