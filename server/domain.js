const crypto = require('node:crypto');
const jwt = require('jsonwebtoken');
const db = require('./db');
const { z } = require('zod');
if (process.env.NODE_ENV === 'production' && (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32 || !process.env.DATABASE_URL)) {
  throw new Error('Production requires DATABASE_URL and a strong JWT_SECRET');
}
const JWT_SECRET = process.env.JWT_SECRET || crypto.randomBytes(48).toString('hex');
const id = prefix => `${prefix}-${crypto.randomUUID()}`;
const now = () => new Date().toISOString();
const cookies = req => Object.fromEntries((req.headers.cookie || '').split(';').filter(v => v.includes('=')).map(v => { const i = v.indexOf('='); return [v.slice(0, i).trim(), decodeURIComponent(v.slice(i + 1))]; }));
function authenticate(req, res, next) {
  if (req.user) return next();
  const token = req.headers.authorization?.replace(/^Bearer /, '') || cookies(req).rs_access;
  try {
    const payload = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'], issuer: 'routesphere', audience: 'routesphere-web' });
    const session = db.getCollection('sessions').find(s => s.id === payload.sid && !s.revokedAt && new Date(s.expiresAt) > new Date());
    const user = db.getCollection('users').find(u => u.id === payload.id);
    if (!session || !user || user.disabled) throw new Error('Revoked');
    req.user = { ...payload, role: user.role };
    next();
  } catch { res.status(401).json({ error: 'Sign in required', requestId: req.id }); }
}
const requireRole = (...roles) => (req, res, next) => roles.includes(req.user?.role) ? next() : res.status(403).json({ error: 'Insufficient permissions', requestId: req.id });
function canAccessShipment(user, shipment) {
  if (!shipment) return false;
  if (['ADMIN', 'DISPATCHER', 'WAREHOUSE_OPERATOR'].includes(user.role)) return true;
  if (user.role === 'CUSTOMER') return shipment.customerId === user.id;
  const driver = db.getCollection('drivers').find(d => d.userId === user.id);
  return user.role === 'DRIVER' && driver && shipment.assignedDriverId === driver.id;
}
const visibleShipments = (user, shipments) => shipments.filter(s => canAccessShipment(user, s));
function accessibleVehicles(user) {
  if (['ADMIN', 'DISPATCHER'].includes(user.role)) return db.getCollection('vehicles').map(v => v.id);
  const driver = db.getCollection('drivers').find(d => d.userId === user.id);
  return driver ? [...new Set(db.getCollection('shipments').filter(s => s.assignedDriverId === driver.id && !terminal(s)).map(s => s.assignedVehicleId))] : [];
}
function audit(user, action, resourceId, details = {}) {
  const logs = db.getCollection('auditLogs');
  logs.push({ id: id('AUD'), userId: user?.id, action, resourceId, details, createdAt: now() });
  db.saveCollection('auditLogs', logs);
}
function securityGate(req, res, next) {
  if(req.path==='/api/cron/jobs') {
    const token=req.headers.authorization?.replace(/^Bearer /,'') || '';
    if(!process.env.CRON_SECRET || token.length!==process.env.CRON_SECRET.length || !crypto.timingSafeEqual(Buffer.from(token),Buffer.from(process.env.CRON_SECRET)))return res.status(401).json({error:'Cron authentication required'});
    req.user={id:'SERVICE-CRON',role:'ADMIN'};return next();
  }
  const serviceToken = req.headers['x-service-token'];
  if (process.env.SERVICE_TOKEN && typeof serviceToken === 'string' && serviceToken.length === process.env.SERVICE_TOKEN.length && crypto.timingSafeEqual(Buffer.from(serviceToken), Buffer.from(process.env.SERVICE_TOKEN)) && ['/api/gps/ingest','/api/gps/events','/api/fleet/vehicles'].includes(req.path)) {
    req.user = {id:'SERVICE-TRACKING',role:'ADMIN'};
    return next();
  }
  if (req.path.startsWith('/api/v1/')) req.url = req.url.replace('/api/v1/', '/api/');
  if (['/api/health','/api/auth/login','/api/auth/refresh','/api/auth/demo-accounts'].includes(req.path) || req.path.startsWith('/api/track/') || req.path === '/api/webhooks/events') return next();
  authenticate(req, res, () => {
    const path = req.path;
    const internal = ['/api/analytics','/api/maintenance','/api/reports/analytics','/api/reports/maintenance','/api/reports/route-optimization','/api/reports/dispatch-manifest','/api/routes','/api/jobs','/api/audit'];
    if (internal.some(p => path.startsWith(p)) && !['ADMIN','DISPATCHER'].includes(req.user.role)) return res.status(403).json({ error: 'Insufficient permissions' });
    if ((path.startsWith('/api/gps') || path.startsWith('/api/fleet')) && !['ADMIN','DISPATCHER','DRIVER'].includes(req.user.role)) return res.status(403).json({ error: 'Location access denied' });
    const match = path.match(/^\/api\/(?:shipments|reports\/(?:shipment-summary|shipping-label|pod))\/([^/]+)/);
    const shipmentId = match?.[1] || req.body?.shipmentId;
    if (shipmentId) {
      const shipment = db.getCollection('shipments').find(s => s.id === shipmentId || s.trackingNumber === shipmentId);
      if (shipment && !canAccessShipment(req.user, shipment)) return res.status(403).json({ error: 'Shipment access denied' });
    }
    const json = res.json.bind(res);
    res.json = body => {
      if (!['GET','HEAD'].includes(req.method) && res.statusCode < 400) audit(req.user, `${req.method} ${path}`, shipmentId, { requestId: req.id });
      return json(body);
    };
    next();
  });
}
const shipmentSchema = z.object({ recipientName: z.string().trim().min(1).max(150), recipientAddress: z.string().trim().min(3).max(500), weightKg: z.coerce.number().positive().max(100000), volumeM3: z.coerce.number().positive().max(1000), priority: z.enum(['STANDARD','EXPRESS','EXPEDITED','URGENT','HIGH','CRITICAL','CRITICAL_MEDICAL']).optional(), packageCount: z.coerce.number().int().positive().max(10000).optional(), recipientLat: z.coerce.number().min(-90).max(90).optional(), recipientLng: z.coerce.number().min(-180).max(180).optional() });
function validateShipment(body) {
  const parsed = shipmentSchema.safeParse(body);
  return parsed.success ? null : parsed.error.issues.map(e => `${e.path.join('.')}: ${e.message}`).join('; ');
}
const terminal = s => ['DELIVERED','CANCELLED'].includes(s.status);
function releaseAssignments(shipment) {
  const active = db.getCollection('shipments').filter(s => s.id !== shipment.id && !terminal(s));
  const vehicles = db.getCollection('vehicles');
  const drivers = db.getCollection('drivers');
  const vehicle = vehicles.find(v => v.id === shipment.assignedVehicleId);
  const driver = drivers.find(d => d.id === shipment.assignedDriverId);
  if (vehicle && !active.some(s => s.assignedVehicleId === vehicle.id)) vehicle.status = 'AVAILABLE';
  if (driver && !active.some(s => s.assignedDriverId === driver.id)) { driver.status = 'AVAILABLE'; driver.activeVehicleId = null; }
  db.saveCollection('vehicles', vehicles); db.saveCollection('drivers', drivers);
}
function notify(shipment, type, message) {
  const notices = db.getCollection('notifications');
  const notification = { id: id('NOTIF'), userId: shipment.customerId, shipmentId: shipment.id, title: `${shipment.trackingNumber}: ${type.replaceAll('_',' ')}`, type, message, isRead: false, createdAt: now() };
  notices.unshift(notification); db.saveCollection('notifications', notices);
  const jobs = db.getCollection('jobs');
  jobs.push({ id: notification.id, notificationId: notification.id, status: 'PENDING', attempts: 0, nextAttemptAt: now(), createdAt: now() });
  db.saveCollection('jobs', jobs);
}
function addHistory(shipment, notes, location) {
  const history = db.getCollection('shipmentHistory');
  history.push({ id: id('HIST'), shipmentId: shipment.id, status: shipment.status, notes, location: location || shipment.recipientAddress, recordedAt: now() });
  db.saveCollection('shipmentHistory', history);
}
function transition(req, res, shipment, target) {
  const edges = { PENDING: ['WAREHOUSE_RECEIVED','READY_FOR_DISPATCH','CANCELLED'], WAREHOUSE_RECEIVED: ['LOADING','READY_FOR_DISPATCH','CANCELLED'], READY_FOR_DISPATCH: ['LOADING','DISPATCHED','CANCELLED'], LOADING: ['DISPATCHED','IN_TRANSIT','CANCELLED'], DISPATCHED: ['IN_TRANSIT','CANCELLED'], IN_TRANSIT: ['OUT_FOR_DELIVERY','CANCELLED'], OUT_FOR_DELIVERY: ['CANCELLED'], DELIVERED: [], CANCELLED: [] };
  if (!['ADMIN','DISPATCHER','WAREHOUSE_OPERATOR','DRIVER'].includes(req.user.role)) return res.status(403).json({ error: 'Status change denied' });
  if (req.user.role === 'WAREHOUSE_OPERATOR' && !['WAREHOUSE_RECEIVED','LOADING','READY_FOR_DISPATCH'].includes(target)) return res.status(403).json({ error: 'Warehouse transition denied' });
  if (req.user.role === 'DRIVER' && !['IN_TRANSIT','OUT_FOR_DELIVERY'].includes(target)) return res.status(403).json({ error: 'Driver transition denied' });
  if (target === shipment.status) return res.json({ success: true, deduplicated: true, shipment });
  if (!edges[shipment.status]?.includes(target)) return res.status(409).json({ error: `Invalid transition ${shipment.status} → ${target}. Delivery requires signed POD.` });
  if (['DISPATCHED','IN_TRANSIT','OUT_FOR_DELIVERY'].includes(target) && !shipment.assignedVehicleId) return res.status(409).json({ error: 'Vehicle assignment required' });
  shipment.status = target; shipment.updatedAt = now();
  db.saveCollection('shipments', db.getCollection('shipments'));
  addHistory(shipment, req.body?.notes || `Status: ${target}`, req.body?.location);
  if (terminal(shipment)) releaseAssignments(shipment);
  notify(shipment, 'STATUS_CHANGED', `Shipment is ${target}`);
  res.json({ success: true, shipment });
}
function assign(req, res, reassign) {
  const { shipmentId } = req.body;
  const vehicleId = reassign ? req.body.newVehicleId : req.body.vehicleId;
  const driverId = reassign ? req.body.newDriverId : req.body.driverId;
  const shipments = db.getCollection('shipments');
  const shipment = shipments.find(s => s.id === shipmentId);
  const vehicles = db.getCollection('vehicles'); const drivers = db.getCollection('drivers');
  const vehicle = vehicles.find(v => v.id === vehicleId || v.vehicleNumber === vehicleId);
  const driver = drivers.find(d => d.id === driverId || d.userId === driverId);
  if (!shipment || !vehicle || !driver) return res.status(404).json({ error: 'Shipment, vehicle or driver not found' });
  if (terminal(shipment)) return res.status(409).json({ error: 'Shipment is closed' });
  if (shipment.assignedVehicleId === vehicle.id && shipment.assignedDriverId === driver.id) return res.json({ success: true, deduplicated: true, shipment });
  if (shipment.assignedVehicleId && !reassign) return res.status(409).json({ error: 'Shipment already assigned. Use reassignment.' });
  const active = shipments.filter(s => s.id !== shipment.id && !terminal(s));
  if (['MAINTENANCE','OFFLINE'].includes(vehicle.status) || ['OFF_DUTY','ON_LEAVE','INACTIVE'].includes(driver.status)) return res.status(409).json({ error: 'Vehicle or driver unavailable' });
  if (active.some(s => (s.assignedVehicleId === vehicle.id && s.assignedDriverId !== driver.id) || (s.assignedDriverId === driver.id && s.assignedVehicleId !== vehicle.id))) return res.status(409).json({ error: 'Assignment conflict: resource already in use' });
  const loads = active.filter(s => s.assignedVehicleId === vehicle.id);
  const weight = loads.reduce((n, s) => n + Number(s.weightKg), Number(shipment.weightKg));
  const volume = loads.reduce((n, s) => n + Number(s.volumeM3), Number(shipment.volumeM3));
  if (weight > vehicle.capacityWeightKg || volume > vehicle.capacityVolumeM3) return res.status(400).json({ error: 'Capacity Violation', message: 'Combined cargo exceeds vehicle weight or volume capacity' });
  if (reassign) releaseAssignments(shipment);
  shipment.assignedVehicleId = vehicle.id; shipment.assignedDriverId = driver.id;
  if (!reassign || ['PENDING','WAREHOUSE_RECEIVED','READY_FOR_DISPATCH','LOADING'].includes(shipment.status)) shipment.status = 'DISPATCHED';
  shipment.updatedAt = now(); vehicle.status = 'ASSIGNED'; driver.status = 'ASSIGNED'; driver.activeVehicleId = vehicle.id;
  db.saveCollection('shipments', shipments); db.saveCollection('vehicles', vehicles); db.saveCollection('drivers', drivers);
  addHistory(shipment, `${reassign ? 'Reassigned' : 'Assigned'} to ${vehicle.vehicleNumber}; ${driver.name}`);
  notify(shipment, 'DISPATCHED', `Vehicle ${vehicle.vehicleNumber} assigned`);
  res.json({ success: true, shipment });
}
function kpis() {
  const shipments = db.getCollection('shipments'); const vehicles = db.getCollection('vehicles'); const drivers = db.getCollection('drivers');
  const delivered = shipments.filter(s => s.status === 'DELIVERED');
  const onTime = delivered.filter(s => s.actualDelivery && new Date(s.actualDelivery) <= new Date(s.deliveryWindowEnd || s.estimatedDelivery));
  const active = vehicles.filter(v => ['IN_TRANSIT','ASSIGNED'].includes(v.status));
  const weeklyVolume = Array.from({length:7}, (_, i) => {
    const date = new Date(Date.now() - (6-i)*86400000).toISOString().slice(0,10);
    return { day: new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US',{weekday:'short',timeZone:'UTC'}), date, delivered: delivered.filter(s => s.actualDelivery?.startsWith(date)).length, delayed: shipments.filter(s => s.isDelayed && s.updatedAt?.startsWith(date)).length };
  });
  return { totalShipments: shipments.length, inTransit: shipments.filter(s => ['IN_TRANSIT','OUT_FOR_DELIVERY'].includes(s.status)).length, delivered: delivered.length, delayed: shipments.filter(s => s.isDelayed).length, fleetTotal: vehicles.length, fleetActive: active.length, fleetUtilizationRate: vehicles.length ? +(100*active.length/vehicles.length).toFixed(1) : 0, onTimeDeliveryRate: delivered.length ? +(100*onTime.length/delivered.length).toFixed(1) : 0, driversAvailable: drivers.filter(d => d.status === 'AVAILABLE').length, weeklyVolume };
}
const distance = (a,b,c,d) => { const rad = Math.PI/180; const x = Math.sin((c-a)*rad/2)**2+Math.cos(a*rad)*Math.cos(c*rad)*Math.sin((d-b)*rad/2)**2; return 12742*Math.asin(Math.sqrt(Math.min(1,x))); };
async function gpsIngest(req,res) {
  const b = req.body;
  const vehicle = db.getCollection('vehicles').find(v => v.id === (b.vehicle_id || b.vehicleId) || v.vehicleNumber === (b.vehicle_id || b.vehicleId));
  if (!vehicle) return res.status(404).json({error:'Vehicle not found'});
  if (!accessibleVehicles(req.user).includes(vehicle.id)) return res.status(403).json({error:'Vehicle access denied'});
  const shipmentId=b.shipment_id||b.shipmentId;
  if(shipmentId){
    const shipment=db.getCollection('shipments').find(s=>s.id===shipmentId);
    if(!shipment)return res.status(404).json({error:'Shipment not found'});
    if(!canAccessShipment(req.user,shipment))return res.status(403).json({error:'Shipment access denied'});
    if(shipment.assignedVehicleId!==vehicle.id)return res.status(409).json({error:'GPS shipment does not belong to this vehicle'});
  }
  const eventId = b.event_id || b.eventId;
  const time = new Date(b.timestamp).getTime();
  const speed = b.speed_kmh ?? b.speedKmh ?? 0;
  if (typeof eventId !== 'string' || !eventId.trim() || eventId.length > 150 || ![b.latitude,b.longitude,speed,b.heading??0].every(Number.isFinite) || (b.heading??0)<0 || (b.heading??0)>360 || Math.abs(b.latitude)>90 || Math.abs(b.longitude)>180 || speed<0 || speed>250 || typeof b.timestamp!=='string' || !/T.*(Z|[+-]\d{2}:\d{2})$/.test(b.timestamp) || !Number.isFinite(time) || time>Date.now()+300000) return res.status(422).json({error:'Invalid GPS event, coordinates, speed or timestamp'});
  const events = db.getCollection('gpsEvents');
  const existing = events.find(e => e.event_id === eventId);
  if (existing) {
    if (existing.vehicle_id !== vehicle.id || existing.latitude !== b.latitude || existing.longitude !== b.longitude || new Date(existing.timestamp).getTime() !== time) return res.status(409).json({error:'Event ID reused with different data'});
    return res.json({status:'ACK_DEDUPLICATED',latest_position_applied:false});
  }
  const previous = events.filter(e => e.vehicle_id===vehicle.id && !e.anomaly && !e.outOfOrder).sort((a,b) => new Date(b.timestamp)-new Date(a.timestamp))[0];
  const outOfOrder = !!previous && time<=new Date(previous.timestamp).getTime();
  const anomaly = !!previous && !outOfOrder && distance(previous.latitude,previous.longitude,b.latitude,b.longitude)/((time-new Date(previous.timestamp).getTime())/3600000)>220;
  const event = {event_id:eventId,vehicle_id:vehicle.id,shipment_id:shipmentId,recordedByUserId:req.user.id,latitude:b.latitude,longitude:b.longitude,speed_kmh:speed,heading:b.heading || 0,timestamp:new Date(time).toISOString(),receivedAt:now(),outOfOrder,anomaly};
  events.push(event); db.saveCollection('gpsEvents',events);
  if (!outOfOrder && !anomaly) {
    const vehicles = db.getCollection('vehicles'); vehicle.currentLat=b.latitude; vehicle.currentLng=b.longitude; vehicle.lastGpsAt=event.timestamp; db.saveCollection('vehicles',vehicles);
    const shipments=db.getCollection('shipments');
    for(const shipment of shipments.filter(s=>s.assignedVehicleId===vehicle.id&&!terminal(s))){
      const minutes=distance(b.latitude,b.longitude,shipment.recipientLat,shipment.recipientLng)*1.25/(speed>=10?speed:40)*60*1.15;
      shipment.estimatedDelivery=new Date(Date.now()+minutes*60000).toISOString();shipment.etaUpdatedAt=event.receivedAt;shipment.etaSource='GPS_HEURISTIC';
      if(shipment.status==='DISPATCHED'&&speed>1){shipment.status='IN_TRANSIT';addHistory(shipment,'Movement detected from assigned vehicle GPS');}
      if(new Date(shipment.estimatedDelivery)>new Date(shipment.deliveryWindowEnd)&&!shipment.isDelayed){shipment.isDelayed=true;shipment.delayReason='Projected arrival exceeds delivery window';notify(shipment,'DELAY_ALERT',shipment.delayReason);}
    }
    db.saveCollection('shipments',shipments);
  }
  res.json({status:'ACCEPTED',outOfOrder,anomaly,latest_position_applied:!outOfOrder&&!anomaly,event});
}
async function pythonCall(path, payload) {
  if (!process.env.OPTIMIZER_SERVICE_URL) { const error = new Error('Optimization service is not configured'); error.status = 503; throw error; }
  const response = await fetch(`${process.env.OPTIMIZER_SERVICE_URL}${path}`, {method:'POST',headers:{'Content-Type':'application/json','X-Service-Token':process.env.SERVICE_TOKEN || ''},body:JSON.stringify(payload),signal:AbortSignal.timeout(12000)});
  if (!response.ok) { const error = new Error('Optimization rejected input or is unavailable'); error.status=response.status>=500?503:422; throw error; }
  return response.json();
}
async function optimizer(req,res) {
  try {
    const result = await pythonCall('/api/v1/optimize-route',req.body);
    const plan = {...result,id:id('ROUTE'),createdAt:now(),baseline_distance_km:result.original_distance_km,total_demand_kg:result.optimized_stops.reduce((n,s)=>n+(s.demand_weight_kg||0),0),vehicle_capacity_kg:req.body.vehicle?.max_weight_kg??2000};
    const plans=db.getCollection('routePlans'); plans.push(plan); db.saveCollection('routePlans',plans);
    res.json(plan);
  } catch(e) { res.status(e.status||503).json({error:e.status===422?e.message:'Route service unavailable. Please retry.'}); }
}
function imageBuffer(value) {
  if (typeof value !== 'string' || value.length>2800000 || !/^data:image\/(png|jpeg);base64,/.test(value)) return null;
  const buffer=Buffer.from(value.split(',')[1],'base64');
  const png=buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  const jpeg=buffer[0]===255 && buffer[1]===216 && buffer.at(-2)===255 && buffer.at(-1)===217;
  if (!(png || jpeg) || buffer.length>2000000) return null;
  try {
    const image=png?require('pngjs').PNG.sync.read(buffer):require('jpeg-js').decode(buffer,{maxMemoryUsageInMB:64});
    return image.width>0&&image.height>0&&image.width*image.height<=16000000 ? buffer : null;
  } catch {return null;}
}
async function submitPod(req,res) {
  if (!['ADMIN','DRIVER'].includes(req.user.role)) return res.status(403).json({error:'Only assigned driver or administrator may submit POD'});
  const shipments=db.getCollection('shipments'); const shipment=shipments.find(s=>s.id===req.body.shipmentId);
  if (!shipment) return res.status(404).json({error:'Shipment not found'});
  const pods=db.getCollection('proofOfDeliveries');
  if (pods.some(p=>p.shipmentId===shipment.id)) return res.status(409).json({error:'Delivery proof already exists'});
  if (!['DISPATCHED','IN_TRANSIT','OUT_FOR_DELIVERY'].includes(shipment.status)) return res.status(409).json({error:'Shipment must be dispatched before delivery'});
  const signature=req.body.signatureBase64;
  if (!req.body.recipientName?.trim() || !imageBuffer(signature) || ![req.body.deliveryLat,req.body.deliveryLng].every(Number.isFinite) || Math.abs(req.body.deliveryLat)>90 || Math.abs(req.body.deliveryLng)>180) return res.status(422).json({error:'Recipient, PNG/JPEG signature and valid delivery coordinates required'});
  if (req.body.photoBase64 && !imageBuffer(req.body.photoBase64)) return res.status(422).json({error:'Photo must be a valid PNG/JPEG under 2 MB'});
  const files=db.getCollection('files');
  const store=async (data,kind) => {
    if (!data) return null;
    const file={id:id('FILE'),shipmentId:shipment.id,kind,sha256:crypto.createHash('sha256').update(imageBuffer(data)).digest('hex'),mime:data.startsWith('data:image/png')?'image/png':'image/jpeg',createdAt:now()};
    if (process.env.BLOB_READ_WRITE_TOKEN || process.env.BLOB_STORE_ID) {
      const {put}=await import('@vercel/blob');
      const blob=await put(`pod/${shipment.id}/${file.id}`,imageBuffer(data),{access:'private',contentType:file.mime}); file.pathname=blob.pathname;
    } else file.base64=imageBuffer(data).toString('base64');
    files.push(file); return file.id;
  };
  const signatureFileId=await store(signature,'signature'); const photoFileId=await store(req.body.photoBase64,'photo');
  db.saveCollection('files',files);
  const pod={id:id('POD'),shipmentId:shipment.id,recipientName:req.body.recipientName.trim(),signatureUrl:signature,signatureFileId,photoFileId,deliveryLat:req.body.deliveryLat,deliveryLng:req.body.deliveryLng,notes:req.body.notes||'',deliveredAt:now(),signatureHash:files.find(f=>f.id===signatureFileId).sha256};
  pods.push(pod);db.saveCollection('proofOfDeliveries',pods);
  shipment.status='DELIVERED';shipment.actualDelivery=pod.deliveredAt;shipment.updatedAt=now();db.saveCollection('shipments',shipments);
  addHistory(shipment,`Delivery signed by ${pod.recipientName}`); releaseAssignments(shipment);notify(shipment,'DELIVERY_COMPLETED',`Received by ${pod.recipientName}`);
  res.status(201).json({success:true,pod});
}
module.exports={JWT_SECRET,authenticate,requireRole,securityGate,canAccessShipment,visibleShipments,accessibleVehicles,audit,notify,transition,assign,kpis,gpsIngest,optimizer,submitPod,validateShipment,pythonCall,cookies,id,now};
