# Disaster Recovery

- **Target RPO:** 1 hour (with hourly `createEncryptedBackup` sync to off-host object storage; not guaranteed until external cron + bucket sync is provisioned).
- **Target RTO:** < 15 minutes for single-node container replacement + `restoreEncryptedBackup()`.
- **Procedure:**
  1. Provision replacement `api-gateway` volume.
  2. Fetch latest `.enc` + `.manifest.json` from off-host storage.
  3. Run `restoreEncryptedBackup()` with production `CREDENTIALS_ENCRYPTION_KEY`.
  4. Verify `/health/ready` returns `200` (`database: ok`, `encryptionKey: configured`).
