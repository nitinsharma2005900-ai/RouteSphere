require('dotenv').config({quiet:true});
const fs=require('node:fs');const crypto=require('node:crypto');const db=require('../server/db');
async function backup(file){
 const snapshot=await db.transaction(()=>structuredClone(db.read()),true);
 const data=JSON.stringify(snapshot);const payload={schemaVersion:2,createdAt:new Date().toISOString(),sha256:crypto.createHash('sha256').update(data).digest('hex'),data:snapshot};
 fs.writeFileSync(file,JSON.stringify(payload,null,2),{mode:0o600});return payload.sha256;
}
async function restore(file){
 const payload=JSON.parse(fs.readFileSync(file));const digest=crypto.createHash('sha256').update(JSON.stringify(payload.data)).digest('hex');
 if(payload.schemaVersion!==2||digest!==payload.sha256)throw new Error('Invalid backup or checksum mismatch');
 await db.transaction(()=>{if(db.getCollection('users').length)throw new Error('Restore requires an empty target database');db.write(payload.data);});
 return digest;
}
if(require.main===module){const [operation,file]=process.argv.slice(2);if(!['backup','restore'].includes(operation)||!file)throw new Error('Usage: node scripts/backup.js backup|restore <private-file>');(operation==='backup'?backup(file):restore(file)).then(hash=>console.log(`${operation} verified: ${hash}`)).catch(error=>{console.error(error.code||error.message);process.exitCode=1;}).finally(()=>db.pool?.end());}
module.exports={backup,restore};
