# Backup & Recovery

- **Mechanism:** `backupService.ts` creates atomic SQLite snapshots via `VACUUM INTO`, encrypts with AES-256-GCM (`CREDENTIALS_ENCRYPTION_KEY`), and writes a `.manifest.json` containing SHA-256 hashes of both plaintext and ciphertext.
- **Off-Host Storage:** Production cron/deployment must sync `backups/*.enc` and `*.manifest.json` to external object storage (S3/GCS/R2) rather than keeping backups solely on the primary disk.
- **Retention & Rotation:** Default 14 snapshots locally (`rotateBackups`), 30+ days in object storage.
- **Restore Verification:** Verified via automated restore drill in `batch9.test.mjs` (`PRAGMA integrity_check = ok`, `PRAGMA foreign_key_check = 0`, encrypted credentials decryptable).
