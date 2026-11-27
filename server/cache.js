let client;
async function redis(){
  if(process.env.UPSTASH_REDIS_REST_URL){const {Redis}=require('@upstash/redis');return Redis.fromEnv();}
  if(!process.env.REDIS_URL)return null;
  if(!client){const {createClient}=require('redis');client=createClient({url:process.env.REDIS_URL,socket:{connectTimeout:3000,reconnectStrategy:false}});client.on('error',()=>{});}
  if(!client.isOpen)await client.connect();
  return client;
}
async function getOrSet(key,load){
  let store;
  try{store=await redis();const value=store&&await store.get(key);if(value)return typeof value==='string'?JSON.parse(value):value;}catch{/* Database remains authoritative when a disposable cache is unavailable. */}
  const value=load();
  try{if(store){if(process.env.UPSTASH_REDIS_REST_URL)await store.set(key,value,{ex:5});else await store.set(key,JSON.stringify(value),{EX:5});}}catch{/* A cache outage must not lose committed business data. */}
  return value;
}
async function close(){if(client?.isOpen)await client.quit();client=null;}
module.exports={getOrSet,close};
