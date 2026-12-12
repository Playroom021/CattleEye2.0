const nodemailer = require('nodemailer');
const env = require('../config/env');

const transporter = env.SMTP_HOST
  ? nodemailer.createTransport({
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    })
  : null;

async function send({ to, subject, text, html }) {
  if (!transporter) {
    // Development only (production refuses to start without SMTP)
    console.log(`\n──── [DEV EMAIL] ────\nTo: ${to}\nSubject: ${subject}\n\n${text}\n─────────────────────\n`);
    return;
  }
  await transporter.sendMail({ from: env.MAIL_FROM, to, subject, text, html });
}

// Fire-and-forget: a slow/failed mail server must never change the API response
// (otherwise response timing would reveal whether an account exists).
// On Vercel the function is frozen once the response is sent, so un-awaited work would be lost.
// waitUntil() tells Vercel to keep the function alive until the e-mail is sent (no-op elsewhere).
let waitUntil = () => {};
try { ({ waitUntil } = require('@vercel/functions')); } catch { /* package missing: fine outside Vercel */ }

const safeSend = (msg) => {
  const p = send(msg).catch((e) => console.error('Email failed:', e.message));
  try { waitUntil(p); } catch { /* ignore */ }
  return p;
};

const layout = (body) => `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto">${body}<hr><small>${env.APP_NAME}</small></div>`;

exports.sendVerificationEmail = (to, token, clientUrl) => {
  const link = `${clientUrl}/verify-email?token=${encodeURIComponent(token)}`;
  return safeSend({
    to,
    subject: `Verify your email – ${env.APP_NAME}`,
    text: `Welcome to ${env.APP_NAME}!\n\nVerify your email (valid 24 hours):\n${link}\n\nIf you did not sign up, ignore this email.`,
    html: layout(`<h2>Verify your email</h2><p><a href="${link}">Click here to verify</a> (valid 24 hours).</p><p>If you did not sign up, ignore this email.</p>`),
  });
};

exports.sendPasswordResetEmail = (to, token, clientUrl) => {
  const link = `${clientUrl}/reset-password?token=${encodeURIComponent(token)}`;
  return safeSend({
    to,
    subject: `Reset your password – ${env.APP_NAME}`,
    text: `Reset your password (valid 30 minutes):\n${link}\n\nIf you did not request this, ignore this email – your password is unchanged.`,
    html: layout(`<h2>Reset your password</h2><p><a href="${link}">Click here to reset</a> (valid 30 minutes).</p><p>If you did not request this, ignore this email.</p>`),
  });
};

exports.sendPasswordChangedEmail = (to) =>
  safeSend({
    to,
    subject: `Your password was changed – ${env.APP_NAME}`,
    text: 'Your password was just changed and all devices were signed out. If this was not you, reset your password immediately.',
    html: layout('<h2>Password changed</h2><p>All devices were signed out. If this was not you, reset your password immediately.</p>'),
  });

exports.sendAccountExistsEmail = (to, clientUrl) =>
  safeSend({
    to,
    subject: `Sign-up attempt – ${env.APP_NAME}`,
    text: `Someone tried to create an account with this email, but one already exists.\nYou can log in or reset your password at ${clientUrl}.`,
    html: layout(`<p>Someone tried to register with this email, but an account already exists. <a href="${clientUrl}">Log in or reset your password</a>.</p>`),
  });
