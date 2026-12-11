import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Song } from '../models/Song.js';
import { Artist } from '../models/Artist.js';
import { Album } from '../models/Album.js';
import { Playlist } from '../models/Playlist.js';
import { PlaylistTrack } from '../models/PlaylistTrack.js';
import { ListeningHistory } from '../models/ListeningHistory.js';
import { UserPreferences } from '../models/UserPreferences.js';
import { DownloadMetadata } from '../models/DownloadMetadata.js';
import { ProviderConfiguration } from '../models/ProviderConfiguration.js';
import { SearchHistory } from '../models/SearchHistory.js';

export interface BackupSummary {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  counts: Record<string, number>;
}

export async function createDatabaseBackup(): Promise<BackupSummary> {
  await fs.mkdir(env.backupDir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filename = `stillworks-music-backup-${stamp}.json`;
  const filePath = path.join(env.backupDir, filename);

  const [
    users,
    songs,
    artists,
    albums,
    playlists,
    playlistTracks,
    listeningHistory,
    userPreferences,
    downloadMetadata,
    providerConfigurations,
    searchHistory,
  ] = await Promise.all([
    User.find().select('-passwordHash').lean(),
    Song.find().lean(),
    Artist.find().lean(),
    Album.find().lean(),
    Playlist.find().lean(),
    PlaylistTrack.find().lean(),
    ListeningHistory.find().lean(),
    UserPreferences.find().lean(),
    DownloadMetadata.find().lean(),
    ProviderConfiguration.find().lean(),
    SearchHistory.find().lean(),
  ]);

  const payload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    collections: {
      users,
      songs,
      artists,
      albums,
      playlists,
      playlistTracks,
      listeningHistory,
      userPreferences,
      downloadMetadata,
      providerConfigurations,
      searchHistory,
    },
  };

  const json = JSON.stringify(payload, null, 2);
  await fs.writeFile(filePath, json, 'utf8');
  const stat = await fs.stat(filePath);

  return {
    filename,
    sizeBytes: stat.size,
    createdAt: payload.exportedAt,
    counts: Object.fromEntries(
      Object.entries(payload.collections).map(([k, v]) => [k, v.length])
    ),
  };
}

export async function listBackups(): Promise<Array<{ filename: string; sizeBytes: number; createdAt: string }>> {
  await fs.mkdir(env.backupDir, { recursive: true });
  const files = await fs.readdir(env.backupDir);
  const out: Array<{ filename: string; sizeBytes: number; createdAt: string }> = [];
  for (const file of files) {
    if (!file.endsWith('.json')) continue;
    const stat = await fs.stat(path.join(env.backupDir, file));
    out.push({
      filename: file,
      sizeBytes: stat.size,
      createdAt: stat.mtime.toISOString(),
    });
  }
  return out.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
