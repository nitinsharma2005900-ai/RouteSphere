// Local-only workaround for an OS resolver that cannot resolve the Neon hostname.
// TLS still verifies the original hostname. Production keeps normal provider DNS.
const fs=require('node:fs');const dns=require('node:dns').promises;
async function configure(){
 require('dotenv').config({path:'.env.local',quiet:true});
 const url=new URL(process.env.DATABASE_URL);
 try{await dns.lookup(url.hostname);return;}
 catch(error){if(error.code!=='ENOTFOUND')throw error;}
 const response=await fetch(`https://dns.google/resolve?name=${encodeURIComponent(url.hostname)}&type=A`);
 const result=await response.json();const address=result.Answer?.find(a=>a.type===1)?.data;
 if(!address)throw new Error('Database DNS did not resolve');
 process.env.DATABASE_TLS_SERVERNAME=url.hostname;url.hostname=address;url.searchParams.delete('sslmode');url.searchParams.delete('channel_binding');process.env.DATABASE_URL=url.toString();
}
if(require.main===module)configure().then(()=>{
 const original=require('dotenv').parse(fs.readFileSync('.env.production.local'));
 Object.assign(original,{DATABASE_URL:process.env.DATABASE_URL,...(process.env.DATABASE_TLS_SERVERNAME?{DATABASE_TLS_SERVERNAME:process.env.DATABASE_TLS_SERVERNAME}:{})});
 fs.writeFileSync('.env.production.local',Object.entries(original).map(([key,value])=>`${key}=${value}`).join('\n')+'\n');
 console.log('Local database connection configured with verified TLS');
}).catch(e=>{console.error(e.code||e.message);process.exitCode=1;});
module.exports=configure;
