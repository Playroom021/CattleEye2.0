const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { sha256, randomToken } = require('./crypto');

// Short-lived JWT sent in the Authorization header.
function signAccessToken(user, sessionId) {
  return jwt.sign(
    { role: user.role, tv: user.tokenVersion, sid: sessionId },
    env.JWT_ACCESS_SECRET,
    {
      algorithm: 'HS256',
      subject: String(user._id),
      issuer: env.JWT_ISSUER,
      audience: env.JWT_AUDIENCE,
      expiresIn: env.ACCESS_TOKEN_TTL,
    }
  );
}

// The algorithm is pinned – this blocks the classic "alg: none" / algorithm-confusion attacks.
function verifyAccessToken(token) {
  return jwt.verify(token, env.JWT_ACCESS_SECRET, {
    algorithms: ['HS256'],
    issuer: env.JWT_ISSUER,
    audience: env.JWT_AUDIENCE,
  });
}

// Long-lived random (NOT a JWT) token. The raw value goes to the browser cookie,
// only its hash is stored in the database.
function generateOpaqueToken() {
  const raw = randomToken(48);
  return { raw, hash: sha256(raw) };
}

module.exports = { signAccessToken, verifyAccessToken, generateOpaqueToken };
