const router = require('express').Router();
const c = require('../controllers/auth.controller');
const validate = require('../middleware/validate');
const cookieRouteGuard = require('../middleware/cookieRouteGuard');
const { authenticate } = require('../middleware/auth');
const rl = require('../middleware/rateLimiters');
const s = require('../validators/auth.schemas');

// Auth responses must never be cached by browsers or proxies
router.use((_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// ── Public ──
router.post('/register', rl.registerLimiter, validate(s.registerSchema), c.register);
router.post('/verify-email', rl.emailLimiter, validate(s.verifyEmailSchema), c.verifyEmail);
router.post('/resend-verification', rl.emailLimiter, validate(s.emailOnlySchema), c.resendVerification);
router.post('/login', rl.loginLimiter, validate(s.loginSchema), c.login);
router.post('/forgot-password', rl.emailLimiter, validate(s.emailOnlySchema), c.forgotPassword);
router.post('/reset-password', rl.loginLimiter, validate(s.resetPasswordSchema), c.resetPassword);

// ── Cookie based (CSRF-guarded) ──
router.post('/refresh', rl.refreshLimiter, cookieRouteGuard, c.refresh);
router.post('/logout', cookieRouteGuard, c.logout);

// ── Needs a valid access token ──
router.get('/me', authenticate, c.me);
router.post('/logout-all', authenticate, c.logoutAll);
router.post('/change-password', authenticate, validate(s.changePasswordSchema), c.changePassword);
router.post('/2fa/setup', authenticate, c.setup2FA);
router.post('/2fa/enable', authenticate, validate(s.twoFactorCodeSchema), c.enable2FA);
router.post('/2fa/disable', authenticate, validate(s.twoFactorDisableSchema), c.disable2FA);

module.exports = router;
