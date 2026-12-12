const { Schema, model } = require('mongoose');

// One document per issued refresh token. Tokens that belong to the same login
// ("session") share a `family` id, which makes reuse detection possible.
const refreshTokenSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true }, // SHA-256 of the real token
    family: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    familyExpiresAt: { type: Date, required: true }, // absolute session limit
    revokedAt: Date,
    revokedReason: String, // rotated | logout | logout_all | password_change | reuse_detected
    ip: String,
    userAgent: String,
  },
  { timestamps: true }
);

// MongoDB removes documents 7 days AFTER expiry (kept briefly so reuse can still be detected)
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 7 });

module.exports = model('RefreshToken', refreshTokenSchema);
