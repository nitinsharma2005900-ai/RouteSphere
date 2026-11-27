// Never prints credentials. Vercel values are passed on stdin, never command arguments.
const fs=require('node:fs');const crypto=require('node:crypto');const {spawn}=require('node:child_process');
fs.mkdirSync('artifacts/private',{recursive:true});
const file='artifacts/private/deployment.json';
const secrets=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{JWT_SECRET:crypto.randomBytes(48).toString('hex'),SERVICE_TOKEN:crypto.randomBytes(48).toString('hex'),WEBHOOK_SECRET:crypto.randomBytes(48).toString('hex'),CRON_SECRET:crypto.randomBytes(48).toString('hex'),SEED_PASSWORD:crypto.randomBytes(24).toString('base64url')};
fs.writeFileSync(file,JSON.stringify(secrets,null,2));
const isOptimizer=process.argv.includes('--optimizer');
const config=isOptimizer?{SERVICE_TOKEN:secrets.SERVICE_TOKEN,CORE_API_URL:'https://routesphere.vercel.app'}:{...secrets,OPTIMIZER_SERVICE_URL:'https://routesphere-optimizer.vercel.app',CORE_API_URL:'https://routesphere.vercel.app',CORS_ORIGINS:'https://routesphere.vercel.app'};
if(!isOptimizer)fs.writeFileSync('.env.production.local',Object.entries(config).filter(([key])=>key!=='SEED_PASSWORD').map(([key,value])=>`${key}=${value}`).join('\n')+'\n');
async function run(key,value){
 return new Promise((resolve,reject)=>{
  const proc=spawn(process.platform==='win32'?'npx.cmd':'npx',['--yes','vercel@67.0.0','env','add',key,'--project',isOptimizer?'routesphere-optimizer':'routesphere','--environment','production','--sensitive','--yes','--force'],{shell:process.platform==='win32',stdio:['pipe','pipe','pipe']});
  let output='';proc.stdout.on('data',d=>{output+=d;});proc.stderr.on('data',d=>{output+=d;});proc.stdin.end(value);
  proc.on('exit',code=>{console.log(`${key}: ${code===0?'configured':'failed'}`);if(code)reject(new Error(output.replaceAll(value,'[REDACTED]')));else resolve();});
 });
}
async function main(){for(const [key,value] of Object.entries(config))if(key!=='SEED_PASSWORD')await run(key,value);}
if(require.main===module)main().catch(e=>{console.error(e.message);process.exitCode=1;});
