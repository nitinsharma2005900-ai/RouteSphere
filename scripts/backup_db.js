const fs=require('node:fs');const path=require('node:path');const {backup}=require('./backup');
async function backupDatabase(){const directory=path.resolve('backups');fs.mkdirSync(directory,{recursive:true});const file=path.join(directory,`routesphere-${Date.now()}.json`);await backup(file);return file;}
if(require.main===module)backupDatabase().then(file=>console.log(`Private backup written: ${file}`)).catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>require('../server/db').pool?.end());
module.exports={backupDatabase};
