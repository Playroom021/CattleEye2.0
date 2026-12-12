const mongoose = require('mongoose');

// Serverless-friendly: reuse the same connection between invocations of a warm function
// (otherwise every request would open a new connection and exhaust Atlas limits).
const cache = global.__mongoCache || (global.__mongoCache = { promise: null });

async function connectDB(uri) {
  if (mongoose.connection.readyState === 1) return;
  if (!cache.promise) {
    mongoose.set('strictQuery', true);
    cache.promise = mongoose
      .connect(uri, { serverSelectionTimeoutMS: 10_000, maxPoolSize: 5 })
      .then((m) => { console.log('✔ MongoDB connected'); return m; })
      .catch((e) => { cache.promise = null; throw e; });
  }
  await cache.promise;
}

module.exports = connectDB;
