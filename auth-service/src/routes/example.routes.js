// Examples showing how to protect YOUR OWN routes. Delete or replace freely.
const router = require('express').Router();
const { authenticate, requireRole } = require('../middleware/auth');

router.get('/protected', authenticate, (req, res) =>
  res.json({ status: 'success', message: `Hello ${req.user.email}, you are logged in.`, user: req.user }));

router.get('/admin-only', authenticate, requireRole('admin'), (_req, res) =>
  res.json({ status: 'success', message: 'Welcome, admin.' }));

module.exports = router;
