import { connectDatabase, disconnectDatabase } from '../config/db.js';
import { Playlist } from '../models/Playlist.js';
import { User } from '../models/User.js';
import { UserTasteProfile } from '../models/UserTasteProfile.js';
import { createEmptyTasteProfile } from '../services/TasteProfileRanker.js';

/**
 * Idempotent migration:
 * 1. Marks existing playlists without originType as 'created'.
 * 2. Ensures each user has a baseline UserTasteProfile document.
 */
async function runMigration() {
  await connectDatabase();

  const plResult = await Playlist.updateMany(
    { originType: { $exists: false } },
    { $set: { originType: 'created' } }
  );

  const users = await User.find({}, { _id: 1 }).lean();
  let profilesCreated = 0;
  for (const u of users) {
    const res = await UserTasteProfile.updateOne(
      { userId: u._id },
      { $setOnInsert: { userId: u._id, ...createEmptyTasteProfile() } },
      { upsert: true }
    );
    if (res.upsertedCount > 0) profilesCreated++;
  }

  console.log(
    JSON.stringify({
      ok: true,
      playlistsUpdated: plResult.modifiedCount,
      profilesCreated,
    })
  );

  await disconnectDatabase();
}

runMigration().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
