require('dotenv').config({path:['.env.development.local','.env.local','.env'],quiet:true});
const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const db = require('./db');
const PdfReportGenerator = require('./pdfGenerator');

const app = express();
const PORT = process.env.PORT || 5010;
const { JWT_SECRET, authenticate, requireRole, securityGate, visibleShipments, notify, transition, assign, kpis, gpsIngest, optimizer, submitPod } = require('./domain');

app.disable('x-powered-by');
app.set('trust proxy', requestProxyTrust);
function requestProxyTrust(address, index) { return index === 0; }
app.use(cors({ origin: (process.env.CORS_ORIGINS || 'http://localhost:3000').split(','), credentials: true }));

// Request Logging and Correlation ID Middleware
app.use((req, res, next) => {
  req.id = `req-${Date.now()}-${Math.random().toString(36).substr(2, 6)}`;
  res.setHeader('X-Request-Id', req.id);
  res.setHeader('Cache-Control','private, no-store');
  const startedAt=Date.now();
  res.on('finish',()=>{if(process.env.NODE_ENV==='production')console.log(JSON.stringify({event:'request_completed',requestId:req.id,method:req.method,route:req.route?.path||'unmatched',status:res.statusCode,durationMs:Date.now()-startedAt}));});
  next();
});

app.use(require('helmet')());
app.use(express.json({ limit: '3mb', verify: (req,res,buffer) => { req.rawBody = buffer.toString('utf8'); } }));
app.use('/api/auth/login', require('express-rate-limit').rateLimit({ windowMs: 900000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false }));
app.use(db.middleware);
app.use(securityGate);
require('./operations')(app);

// ==========================================
// 0. HEALTH CHECK
// ==========================================
app.get('/api/health', (req, res) => {
  res.json({
    status: 'HEALTHY',
    service: 'routesphere-core-api',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// ==========================================
// 1. AUTHENTICATION & DEMO ACCOUNTS
// ==========================================
app.post('/api/auth/login', (req, res) => {
  const { email, password } = req.body;
  if(typeof email!=='string'||typeof password!=='string'||email.length>254||password.length>512)return res.status(400).json({error:'Email and password must be valid strings'});
  const users = db.getCollection('users');
  const user = users.find(u => u.email.toLowerCase() === email?.toLowerCase());

  const isMatch = user && typeof password === 'string' && bcrypt.compareSync(password, user.passwordHash);
  if (!user || !isMatch) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }

  const token = jwt.sign(
    { id: user.id, email: user.email, role: user.role, name: user.name, sid: require('node:crypto').randomUUID() },
    JWT_SECRET,
    { expiresIn: '15m', issuer: 'routesphere', audience: 'routesphere-web', algorithm: 'HS256' }
  );

  require('./operations').issueSession(req, res, token, user);
  return res.json({
    token,
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      phone: user.phone,
      avatar: user.avatar
    }
  });
});

app.get('/api/auth/me', authenticate, (req, res) => {
  const users = db.getCollection('users');
  const user = users.find(u => u.id === req.user.id);
  if (!user) return res.status(404).json({ error: 'User profile not found' });
  res.json({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    phone: user.phone,
    avatar: user.avatar
  });
});

// Demo accounts list for instant one-click login in the UI
app.get('/api/auth/demo-accounts', (req, res) => res.json([]));

// ==========================================
// 2. SHIPMENTS MODULE (CRUD, Filters, Tracking)
// ==========================================
app.get('/api/shipments', authenticate, (req, res) => {
  const shipments = db.getCollection('shipments');
  const { status, search } = req.query;
  let filtered = visibleShipments(req.user, shipments);

  // RBAC Filtering: Customers only see their own shipments
  if (req.user.role === 'CUSTOMER') {
    filtered = filtered.filter(s => s.customerId === req.user.id);
  }

  if (status && status !== 'ALL') {
    filtered = filtered.filter(s => s.status === status);
  }

  if (search) {
    const q = search.toLowerCase();
    filtered = filtered.filter(s =>
      s.trackingNumber.toLowerCase().includes(q) ||
      (s.recipientName && s.recipientName.toLowerCase().includes(q)) ||
      (s.recipientAddress && s.recipientAddress.toLowerCase().includes(q))
    );
  }

  res.json({
    count: filtered.length,
    shipments: filtered.slice(Math.max(0, Number(req.query.offset) || 0), Math.max(0, Number(req.query.offset) || 0) + Math.min(500, Math.max(1, Number(req.query.limit) || 100)))
  });
});

app.get('/api/shipments/:id', authenticate, (req, res) => {
  const shipments = db.getCollection('shipments');
  const shipment = shipments.find(s => s.id === req.params.id || s.trackingNumber === req.params.id);
  if (!shipment) return res.status(404).json({ error: 'Shipment not found' });

  const history = db.getCollection('shipmentHistory').filter(h => h.shipmentId === shipment.id);
  res.json({ ...shipment, history });
});

// Public Tracking by Tracking Number (For Customer Tracking Portal)
app.get('/api/track/:trackingNumber', (req, res) => {
  const shipments = db.getCollection('shipments');
  const shipment = shipments.find(s => s.trackingNumber.toUpperCase() === req.params.trackingNumber.toUpperCase());
  if (!shipment) return res.status(404).json({ error: 'Tracking number not found' });

  const history = db.getCollection('shipmentHistory').filter(h => h.shipmentId === shipment.id);

  res.json({
    trackingNumber: shipment.trackingNumber, status: shipment.status,
    originAddress: 'Origin logistics hub', destinationAddress: 'Destination delivery area',
    estimatedDelivery: shipment.estimatedDelivery, isDelayed: shipment.isDelayed,
    history: history.map(h => ({status:h.status, recordedAt:h.recordedAt, notes:'Shipment checkpoint recorded'}))
  });
});

app.post('/api/shipments', authenticate, requireRole('ADMIN', 'DISPATCHER', 'WAREHOUSE_OPERATOR'), (req, res) => {
  const shipments = db.getCollection('shipments');
  const { senderName, senderAddress, recipientName, recipientAddress, weightKg, volumeM3, priority, description } = req.body;

  const invalid = require('./domain').validateShipment(req.body);
  if (invalid) return res.status(400).json({ error: invalid });
  const trackingNumber = `RS-${require('node:crypto').randomUUID().slice(0, 12).toUpperCase()}`;

  const newShipment = {
    id: `SHP-${require('node:crypto').randomUUID()}`,
    trackingNumber,
    senderName: senderName || 'Logistics Depot',
    senderAddress: senderAddress || '100 Industrial Pkwy, South San Francisco, CA',
    senderLat: Number(req.body.senderLat ?? 37.6547),
    senderLng: Number(req.body.senderLng ?? -122.4077),
    recipientName,
    recipientAddress,
    recipientLat: Number(req.body.recipientLat ?? 37.7749),
    recipientLng: Number(req.body.recipientLng ?? -122.4194),
    recipientPhone: req.body.recipientPhone || '+1 (555) 000-1122',
    customerId: 'USR-CUSTOMER-01',
    creatorId: req.user.id,
    weightKg: Number(weightKg) || 10,
    volumeM3: Number(volumeM3) || 0.5,
    packageCount: Number(req.body.packageCount) || 1,
    description: description || 'Standard Freight',
    status: 'PENDING',
    priority: priority || 'STANDARD',
    deliveryWindowStart: new Date().toISOString(),
    deliveryWindowEnd: new Date(Date.now() + 86400000).toISOString(),
    estimatedDelivery: new Date(Date.now() + 3600000 * 5).toISOString(),
    isDelayed: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString()
  };

  shipments.unshift(newShipment);
  db.saveCollection('shipments', shipments);

  // Status History
  const history = db.getCollection('shipmentHistory');
  history.push({
    id: `HIST-${Date.now()}`,
    shipmentId: newShipment.id,
    status: 'PENDING',
    location: newShipment.senderAddress,
    notes: `Shipment order created by ${req.user.name}`,
    recordedAt: new Date().toISOString()
  });
  db.saveCollection('shipmentHistory', history);

  res.status(201).json(newShipment);
});

// Update shipment details (PUT)
app.put('/api/shipments/:id', authenticate, requireRole('ADMIN', 'DISPATCHER'), (req, res) => {
  const shipments = db.getCollection('shipments');
  const idx = shipments.findIndex(s => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Shipment not found' });

  const invalid = require('./domain').validateShipment({ ...shipments[idx], ...req.body });
  if (invalid) return res.status(400).json({ error: invalid });
  if (shipments[idx].assignedVehicleId && (req.body.weightKg !== undefined || req.body.volumeM3 !== undefined)) return res.status(409).json({ error: 'Cancel or reassign before changing cargo capacity' });
  const allowedUpdates = ['recipientName', 'recipientAddress', 'recipientPhone', 'weightKg', 'volumeM3', 'priority', 'description'];
  allowedUpdates.forEach(key => {
    if (req.body[key] !== undefined) {
      shipments[idx][key] = req.body[key];
    }
  });
  shipments[idx].updatedAt = new Date().toISOString();
  db.saveCollection('shipments', shipments);
  res.json(shipments[idx]);
});

// Delete or cancel shipment
app.delete('/api/shipments/:id', authenticate, requireRole('ADMIN', 'DISPATCHER'), (req, res) => {
  const shipments = db.getCollection('shipments');
  const idx = shipments.findIndex(s => s.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Shipment not found' });

  transition(req, res, shipments[idx], 'CANCELLED');
});

// Update shipment status / advance state machine
const updateShipmentStatusHandler = (req, res) => {
 const shipment = db.getCollection('shipments').find(s => s.id === req.params.id || s.trackingNumber === req.params.id);
 if (!shipment) return res.status(404).json({ error: 'Shipment not found' });
 return transition(req, res, shipment, req.body.status);
};

app.patch('/api/shipments/:id/status', authenticate, updateShipmentStatusHandler);
app.put('/api/shipments/:id/status', authenticate, updateShipmentStatusHandler);

// ==========================================
// 3. FLEET & DRIVERS MODULE
// ==========================================
app.get('/api/fleet/vehicles', authenticate, (req, res) => {
  const vehicles = db.getCollection('vehicles');
  res.json(req.user.role === 'DRIVER' ? vehicles.filter(v=>require('./domain').accessibleVehicles(req.user).includes(v.id)) : vehicles);
});

app.patch('/api/fleet/vehicles/:id/status', authenticate, requireRole('ADMIN', 'DISPATCHER'), (req, res) => {
  const vehicles = db.getCollection('vehicles');
  const idx = vehicles.findIndex(v => v.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Vehicle not found' });

  if (!['AVAILABLE','MAINTENANCE','OFFLINE'].includes(req.body.status)) return res.status(422).json({error:'Invalid vehicle status'});
  if (db.getCollection('shipments').some(s=>s.assignedVehicleId===vehicles[idx].id&&!['DELIVERED','CANCELLED'].includes(s.status))) return res.status(409).json({error:'Vehicle has active assignments'});
  if (req.body.fuelLevel !== undefined && (!Number.isFinite(req.body.fuelLevel)||req.body.fuelLevel<0||req.body.fuelLevel>100)) return res.status(422).json({error:'Invalid fuel level'});
  vehicles[idx].status = req.body.status;
  if (req.body.fuelLevel !== undefined) vehicles[idx].fuelLevel = req.body.fuelLevel;
  db.saveCollection('vehicles', vehicles);
  res.json(vehicles[idx]);
});

app.get('/api/fleet/drivers', authenticate, (req, res) => {
  const drivers = db.getCollection('drivers');
  res.json(req.user.role === 'DRIVER' ? drivers.filter(d=>d.userId===req.user.id) : drivers);
});

app.patch('/api/fleet/drivers/:id/status', authenticate, requireRole('ADMIN', 'DISPATCHER'), (req, res) => {
  const drivers = db.getCollection('drivers');
  const idx = drivers.findIndex(d => d.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Driver not found' });

  if (!['AVAILABLE','OFF_DUTY','ON_LEAVE'].includes(req.body.status)) return res.status(422).json({error:'Invalid driver status'});
  if (db.getCollection('shipments').some(s=>s.assignedDriverId===drivers[idx].id&&!['DELIVERED','CANCELLED'].includes(s.status))) return res.status(409).json({error:'Driver has active assignments'});
  drivers[idx].status = req.body.status;
  db.saveCollection('drivers', drivers);
  res.json(drivers[idx]);
});

// Assign vehicle & driver to shipment with capacity check
app.post('/api/dispatch/assign', authenticate, requireRole('ADMIN', 'DISPATCHER'), (req, res) => assign(req, res, false));
app.post('/api/dispatch/reassign', authenticate, requireRole('ADMIN', 'DISPATCHER'), (req, res) => assign(req, res, true));

// Report Delay
app.post('/api/dispatch/report-delay', authenticate, (req, res) => {
  const { shipmentId, reason, delayMinutes } = req.body;
  const shipments = db.getCollection('shipments');
  const sIdx = shipments.findIndex(s => s.id === shipmentId);
  if (sIdx === -1) return res.status(404).json({ error: 'Shipment not found' });

  if (!['ADMIN','DISPATCHER','DRIVER'].includes(req.user.role)) return res.status(403).json({ error: 'Forbidden' });
  if (typeof reason !== 'string' || !reason.trim() || !Number.isFinite(Number(delayMinutes)) || Number(delayMinutes) < 0 || Number(delayMinutes) > 1440) return res.status(400).json({ error: 'Provide a reason and delay of 0-1440 minutes' });
  shipments[sIdx].isDelayed = true;
  shipments[sIdx].delayReason = reason || 'Traffic congestion / weather';
  if (delayMinutes && shipments[sIdx].estimatedDelivery) {
    const prev = new Date(shipments[sIdx].estimatedDelivery).getTime();
    shipments[sIdx].estimatedDelivery = new Date(prev + delayMinutes * 60000).toISOString();
  }
  shipments[sIdx].updatedAt = new Date().toISOString();
  db.saveCollection('shipments', shipments);

  notify(shipments[sIdx], 'DELAY_ALERT', reason);
  // Add notification
  const notifications = db.getCollection('notifications');
  notifications.unshift({
    id: `NOTIF-${Date.now()}`,
    userId: shipments[sIdx].customerId,
    type: 'DELAY_ALERT',
    title: `Delay Reported for ${shipments[sIdx].trackingNumber}`,
    message: `Delay Reason: ${reason || 'Heavy transit congestion'}. New ETA calculated.`,
    isRead: false,
    createdAt: new Date().toISOString()
  });
  db.saveCollection('notifications', notifications);

  res.json({ success: true, shipment: shipments[sIdx] });
});

// ==========================================
// 4. WAREHOUSES & BARCODE SCANNER
// ==========================================
app.get('/api/warehouses', authenticate, (req, res) => {
  const warehouses = db.getCollection('warehouses');
  res.json(warehouses);
});

app.post('/api/warehouse/scan', authenticate, requireRole('ADMIN', 'DISPATCHER', 'WAREHOUSE_OPERATOR'), (req, res) => {
  const { barcode, bayCode, scanType } = req.body;
  const shipments = db.getCollection('shipments');
  const sIdx = shipments.findIndex(s => s.trackingNumber === barcode || s.id === barcode);
  if (sIdx === -1) {
    return res.status(404).json({ error: 'Shipment with barcode not found' });
  }

  if (!['INTAKE','LOAD_VEHICLE'].includes(scanType || 'INTAKE') || !/^(Bay )?[A-Z]-\d{2}$/.test(bayCode || 'A-01')) return res.status(400).json({ error: 'Invalid scan type or bay code' });
  if (['DELIVERED','CANCELLED','IN_TRANSIT','OUT_FOR_DELIVERY'].includes(shipments[sIdx].status)) return res.status(409).json({ error: 'Shipment cannot be scanned in its current state' });
  if (scanType === 'LOAD_VEHICLE' && !shipments[sIdx].assignedVehicleId) return res.status(409).json({ error: 'Assign a vehicle before loading' });
  shipments[sIdx].stagingBay = bayCode || 'A-01';
  shipments[sIdx].lastScannedAt = new Date().toISOString();
  shipments[sIdx].status = scanType === 'LOAD_VEHICLE' ? 'IN_TRANSIT' : 'READY_FOR_DISPATCH';
  db.saveCollection('shipments', shipments);

  const history = db.getCollection('shipmentHistory');
  history.push({
    id: `HIST-${Date.now()}`,
    shipmentId: shipments[sIdx].id,
    status: shipments[sIdx].status,
    location: `Warehouse Bay ${bayCode || 'A-01'}`,
    notes: `Warehouse Barcode Scanned (${scanType || 'INTAKE'}): Allocated to Staging Bay ${bayCode || 'A-01'}`,
    recordedAt: new Date().toISOString()
  });
  db.saveCollection('shipmentHistory', history);

  res.json({ success: true, shipment: shipments[sIdx] });
});

// ==========================================
// 5. MAINTENANCE MODULE
// ==========================================
app.get('/api/maintenance', authenticate, (req, res) => {
  const records = db.getCollection('maintenanceRecords');
  res.json(records);
});

app.post('/api/maintenance', authenticate, requireRole('ADMIN', 'DISPATCHER'), (req, res) => {
  const records = db.getCollection('maintenanceRecords');
  const vehicle = db.getCollection('vehicles').find(v => v.id === req.body.vehicleId || v.vehicleNumber === req.body.vehicleId);
  if (!vehicle || !req.body.description?.trim() || !Number.isFinite(Number(req.body.cost)) || Number(req.body.cost) < 0) return res.status(400).json({ error: 'Valid vehicle, description and nonnegative cost required' });
  const newRecord = {
    id: `MAINT-${Date.now()}`,
    vehicleId: vehicle.id,
    maintenanceType: req.body.maintenanceType || 'ROUTINE_INSPECTION',
    description: req.body.description,
    cost: Number(req.body.cost) || 0,
    scheduledDate: req.body.scheduledDate || new Date().toISOString(),
    status: 'SCHEDULED',
    performedBy: req.body.performedBy || 'RouteSphere Fleet Service Depot'
  };
  records.unshift(newRecord);
  db.saveCollection('maintenanceRecords', records);
  res.status(201).json(newRecord);
});

// ==========================================
// 6. PROOF OF DELIVERY (POD)
// ==========================================
app.post('/api/pod/submit', authenticate, submitPod);

// ==========================================
// 7. NOTIFICATIONS & ALERTS
// ==========================================
app.get('/api/notifications', authenticate, (req, res) => {
  const notifications = db.getCollection('notifications');
  res.json(notifications.filter(n => n.userId === req.user.id || (['ADMIN','DISPATCHER'].includes(req.user.role) && !n.userId))); 
});

app.patch('/api/notifications/:id/read', authenticate, (req, res) => {
  const notifications = db.getCollection('notifications');
  const notif = notifications.find(n => n.id === req.params.id);
  if (!notif) return res.status(404).json({ error: 'Notification not found' });
  if (notif.userId !== req.user.id && !(req.user.role === 'ADMIN' && !notif.userId)) return res.status(403).json({ error: 'Forbidden' });
  notif.isRead = true;
  db.saveCollection('notifications', notifications);
  res.json({ success: true });
});

// ==========================================
// 8. GPS INGESTION & TRACKING
// ==========================================
app.post('/api/gps/ingest', authenticate, gpsIngest);
app.get('/api/gps/events', authenticate, (req,res) => {
 const vehicles = require('./domain').accessibleVehicles(req.user);
 res.json(db.getCollection('gpsEvents').filter(e => vehicles.includes(e.vehicle_id) && (req.user.role!=='DRIVER' || e.recordedByUserId===req.user.id || require('./domain').canAccessShipment(req.user,db.getCollection('shipments').find(s=>s.id===e.shipment_id)))).slice(-100));
});
app.post('/api/routes/optimize', authenticate, requireRole('ADMIN','DISPATCHER'), optimizer);

// ==========================================
// 10. REAL PDF & CSV REPORT DOWNLOADS (7 PDFS)
// ==========================================

// 1. Shipment Summary PDF
app.get('/api/reports/shipment-summary/:id/pdf', authenticate, (req, res) => {
  const shipments = db.getCollection('shipments');
  const shipment = shipments.find(s => s.id === req.params.id || s.trackingNumber === req.params.id);
  if (!shipment) return res.status(404).json({ error: 'Shipment not found' });

  const history = db.getCollection('shipmentHistory').filter(h => h.shipmentId === shipment.id);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="RouteSphere_Shipment_${shipment.trackingNumber}.pdf"`);

  PdfReportGenerator.generateShipmentSummary({ ...shipment, history }, res);
});

// 2. Shipping Label PDF
app.get('/api/reports/shipping-label/:id/pdf', authenticate, (req, res) => {
  const shipments = db.getCollection('shipments');
  const shipment = shipments.find(s => s.id === req.params.id || s.trackingNumber === req.params.id);
  if (!shipment) return res.status(404).json({ error: 'Shipment not found' });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="RouteSphere_Label_${shipment.trackingNumber}.pdf"`);

  return PdfReportGenerator.generateShippingLabel(shipment, res);
});

// 3. Dispatch Manifest PDF
app.get('/api/reports/dispatch-manifest/pdf', authenticate, (req, res) => {
  const shipments = db.getCollection('shipments');
  const vehicles = db.getCollection('vehicles');
  const drivers = db.getCollection('drivers');

  const manifestData = {
    manifestId: `MNF-BAY-${Date.now().toString().slice(-6)}`,
    date: new Date().toISOString().split('T')[0],
    driverName: drivers.find(d => d.id === shipments.find(s => s.assignedVehicleId === req.query.vehicleId)?.assignedDriverId)?.name || 'All assigned drivers',
    vehicleNumber: vehicles.find(v => v.id === req.query.vehicleId)?.vehicleNumber || 'All assigned vehicles',
    depotName: 'San Francisco Central Hub (WH-SFO)',
    shipments: shipments.filter(s => s.assignedVehicleId && !['DELIVERED','CANCELLED'].includes(s.status) && (!req.query.vehicleId || s.assignedVehicleId === req.query.vehicleId))
  };

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="RouteSphere_Dispatch_Manifest_${manifestData.manifestId}.pdf"`);

  PdfReportGenerator.generateDispatchManifest(manifestData, res);
});

app.get('/api/reports/dispatch-manifest/:id/pdf', authenticate, (req, res) => {
  const shipments = db.getCollection('shipments');
  const vehicles = db.getCollection('vehicles');
  const drivers = db.getCollection('drivers');
  const vehicle=vehicles.find(v=>v.id===req.params.id||v.vehicleNumber===req.params.id);
  if(!vehicle)return res.status(404).json({error:'Manifest vehicle not found'});
  const manifestVehicleId=vehicle.id;
  const manifestData = {
    manifestId: req.params.id,
    date: new Date().toISOString().split('T')[0],
    driverName: drivers.find(d => d.id === shipments.find(s => s.assignedVehicleId === manifestVehicleId)?.assignedDriverId)?.name || 'All assigned drivers',
    vehicleNumber: vehicles.find(v => v.id === manifestVehicleId)?.vehicleNumber || 'All assigned vehicles',
    depotName: 'San Francisco Central Hub (WH-SFO)',
    shipments: shipments.filter(s => s.assignedVehicleId && !['DELIVERED','CANCELLED'].includes(s.status) && (!manifestVehicleId || s.assignedVehicleId === manifestVehicleId))
  };

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="RouteSphere_Dispatch_Manifest_${manifestData.manifestId}.pdf"`);

  PdfReportGenerator.generateDispatchManifest(manifestData, res);
});

// 4. Route Optimization Report PDF
app.get('/api/reports/route-optimization/pdf', authenticate, (req, res) => {
  const routeData = db.getCollection('routePlans').at(-1);
  if (!routeData) return res.status(404).json({ error: 'Run route optimization first' });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="RouteSphere_Route_Optimization_Report.pdf"');

  PdfReportGenerator.generateRouteOptimizationReport(routeData, res);
});

// 5. Proof of Delivery PDF
app.get('/api/reports/pod/:shipmentId/pdf', authenticate, (req, res) => {
  const shipments = db.getCollection('shipments');
  const pods = db.getCollection('proofOfDeliveries');
  const shipment = shipments.find(s => s.id === req.params.shipmentId || s.trackingNumber === req.params.shipmentId);
  if (!shipment) return res.status(404).json({ error: 'Shipment not found' });
  const pod = pods.find(p => p.shipmentId === shipment.id);
  if (!pod) return res.status(404).json({ error: 'No delivery proof has been submitted' });

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="RouteSphere_POD_${shipment.trackingNumber}.pdf"`);

  PdfReportGenerator.generateProofOfDeliveryCertificate(pod, shipment, res);
});

// 6. Maintenance Report PDF
app.get('/api/reports/maintenance/pdf', authenticate, (req, res) => {
  const records = db.getCollection('maintenanceRecords');
  const vehicles = db.getCollection('vehicles');

  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="RouteSphere_Fleet_Maintenance_Report.pdf"');

  PdfReportGenerator.generateMaintenanceReport(records, vehicles, res);
});

// 7. Analytics KPI Report PDF
app.get('/api/reports/analytics/pdf', authenticate, (req, res) => {
  const metrics = kpis();
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', 'attachment; filename="RouteSphere_Analytics_KPI_Audit.pdf"');

  PdfReportGenerator.generateAnalyticsReport(metrics, res);
});

// CSV Export for filtered shipments
app.get('/api/reports/shipments/csv', authenticate, (req,res) => {
 let shipments = visibleShipments(req.user, db.getCollection('shipments'));
 if (req.query.status && req.query.status !== 'ALL') shipments = shipments.filter(s => s.status === req.query.status);
 if (req.query.search) shipments = shipments.filter(s => JSON.stringify(s).toLowerCase().includes(String(req.query.search).toLowerCase()));
 const cell = value => { let text = String(value ?? ''); if (/^[=+@\-\t\r]/.test(text)) text = "'" + text; return '"' + text.replaceAll('"','""') + '"'; };
 res.type('text/csv').attachment('RouteSphere_Shipments.csv').send(['Tracking Number,Sender Name,Sender Address,Recipient Name,Recipient Address,Status,Weight (kg),Priority,Created At', ...shipments.map(s => [s.trackingNumber,s.senderName,s.senderAddress,s.recipientName,s.recipientAddress,s.status,s.weightKg,s.priority,s.createdAt].map(cell).join(','))].join('\r\n'));
});

// ==========================================
// 11. ANALYTICS & KPIS JSON
// ==========================================
app.get('/api/analytics/kpis', authenticate, async (req, res) => {
  res.json(await require('./cache').getOrSet('routesphere:kpis',kpis));
});

app.use((req, res) => res.status(404).json({ error: 'Endpoint not found', requestId: req.id }));
app.use((error, req, res, next) => {
 void next;
 console.error(JSON.stringify({ event: 'request_error', requestId: req.id, type: error.name }));
 if (!res.headersSent) res.status(error.status || 500).json({ error: error.status === 400 ? 'Invalid JSON request' : 'Request failed', requestId: req.id });
});

if (require.main === module) {
  const server=app.listen(PORT, () => {
    console.log(`🚀 RouteSphere Core Express API running on port ${PORT}`);
  });
  let stopping=false;
  const shutdown=()=>{if(stopping)return;stopping=true;server.close(async()=>{await require('./cache').close();if(db.pool)await db.pool.end();});};
  process.on('SIGTERM',shutdown);process.on('SIGINT',shutdown);
}

module.exports = app;
