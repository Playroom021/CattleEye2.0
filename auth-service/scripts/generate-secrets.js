// Usage: npm run secrets   -> prints strong random values for your .env
const crypto = require('crypto');
console.log('JWT_ACCESS_SECRET=' + crypto.randomBytes(48).toString('base64url'));
console.log('TOTP_ENC_KEY=' + crypto.randomBytes(32).toString('hex'));
