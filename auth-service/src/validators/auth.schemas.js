const { z } = require('zod');

const email = z.string().trim().toLowerCase().email('Invalid email').max(254);

// Small built-in blocklist. For production consider checking against the
// HaveIBeenPwned "Pwned Passwords" k-anonymity API (see docs/07).
const COMMON = new Set([
  'password1234', 'password12345', '123456789012', 'qwertyuiop12', 'iloveyou1234',
  'admin1234567', 'welcome12345', 'letmein12345', 'changeme1234', 'passw0rd1234',
]);

const password = z
  .string()
  .min(12, 'Password must be at least 12 characters')
  .max(128, 'Password must be at most 128 characters')
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Password must contain letters and numbers')
  .refine((p) => !COMMON.has(p.toLowerCase()), 'Password is too common');

const token = z.string().min(20).max(300);

exports.registerSchema = z.object({
  name: z.string().trim().min(1, 'Name is required').max(80),
  email,
  password,
}).strict();

exports.loginSchema = z.object({
  email,
  password: z.string().min(1).max(128),
  code: z.string().trim().max(20).optional(), // 6-digit TOTP or a recovery code
}).strict();

exports.emailOnlySchema = z.object({ email }).strict();
exports.verifyEmailSchema = z.object({ token }).strict();
exports.resetPasswordSchema = z.object({ token, password }).strict();
exports.changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(128), newPassword: password }).strict();
exports.twoFactorCodeSchema = z.object({ code: z.string().regex(/^\d{6}$/, 'Code must be 6 digits') }).strict();
exports.twoFactorDisableSchema = z.object({ password: z.string().min(1).max(128), code: z.string().trim().min(6).max(20) }).strict();
