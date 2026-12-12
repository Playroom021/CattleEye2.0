// Loads and VALIDATES all environment variables once at start-up.
// If anything is missing or weak the server refuses to start (fail fast = safer).
require('dotenv').config();
const { z } = require('zod');

const bool = z.enum(['true', 'false']).transform((v) => v === 'true');

const schema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(5000),
    MONGODB_URI: z.string().min(1, 'MONGODB_URI is required'),
    AUTH_BASE_PATH: z.string().startsWith('/').default('/api/auth'),

    JWT_ACCESS_SECRET: z.string().min(32, 'JWT_ACCESS_SECRET must be at least 32 characters'),
    JWT_ISSUER: z.string().default('secure-auth-service'),
    JWT_AUDIENCE: z.string().default('secure-auth-clients'),
    ACCESS_TOKEN_TTL: z.string().default('15m'),
    REFRESH_TOKEN_TTL_DAYS: z.coerce.number().positive().default(7),
    SESSION_MAX_DAYS: z.coerce.number().positive().default(30),
    TOTP_ENC_KEY: z.string().regex(/^[0-9a-fA-F]{64}$/, 'TOTP_ENC_KEY must be 64 hex characters'),

    ALLOWED_ORIGINS: z.string().min(1, 'ALLOWED_ORIGINS is required'),
    CLIENT_URL: z.string().url(),

    COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
    COOKIE_DOMAIN: z.string().optional(),
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),

    MAX_LOGIN_ATTEMPTS: z.coerce.number().int().positive().default(5),
    LOCK_MINUTES: z.coerce.number().positive().default(15),

    REQUIRE_EMAIL_VERIFICATION: bool.default('true'),
    APP_NAME: z.string().default('MyApp'),
    MAIL_FROM: z.string().default('MyApp <no-reply@example.com>'),
    SMTP_HOST: z.string().optional(),
    SMTP_PORT: z.coerce.number().int().default(587),
    SMTP_SECURE: bool.default('false'),
    SMTP_USER: z.string().optional(),
    SMTP_PASS: z.string().optional(),
  })
  .superRefine((v, ctx) => {
    if (v.NODE_ENV === 'production' && !v.SMTP_HOST) {
      ctx.addIssue({ code: 'custom', path: ['SMTP_HOST'], message: 'SMTP_HOST is required in production' });
    }
  });

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  console.error('✘ Invalid environment configuration:');
  parsed.error.issues.forEach((i) => console.error(`  - ${i.path.join('.')}: ${i.message}`));
  process.exit(1);
}

const cfg = parsed.data;
const isProd = cfg.NODE_ENV === 'production';

let allowedOrigins;
try {
  // new URL(...).origin normalises "https://site.com/" -> "https://site.com"
  allowedOrigins = cfg.ALLOWED_ORIGINS.split(',').map((o) => new URL(o.trim()).origin);
} catch {
  console.error('✘ ALLOWED_ORIGINS must be a comma-separated list of full origins, e.g. https://site.com');
  process.exit(1);
}

module.exports = {
  ...cfg,
  isProd,
  allowedOrigins,
  cookieDomain: cfg.COOKIE_DOMAIN || undefined,
  // SameSite=None *requires* Secure, so force it in that case
  cookieSecure: isProd || cfg.COOKIE_SAMESITE === 'none',
};
