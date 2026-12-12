const jwt = require('jsonwebtoken');
const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const svc = require('../services/auth.service');

const COOKIE = 'refresh_token';
const baseCookie = {
  httpOnly: true, // JavaScript on the page can never read it (XSS cannot steal it)
  secure: env.cookieSecure,
  sameSite: env.COOKIE_SAMESITE,
  path: env.AUTH_BASE_PATH, // browser only sends it to the auth routes
  domain: env.cookieDomain,
};

const setRefreshCookie = (res, token, expires) => res.cookie(COOKIE, token, { ...baseCookie, expires });
const clearRefreshCookie = (res) => res.clearCookie(COOKIE, baseCookie);

// Request context: where the call came from + which website's URL to use inside e-mails
const ctxOf = (req) => {
  const origin = req.get('origin');
  return {
    ip: req.ip,
    userAgent: (req.get('user-agent') || '').slice(0, 200),
    clientUrl: origin && env.allowedOrigins.includes(origin) ? origin : env.CLIENT_URL.replace(/\/$/, ''),
  };
};

const sendSession = (res, status, { user, accessToken, refreshToken, refreshExpiresAt }) => {
  setRefreshCookie(res, refreshToken, refreshExpiresAt);
  res.status(status).json({
    status: 'success',
    accessToken,
    accessTokenExpiresAt: jwt.decode(accessToken).exp * 1000,
    user,
  });
};

exports.register = asyncHandler(async (req, res) => {
  await svc.register(req.body, ctxOf(req));
  res.status(202).json({
    status: 'success',
    message: 'If the email can be registered, a verification message has been sent.',
  });
});

exports.verifyEmail = asyncHandler(async (req, res) => {
  await svc.verifyEmail(req.body.token);
  res.json({ status: 'success', message: 'Email verified. You can now log in.' });
});

exports.resendVerification = asyncHandler(async (req, res) => {
  await svc.resendVerification(req.body.email, ctxOf(req));
  res.json({ status: 'success', message: 'If the account needs verification, a new email has been sent.' });
});

exports.login = asyncHandler(async (req, res) => {
  const result = await svc.login(req.body, ctxOf(req));
  if (result.twoFactorRequired) return res.json({ status: 'success', twoFactorRequired: true });
  sendSession(res, 200, result);
});

exports.refresh = asyncHandler(async (req, res) => {
  const token = req.cookies[COOKIE];
  if (!token) throw AppError.unauthorized('No session', 'NO_SESSION');
  sendSession(res, 200, await svc.refresh(token, ctxOf(req)));
});

exports.logout = asyncHandler(async (req, res) => {
  await svc.logout(req.cookies[COOKIE]);
  clearRefreshCookie(res);
  res.json({ status: 'success', message: 'Logged out' });
});

exports.logoutAll = asyncHandler(async (req, res) => {
  await svc.logoutAll(req.user.id);
  clearRefreshCookie(res);
  res.json({ status: 'success', message: 'Logged out from all devices' });
});

exports.forgotPassword = asyncHandler(async (req, res) => {
  await svc.forgotPassword(req.body.email, ctxOf(req));
  res.json({ status: 'success', message: 'If the account exists, a reset email has been sent.' });
});

exports.resetPassword = asyncHandler(async (req, res) => {
  await svc.resetPassword(req.body);
  clearRefreshCookie(res);
  res.json({ status: 'success', message: 'Password updated. Please log in again.' });
});

exports.changePassword = asyncHandler(async (req, res) => {
  sendSession(res, 200, await svc.changePassword(req.user.id, req.body, ctxOf(req)));
});

exports.me = asyncHandler(async (req, res) => {
  res.json({ status: 'success', user: await svc.getMe(req.user.id) });
});

exports.setup2FA = asyncHandler(async (req, res) => {
  res.json({ status: 'success', ...(await svc.setup2FA(req.user.id)) });
});

exports.enable2FA = asyncHandler(async (req, res) => {
  res.json({ status: 'success', ...(await svc.enable2FA(req.user.id, req.body.code)) });
});

exports.disable2FA = asyncHandler(async (req, res) => {
  await svc.disable2FA(req.user.id, req.body);
  res.json({ status: 'success', message: 'Two-factor authentication disabled' });
});
