// Use this in ANY other Node/Express backend (your shop API, blog API ...) to trust users
// authenticated by the auth service. Both services need the SAME JWT_ACCESS_SECRET,
// JWT_ISSUER and JWT_AUDIENCE values.
//
//   npm i jsonwebtoken
const jwt = require('jsonwebtoken');

function requireAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme !== 'Bearer' || !token) return res.status(401).json({ message: 'Missing token' });
  try {
    req.user = jwt.verify(token, process.env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: process.env.JWT_ISSUER || 'secure-auth-service',
      audience: process.env.JWT_AUDIENCE || 'secure-auth-clients',
    });
    // req.user.sub = user id, req.user.role = role at the time the token was issued
    next();
  } catch {
    res.status(401).json({ message: 'Invalid or expired token' });
  }
}

// app.get('/api/orders', requireAuth, (req, res) => res.json({ userId: req.user.sub }));
module.exports = { requireAuth };
