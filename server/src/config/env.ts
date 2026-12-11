import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '../../..');

dotenv.config({ path: path.resolve(projectRoot, 'server/.env') });

function requireEnv(name: string, fallback?: string): string {
  const val = process.env[name] ?? fallback;
  if (!val) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return val;
}

export const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  isProd: process.env.NODE_ENV === 'production',
  port: Number(process.env.PORT || 4010),
  host: process.env.HOST || '127.0.0.1',
  mongoUri: requireEnv('MONGODB_URI', 'mongodb://127.0.0.1:27017/stillworks_music'),
  sessionSecret: requireEnv('SESSION_SECRET'),
  cookieName: process.env.COOKIE_NAME || 'sw_music_session',
  publicOrigin: process.env.PUBLIC_ORIGIN || 'https://play.stillworks.in',
  projectRoot,
  localMusicDir: path.resolve(
    process.env.LOCAL_MUSIC_DIR || path.join(projectRoot, 'storage/local-music')
  ),
  artworkDir: path.resolve(
    process.env.ARTWORK_DIR || path.join(projectRoot, 'storage/artwork')
  ),
  backupDir: path.resolve(
    process.env.BACKUP_DIR || path.join(projectRoot, 'storage/backups')
  ),
  audioCacheDir: path.resolve(
    process.env.AUDIO_CACHE_DIR || path.join(projectRoot, 'storage/cache-audio')
  ),
  ytDlpBin: process.env.YTDLP_BIN || 'yt-dlp',
  clientDistDir: path.resolve(path.join(projectRoot, 'client/dist')),
  maxUploadBytes: Number(process.env.MAX_UPLOAD_BYTES || 150 * 1024 * 1024),
  providerTimeoutMs: Number(process.env.PROVIDER_TIMEOUT_MS || 12000),
  googleClientId: process.env.GOOGLE_CLIENT_ID || '',
  googleClientSecret: process.env.GOOGLE_CLIENT_SECRET || '',
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@stillworks.in').toLowerCase(),
};
