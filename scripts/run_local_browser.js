// Browser checks use an isolated JSON API, while production uses PostgreSQL.
const {spawn}=require('node:child_process');
const children=[];
function run(command,args,env){const child=spawn(command,args,{stdio:'inherit',env:{...process.env,...env},shell:process.platform==='win32'});children.push(child);return child;}
async function wait(url){for(let i=0;i<90;i++){try{const r=await fetch(url);if(r.ok)return;}catch{/* Service is still starting. */}await new Promise(resolve=>setTimeout(resolve,1000));}throw new Error('Service startup timeout');}
async function main(){
 run('node',['scripts/verify_seed.js'],{});
 run('python',['-m','uvicorn','services.optimizer.main:app','--host','127.0.0.1','--port','8010'],{SERVICE_TOKEN:'test-service-token'});
 run('npx',['next','dev','--hostname','127.0.0.1','--port','3015'],{API_INTERNAL_URL:'http://127.0.0.1:5010'});
 await Promise.all([wait('http://127.0.0.1:5010/api/health'),wait('http://127.0.0.1:8010/health'),wait('http://127.0.0.1:3015')]);
 const child=run('npx',['playwright','test'],{TEST_BASE_URL:'http://127.0.0.1:3015',LIVE_URL:''});
 const exitCode=await new Promise(resolve=>child.on('exit',resolve));process.exitCode=exitCode;
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>children.forEach(child=>child.kill()));
