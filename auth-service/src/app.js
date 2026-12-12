const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const hpp = require('hpp');
const mongoSanitize = require('express-mongo-sanitize');
const morgan = require('morgan');

const env = require('./config/env');
const { globalLimiter } = require('./middleware/rateLimiters');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const authRoutes = require('./routes/auth.routes');
const exampleRoutes = require('./routes/example.routes');

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  if (env.TRUST_PROXY) app.set('trust proxy', env.TRUST_PROXY); // so req.ip is the real client IP

  app.use(helmet()); // secure HTTP headers
  app.use(
    cors({
      // Only websites listed in ALLOWED_ORIGINS get CORS permission. No origin (curl/server) is fine.
      origin: (origin, cb) => cb(null, !origin || env.allowedOrigins.includes(origin)),
      credentials: true, // allow the refresh cookie
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
      maxAge: 600,
    })
  );
  app.use(morgan(env.isProd ? 'combined' : 'dev'));
  app.use(globalLimiter);
  app.use(express.json({ limit: '10kb' })); // tiny body limit = cheap DoS protection
  app.use(cookieParser());
  app.use(mongoSanitize()); // strips $ and . operators (NoSQL injection)
  app.use(hpp()); // HTTP parameter pollution

  app.get('/health', (_req, res) => res.json({ status: 'ok' }));
  app.use(env.AUTH_BASE_PATH, authRoutes);
  app.use('/api/example', exampleRoutes);

  app.use(notFound);
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
