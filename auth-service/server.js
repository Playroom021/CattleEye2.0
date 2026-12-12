const env = require('./src/config/env');
const connectDB = require('./src/config/db');
const { createApp } = require('./src/app');

async function main() {
  await connectDB(env.MONGODB_URI);
  const app = createApp();
  const server = app.listen(env.PORT, () => {
    console.log(`✔ Auth service running on port ${env.PORT} (${env.NODE_ENV})`);
    console.log(`  Routes mounted at ${env.AUTH_BASE_PATH}`);
  });

  const shutdown = (signal) => {
    console.log(`${signal} received – shutting down gracefully`);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

process.on('unhandledRejection', (err) => {
  console.error('Unhandled rejection:', err);
  process.exit(1);
});

main().catch((err) => {
  console.error('Failed to start:', err);
  process.exit(1);
});
