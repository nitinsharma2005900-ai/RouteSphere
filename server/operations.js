const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const db = require('./db');
const { JWT_SECRET, cookies, requireRole, canAccessShipment, pythonCall, notify, id, now } = require('./domain');
const hash = value => crypto.createHash('sha256').update(value).digest('hex');
const cookieOptions = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/' };
function issueSession(req, res, token, user) {
  const refresh = crypto.randomBytes(48).toString('base64url');
  const sid = jwt.decode(token).sid;
  const sessions = db.getCollection('sessions');
  sessions.push({ id: sid, userId: user.id, refreshHash: hash(refresh), expiresAt: new Date(Date.now() + 7*86400000).toISOString(), createdAt: now() });
  db.saveCollection('sessions', sessions);
  res.cookie('rs_access', token, { ...cookieOptions, maxAge: 900000 });
  res.cookie('rs_refresh', refresh, { ...cookieOptions, maxAge: 7*86400000 });
}
async function processJobs(limit = 20) {
  const jobs = db.getCollection('jobs');
  for (const job of jobs.filter(j => ['PENDING','RETRY'].includes(j.status) && new Date(j.nextAttemptAt) <= new Date()).slice(0,limit)) {
    job.attempts++;
    try {
      if (process.env.NOTIFICATION_WEBHOOK_URL) {
        const url = new URL(process.env.NOTIFICATION_WEBHOOK_URL);
        if (url.protocol !== 'https:' && process.env.NODE_ENV === 'production') throw new Error('HTTPS required');
        const body = JSON.stringify(db.getCollection('notifications').find(n=>n.id===job.notificationId));
        const signature = crypto.createHmac('sha256',process.env.WEBHOOK_SECRET || '').update(body).digest('hex');
        const response = await fetch(url,{ method:'POST',headers:{'Content-Type':'application/json','X-RouteSphere-Signature':signature,'Idempotency-Key':job.id},body,signal:AbortSignal.timeout(5000),redirect:'error' });
        if (!response.ok) throw new Error('Provider rejected delivery');
        job.channel='WEBHOOK';
      } else job.channel='IN_APP';
      job.status='COMPLETED'; job.completedAt=now(); job.error=null;
    } catch {
      job.status=job.attempts>=5?'DEAD':'RETRY';
      job.error='Notification delivery failed';job.nextAttemptAt=new Date(Date.now()+Math.min(3600000,2**job.attempts*1000)).toISOString();
    }
  }
  db.saveCollection('jobs',jobs);
  return { processed: jobs.filter(j=>j.status==='COMPLETED').length, pending:jobs.filter(j=>['PENDING','RETRY'].includes(j.status)).length,dead:jobs.filter(j=>j.status==='DEAD').length };
}
function routes(app) {
  app.get('/api/cron/jobs',async(req,res)=>res.json(await processJobs(100)));
  app.post('/api/auth/refresh', (req,res) => {
    const refresh=cookies(req).rs_refresh;
    const sessions=db.getCollection('sessions');
    const session=refresh && sessions.find(s=>s.refreshHash===hash(refresh) && !s.revokedAt && new Date(s.expiresAt)>new Date());
    if (!session) return res.status(401).json({error:'Refresh session expired'});
    const user=db.getCollection('users').find(u=>u.id===session.userId && !u.disabled);
    if (!user) return res.status(401).json({error:'Account unavailable'});
    session.revokedAt=now();db.saveCollection('sessions',sessions);
    const token=jwt.sign({id:user.id,email:user.email,role:user.role,name:user.name,sid:id('SESSION')},JWT_SECRET,{expiresIn:'15m',issuer:'routesphere',audience:'routesphere-web',algorithm:'HS256'});
    issueSession(req,res,token,user);res.json({token,user:{id:user.id,name:user.name,email:user.email,role:user.role}});
  });
  app.post('/api/auth/logout',(req,res)=>{
    const sessions=db.getCollection('sessions');const session=sessions.find(s=>s.id===req.user.sid);
    if(session) session.revokedAt=now();db.saveCollection('sessions',sessions);
    res.clearCookie('rs_access',cookieOptions);res.clearCookie('rs_refresh',cookieOptions);res.json({success:true});
  });
  app.get('/api/ready',async(req,res)=>{
    const checks={database:db.pool?'postgresql':'local-json',optimizer:'unconfigured',redis:'unconfigured',files:(process.env.BLOB_STORE_ID||process.env.BLOB_READ_WRITE_TOKEN)?'private-blob':'database'};
    try {
      if(db.pool) await db.pool.query('SELECT 1');
      if(process.env.OPTIMIZER_SERVICE_URL) { const r=await fetch(`${process.env.OPTIMIZER_SERVICE_URL}/health`,{signal:AbortSignal.timeout(8000)});checks.optimizer=r.ok?'healthy':'unavailable'; }
      if(process.env.UPSTASH_REDIS_REST_URL) { const {Redis}=require('@upstash/redis');checks.redis=(await Redis.fromEnv().ping())==='PONG'?'healthy':'unavailable'; }
      else if(process.env.REDIS_URL) {const {createClient}=require('redis');const client=createClient({url:process.env.REDIS_URL});await client.connect();checks.redis=(await client.ping())==='PONG'?'healthy':'unavailable';await client.quit();}
      res.json({status:'READY',checks});
    } catch {res.status(503).json({status:'DEGRADED',checks});}
  });
  app.post('/api/eta/calculate',async(req,res)=>{try{res.json(await pythonCall('/api/v1/eta/calculate',req.body));}catch(e){res.status(e.status||503).json({error:'ETA service unavailable or invalid input'});}});
  app.get('/api/routes',(req,res)=>res.json(db.getCollection('routePlans')));
  app.get('/api/jobs',requireRole('ADMIN','DISPATCHER'),(req,res)=>res.json(db.getCollection('jobs')));
  app.post('/api/jobs/process',requireRole('ADMIN'),async(req,res)=>res.json(await processJobs()));
  app.post('/api/jobs/:id/retry',requireRole('ADMIN'),(req,res)=>{
    const jobs=db.getCollection('jobs');const job=jobs.find(j=>j.id===req.params.id);
    if(!job)return res.status(404).json({error:'Job not found'});
    if(job.status!=='DEAD')return res.status(409).json({error:'Only dead jobs may be manually retried'});
    job.status='PENDING';job.attempts=0;job.nextAttemptAt=now();db.saveCollection('jobs',jobs);res.json(job);
  });
  app.get('/api/audit',requireRole('ADMIN'),(req,res)=>res.json(db.getCollection('auditLogs').slice(-100)));
  app.patch('/api/maintenance/:id',requireRole('ADMIN','DISPATCHER'),(req,res)=>{
    const records=db.getCollection('maintenanceRecords');const record=records.find(r=>r.id===req.params.id);
    if(!record)return res.status(404).json({error:'Work order not found'});
    if(!['SCHEDULED','IN_PROGRESS','COMPLETED','CANCELLED'].includes(req.body.status))return res.status(422).json({error:'Invalid work order status'});
    const vehicles=db.getCollection('vehicles');const vehicle=vehicles.find(v=>v.id===record.vehicleId);
    if(req.body.status==='IN_PROGRESS'){
      if(db.getCollection('shipments').some(s=>s.assignedVehicleId===record.vehicleId&&!['DELIVERED','CANCELLED'].includes(s.status)))return res.status(409).json({error:'Reassign active shipments before starting maintenance'});
      if(vehicle)vehicle.status='MAINTENANCE';
    } else if(record.status==='IN_PROGRESS'&&vehicle&&!records.some(r=>r.id!==record.id&&r.vehicleId===vehicle.id&&r.status==='IN_PROGRESS'))vehicle.status='AVAILABLE';
    db.saveCollection('vehicles',vehicles);
    record.status=req.body.status;record.updatedAt=now();db.saveCollection('maintenanceRecords',records);res.json(record);
  });
  app.get('/api/files/:id',async(req,res)=>{
    const file=db.getCollection('files').find(f=>f.id===req.params.id);
    if(!file)return res.status(404).json({error:'File not found'});
    const shipment=db.getCollection('shipments').find(s=>s.id===file.shipmentId);
    if(!canAccessShipment(req.user,shipment))return res.status(403).json({error:'File access denied'});
    res.setHeader('Cache-Control','private, no-store');res.type(file.mime);
    if(file.pathname){const {get}=await import('@vercel/blob');const blob=await get(file.pathname,{access:'private'});if(!blob)return res.status(404).json({error:'File unavailable'});const chunks=[];for await(const chunk of blob.stream)chunks.push(Buffer.from(chunk));return res.send(Buffer.concat(chunks));}
    res.send(Buffer.from(file.base64,'base64'));
  });
  app.post('/api/webhooks/events',(req,res)=>{
    const signature=req.headers['x-routesphere-signature'];
    if(!process.env.WEBHOOK_SECRET || typeof signature!=='string')return res.status(401).json({error:'Webhook signature required'});
    const expected=crypto.createHmac('sha256',process.env.WEBHOOK_SECRET).update(req.rawBody || JSON.stringify(req.body)).digest('hex');
    if(signature.length!==expected.length || !crypto.timingSafeEqual(Buffer.from(signature),Buffer.from(expected)))return res.status(401).json({error:'Invalid webhook signature'});
    if(typeof req.body.eventId!=='string')return res.status(422).json({error:'eventId required'});
    const events=db.getCollection('webhookEvents');if(events.some(e=>e.id===req.body.eventId))return res.json({deduplicated:true});
    events.push({id:req.body.eventId,type:req.body.type,receivedAt:now()});db.saveCollection('webhookEvents',events);res.status(202).json({accepted:true});
  });
  app.post('/api/dispatch/detect-delays',requireRole('ADMIN','DISPATCHER'),(req,res)=>{
    const shipments=db.getCollection('shipments');let detected=0;
    shipments.filter(s=>!['DELIVERED','CANCELLED'].includes(s.status)&&!s.isDelayed&&new Date(s.deliveryWindowEnd)<new Date()).forEach(s=>{s.isDelayed=true;s.delayReason='Delivery window exceeded';s.updatedAt=now();notify(s,'DELAY_ALERT',s.delayReason);detected++;});
    db.saveCollection('shipments',shipments);res.json({detected});
  });
}
module.exports=routes;module.exports.issueSession=issueSession;module.exports.processJobs=processJobs;
