const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function restoreDatabase(backupFile) {
  const backupDir = path.join(__dirname, '..', 'backups');
  let targetFile = backupFile;

  if (!targetFile) {
    // Pick latest backup in backups directory
    if (!fs.existsSync(backupDir)) {
      console.error('Backups directory does not exist');
      process.exit(1);
    }
    const files = fs.readdirSync(backupDir).filter(f => f.endsWith('.json')).sort().reverse();
    if (files.length === 0) {
      console.error('No backup files found in backups/');
      process.exit(1);
    }
    targetFile = path.join(backupDir, files[0]);
  }

  if (!fs.existsSync(targetFile)) {
    console.error(`Backup file does not exist: ${targetFile}`);
    process.exit(1);
  }

  const raw = fs.readFileSync(targetFile, 'utf8');
  const parsed = JSON.parse(raw);

  if (!parsed.metadata || !parsed.data) {
    console.error('Invalid backup file format: missing metadata or data');
    process.exit(1);
  }

  const dataStr = JSON.stringify(parsed.data, null, 2);
  const verifyHash = crypto.createHash('sha256').update(dataStr).digest('hex');
  if (verifyHash !== parsed.metadata.sha256) throw new Error('Backup checksum mismatch');

  const dbPath = path.join(__dirname, '..', 'server', 'db-store.json');
  fs.writeFileSync(dbPath, dataStr, 'utf8');
  console.log(`[Restore Success] Restored database from: ${targetFile}`);
  console.log(`[Verified Collections]: ${Object.keys(parsed.data).join(', ')}`);
}

if (require.main === module) {
  const argFile = process.argv[2];
  restoreDatabase(argFile);
}

module.exports = { restoreDatabase };
