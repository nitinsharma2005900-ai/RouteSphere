const assert=require('node:assert/strict');
const {createClient}=require('redis');
const {getOrSet}=require('../server/cache');
async function main(){
 const client=createClient({url:process.env.REDIS_URL});await client.connect();
 const key=`routesphere:verification:${process.pid}`;await client.del(key);
 let calls=0;const loader=()=>({value:++calls});
 assert.deepEqual(await getOrSet(key,loader),{value:1});assert.deepEqual(await getOrSet(key,loader),{value:1});assert.equal(calls,1);
 const ttl=await client.ttl(key);assert.ok(ttl>0&&ttl<=5);await client.del(key);await client.quit();console.log('Redis cache round trip, reuse and expiry verified');
 await require('../server/cache').close();
}
main().catch(error=>{console.error(error.code||error.message);process.exit(1);});
