import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { createDatabaseBackup } from '../services/BackupService.js';

async function main() {
  await connectDatabase();
  const summary = await createDatabaseBackup();
  console.log('Backup created:', JSON.stringify(summary, null, 2));
  await disconnectDatabase();
}

main().catch((err) => {
  console.error('Backup failed:', err);
  process.exit(1);
});
