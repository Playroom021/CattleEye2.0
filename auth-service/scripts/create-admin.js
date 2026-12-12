// Usage: node scripts/create-admin.js you@example.com
// Promotes an EXISTING user to admin. (There is deliberately no public endpoint for this.)
const env = require('../src/config/env');
const connectDB = require('../src/config/db');
const User = require('../src/models/User');

(async () => {
  const email = (process.argv[2] || '').trim().toLowerCase();
  if (!email) { console.error('Usage: node scripts/create-admin.js <email>'); process.exit(1); }
  await connectDB(env.MONGODB_URI);
  // tokenVersion bump forces the user to log in again so the new role is picked up
  const res = await User.updateOne({ email }, { $set: { role: 'admin' }, $inc: { tokenVersion: 1 } });
  console.log(res.matchedCount ? `✔ ${email} is now an admin` : `✘ No user found with e-mail ${email}`);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
