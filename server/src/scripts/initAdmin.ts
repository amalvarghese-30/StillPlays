import crypto from 'node:crypto';
import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { User } from '../models/User.js';
import { UserPreferences } from '../models/UserPreferences.js';
import { hashPassword } from '../services/AuthService.js';
import { providerRegistry } from '../providers/ProviderRegistry.js';

async function main() {
  await connectDatabase();
  await providerRegistry.ensureDefaultConfigs();

  const username = (process.env.ADMIN_USERNAME || 'admin').trim().toLowerCase();
  const email = (process.env.ADMIN_EMAIL || 'admin@stillworks.in').trim().toLowerCase();
  const password =
    process.env.ADMIN_PASSWORD || crypto.randomBytes(12).toString('base64url');

  const existing = await User.findOne({ $or: [{ username }, { email }] });
  if (existing) {
    if (process.env.ADMIN_PASSWORD) {
      existing.passwordHash = hashPassword(process.env.ADMIN_PASSWORD);
      await existing.save();
      console.log(`Updated password for existing admin user "${existing.username}".`);
    } else {
      console.log(`Admin user "${existing.username}" already exists. Skipping creation.`);
    }
    await disconnectDatabase();
    return;
  }

  const user = await User.create({
    username,
    email,
    passwordHash: hashPassword(password),
    role: 'admin',
    displayName: 'StillWorks Admin',
  });

  await UserPreferences.create({ userId: user._id });

  console.log('====================================================');
  console.log('StillWorks Music Admin Account Initialized');
  console.log(`Username : ${username}`);
  console.log(`Email    : ${email}`);
  if (!process.env.ADMIN_PASSWORD) {
    console.log(`Password : ${password}`);
    console.log('(Generated once — please save this password and change it in Settings!)');
  } else {
    console.log('Password : (from ADMIN_PASSWORD environment variable)');
  }
  console.log('====================================================');

  await disconnectDatabase();
}

main().catch((err) => {
  console.error('Failed to initialize admin:', err);
  process.exit(1);
});
