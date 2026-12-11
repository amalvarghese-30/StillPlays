# Environment Variables

Configured in `/home/stillworks/apps/stillworks-music/server/.env` (mode `0600`):

| Variable | Description | Default |
|---|---|---|
| `NODE_ENV` | Runtime mode (`production` / `development`) | `production` |
| `PORT` | Internal HTTP port | `4010` |
| `HOST` | Internal bind address | `127.0.0.1` |
| `MONGODB_URI` | Local MongoDB URI | `mongodb://127.0.0.1:27017/stillworks_music` |
| `SESSION_SECRET` | HMAC-SHA256 cookie signing secret (random 48-byte hex) | Required |
| `COOKIE_NAME` | Session cookie identifier | `sw_music_session` |
| `PUBLIC_ORIGIN` | Allowed production origin | `https://play.stillworks.in` |
| `LOCAL_MUSIC_DIR` | Private directory for owned audio files | `/home/stillworks/apps/stillworks-music/storage/local-music` |
| `ARTWORK_DIR` | Private directory for extracted artwork | `/home/stillworks/apps/stillworks-music/storage/artwork` |
| `BACKUP_DIR` | Destination for JSON DB backups | `/home/stillworks/apps/stillworks-music/storage/backups` |
| `MAX_UPLOAD_BYTES` | Maximum multipart audio upload size | `157286400` (150 MB) |
| `PROVIDER_TIMEOUT_MS` | Timeout per external provider request | `12000` |
