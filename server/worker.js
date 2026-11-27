require('dotenv').config();
const db=require('./db');
const {processJobs}=require('./operations');
let stopping=false;
process.on('SIGTERM',()=>{stopping=true;});process.on('SIGINT',()=>{stopping=true;});
async function main(){
  while(!stopping){
    try{await db.transaction(()=>processJobs());}catch(e){console.error(JSON.stringify({event:'worker_failure',code:e.code||'UNAVAILABLE'}));}
    await new Promise(resolve=>setTimeout(resolve,3000));
  }
  if(db.pool)await db.pool.end();
}
main().catch(()=>{process.exitCode=1;});
