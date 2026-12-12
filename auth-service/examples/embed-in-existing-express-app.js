// Option B: run the auth system INSIDE an Express app you already have (one server, one deploy).
//
// 1. Copy the `src/` folder into your project (e.g. ./auth/src) and `npm i` the dependencies from package.json
// 2. Add the env variables from .env.example to your .env
// 3. Mount it:
const express = require('express');
const cookieParser = require('cookie-parser');
const mongoose = require('mongoose');
const env = require('./auth/src/config/env');
const authRoutes = require('./auth/src/routes/auth.routes');
const { authenticate, requireRole } = require('./auth/src/middleware/auth');
const { notFound, errorHandler } = require('./auth/src/middleware/errorHandler');

const app = express();
app.use(express.json({ limit: '10kb' }));
app.use(cookieParser());
// (keep your own helmet/cors setup, or copy the one from auth/src/app.js)

app.use(env.AUTH_BASE_PATH, authRoutes);
app.get('/api/my-private-data', authenticate, (req, res) => res.json({ hello: req.user.email }));
app.get('/api/admin/stats', authenticate, requireRole('admin'), (_req, res) => res.json({ ok: true }));

app.use(notFound);
app.use(errorHandler);

mongoose.connect(env.MONGODB_URI).then(() => app.listen(env.PORT));
