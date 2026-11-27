require('dotenv').config();
const db=require('../server/db');
db.migrate().then(()=>{console.log('Migrations applied');return db.pool?.end();}).catch(error=>{console.error(error.code||error.message);process.exitCode=1;db.pool?.end();});
