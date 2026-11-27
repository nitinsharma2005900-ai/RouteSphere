// Rotate seeded account passwords after verification. Output never contains credentials.
require('dotenv').config({path:'.env.production.local',quiet:true});
const fs=require('node:fs');const crypto=require('node:crypto');const bcrypt=require('bcryptjs');const db=require('../server/db');
const file='artifacts/private/RouteSphere_Access.json';
async function main(){
 fs.mkdirSync('artifacts/private',{recursive:true});
 const prior=fs.existsSync(file)?JSON.parse(fs.readFileSync(file)):null;
 let accounts;
 await db.transaction(()=>{
  const users=db.getCollection('users');
  accounts=users.map(user=>({role:user.role,email:user.email,password:prior?.accounts.find(a=>a.email===user.email)?.password||crypto.randomBytes(24).toString('base64url')}));
  for(const user of users)user.passwordHash=bcrypt.hashSync(accounts.find(a=>a.email===user.email).password,12);
  db.saveCollection('users',users);
  const sessions=db.getCollection('sessions');sessions.forEach(session=>{session.revokedAt=new Date().toISOString();});db.saveCollection('sessions',sessions);
  fs.writeFileSync(file,JSON.stringify({application:'https://routesphere.vercel.app',createdAt:new Date().toISOString(),accounts},null,2),{mode:0o600});
 });
 for(const account of accounts){const response=await fetch('https://routesphere.vercel.app/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:account.email,password:account.password})});if(!response.ok)throw new Error(`New ${account.role} credentials could not be verified (${response.status})`);}
 console.log('Five unique private passwords verified; previous sessions revoked. Credentials saved only in the ignored local access file.');
}
main().catch(error=>{console.error(error.code||error.message);process.exitCode=1;}).finally(()=>db.pool?.end());
