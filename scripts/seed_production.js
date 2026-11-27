require('dotenv').config({path:'.env.local',quiet:true});
const secrets=require('../artifacts/private/deployment.json');
process.env.SEED_PASSWORD=secrets.SEED_PASSWORD;
const db=require('../server/db');
db.transaction(require('../server/seed')).then(()=>db.pool.end()).catch(error=>{console.error(error.code||error.message);process.exitCode=1;db.pool.end();});
