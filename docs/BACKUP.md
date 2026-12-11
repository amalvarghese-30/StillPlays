# Backup & Restore Guide

## Database Backups

StillWorks Music provides both an Admin Studio button (`POST /api/admin/backups`) and a CLI script (`npm run backup`) that export all MongoDB collections (excluding password hashes) to timestamped JSON files in:

`/home/stillworks/apps/stillworks-music/storage/backups/`

### Run Backup Manually
```bash
cd /home/stillworks/apps/stillworks-music/server
npm run backup
```

### Restore MongoDB Dump / Collections
To back up or restore using `mongodump` / `mongorestore` (if database tools are installed) or import JSON collections:
- Keep backups of both `/home/stillworks/apps/stillworks-music/storage/backups/` and `/home/stillworks/apps/stillworks-music/storage/local-music/`.
- Local audio binaries are stored on the filesystem, never inside MongoDB.
