const rateLimit = require('express-rate-limit');

const make = (windowMs, limit, message, extra = {}) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { status: 'error', code: 'RATE_LIMITED', message },
    ...extra,
  });

const MIN = 60 * 1000;

module.exports = {
  globalLimiter: make(15 * MIN, 300, 'Too many requests, please slow down.'),
  // Only FAILED logins count – successful ones are skipped
  loginLimiter: make(15 * MIN, 10, 'Too many login attempts. Try again later.', { skipSuccessfulRequests: true }),
  registerLimiter: make(60 * MIN, 10, 'Too many sign-ups from this address. Try again later.'),
  emailLimiter: make(60 * MIN, 5, 'Too many e-mail requests. Try again later.'),
  refreshLimiter: make(15 * MIN, 60, 'Too many refresh requests.'),
  // NOTE: the default store is in memory (per process). With several servers use a shared
  // store such as rate-limit-redis – see docs/06-deployment.md.
};
