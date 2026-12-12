const { Schema, model } = require('mongoose');

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    isActive: { type: Boolean, default: true },

    // E-mail verification (only the SHA-256 hash of the token is stored)
    isEmailVerified: { type: Boolean, default: false },
    emailVerifyTokenHash: { type: String, select: false, index: true },
    emailVerifyExpires: { type: Date, select: false },

    // Password reset
    passwordResetTokenHash: { type: String, select: false, index: true },
    passwordResetExpires: { type: Date, select: false },
    passwordChangedAt: Date,

    // Bumping this number instantly invalidates every access token of the user
    tokenVersion: { type: Number, default: 0 },

    // Brute-force protection
    failedLoginAttempts: { type: Number, default: 0 },
    lockUntil: Date,
    lastLoginAt: Date,
    lastLoginIp: String,

    // Two-factor authentication (TOTP)
    twoFactorEnabled: { type: Boolean, default: false },
    twoFactorSecretEnc: { type: String, select: false }, // AES-256-GCM encrypted
    twoFactorLastStep: { type: Number, select: false }, // blocks code re-use
    recoveryCodeHashes: { type: [String], select: false, default: [] },
  },
  { timestamps: true }
);

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.__v;
    return ret;
  },
});

module.exports = model('User', userSchema);
