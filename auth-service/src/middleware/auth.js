const AppError = require('../utils/AppError');
const asyncHandler = require('../utils/asyncHandler');
const { verifyAccessToken } = require('../utils/tokens');
const User = require('../models/User');

// Protects a route. Usage: router.get('/private', authenticate, handler)
const authenticate = asyncHandler(async (req, _res, next) => {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) throw AppError.unauthorized('Missing access token', 'TOKEN_MISSING');

  let payload;
  try {
    payload = verifyAccessToken(token);
  } catch {
    throw AppError.unauthorized('Invalid or expired access token', 'TOKEN_INVALID');
  }

  // Fresh DB check = instant revocation (password change, logout-all, ban, role change)
  const user = await User.findById(payload.sub).select('email role isActive tokenVersion isEmailVerified');
  if (!user || !user.isActive || user.tokenVersion !== payload.tv) {
    throw AppError.unauthorized('Session is no longer valid', 'TOKEN_INVALID');
  }

  // The role comes from the DATABASE, never from the token
  req.user = { id: user.id, email: user.email, role: user.role, sessionId: payload.sid };
  next();
});

// Usage: router.get('/admin', authenticate, requireRole('admin'), handler)
const requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user?.role) ? next() : next(AppError.forbidden('You do not have permission', 'FORBIDDEN'));

module.exports = { authenticate, requireRole };
