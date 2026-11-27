const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

function backupDatabase() {
  const dbPath = path.join(__dirname, '..', 'server', 'db-store.json');
  if (!fs.existsSync(dbPath)) {
    console.error('Source database db-store.json does not exist');
    process.exit(1);
  }

  const backupDir = path.join(__dirname, '..', 'backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }

  const raw = fs.readFileSync(dbPath, 'utf8');
  const checksum = crypto.createHash('sha256').update(raw).digest('hex');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFileName = `routesphere_backup_${timestamp}.json`;
  const backupFilePath = path.join(backupDir, backupFileName);

  const payload = {
    metadata: {
      timestamp: new Date().toISOString(),
      checksum,
      schemaVersion: '1.0.0',
      source: 'RouteSphere Production DB Snapshot'
    },
    data: JSON.parse(raw)
  };

  fs.writeFileSync(backupFilePath, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`[Backup Success] Created snapshot: ${backupFilePath}`);
  console.log(`[SHA256 Checksum]: ${checksum}`);
  return backupFilePath;
}

if (require.main === module) {
  backupDatabase();
}

module.exports = { backupDatabase };
