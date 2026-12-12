const env = require('../config/env');
const AppError = require('../utils/AppError');

// CSRF defence for the routes that rely on the refresh cookie (/refresh, /logout).
// 1) If the browser sent an Origin header it must be one of our allowed websites.
// 2) A custom header is required. Cross-site forms/links cannot set custom headers,
//    and fetch() with a custom header triggers a CORS pre-flight that only allowed origins pass.
module.exports = (req, _res, next) => {
  const origin = req.get('origin');
  if (origin && !env.allowedOrigins.includes(origin)) {
    return next(AppError.forbidden('Origin not allowed', 'ORIGIN_NOT_ALLOWED'));
  }
  if (req.get('x-requested-with') !== 'XMLHttpRequest') {
    return next(AppError.forbidden('Missing X-Requested-With header', 'CSRF_HEADER_MISSING'));
  }
  next();
};
