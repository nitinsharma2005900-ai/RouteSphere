// Set up an isolated local dataset without touching the user's existing data.
const fs=require('node:fs');const path=require('node:path');
process.env.NODE_ENV='test';process.env.DATABASE_URL='';
process.env.BLOB_READ_WRITE_TOKEN='';process.env.BLOB_STORE_ID='';
process.env.LOCAL_DB_FILE=path.resolve('artifacts/private/browser-db.json');
process.env.SEED_PASSWORD='RouteSphere_Test_Only_48!';
process.env.JWT_SECRET='test-only-jwt-secret-not-valid-in-production-2026';
process.env.OPTIMIZER_SERVICE_URL='http://127.0.0.1:8010';
process.env.SERVICE_TOKEN='test-service-token';
fs.mkdirSync('artifacts/private',{recursive:true});
if(fs.existsSync(process.env.LOCAL_DB_FILE))fs.unlinkSync(process.env.LOCAL_DB_FILE);
const db=require('../server/db');
db.transaction(require('../server/seed')).then(()=>require('../server/index').listen(5010,'127.0.0.1',()=>console.log('Isolated test API listening on 5010')));
