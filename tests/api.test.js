const { describe, test, before, after } = require('node:test');
const assert = require('node:assert');
const app = require('../server/index');

let server;
let adminToken = '';
let dispatcherToken = '';
let driverToken = '';

before(async () => {
  await new Promise((resolve) => {
    server = app.listen(5098, resolve);
  });

  // Log in as Admin
  const adminRes = await fetch('http://localhost:5098/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'admin@routesphere.io', password: 'RouteSphere@2026' })
  });
  const adminData = await adminRes.json();
  adminToken = adminData.token;

  // Log in as Dispatcher
  const dispRes = await fetch('http://localhost:5098/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'dispatcher@routesphere.io', password: 'RouteSphere@2026' })
  });
  const dispData = await dispRes.json();
  dispatcherToken = dispData.token;

  // Log in as Driver
  const drvRes = await fetch('http://localhost:5098/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'driver@routesphere.io', password: 'RouteSphere@2026' })
  });
  const drvData = await drvRes.json();
  driverToken = drvData.token;
});

after((done) => {
  if (server) server.close(done);
});

describe('RouteSphere Core Backend API End-to-End Suite', () => {
  test('Demo Accounts Endpoint returns 5 roles', async () => {
    const res = await fetch('http://localhost:5098/api/auth/demo-accounts');
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert(data.length >= 5);
    const roles = data.map(d => d.role);
    assert(roles.includes('ADMIN'));
    assert(roles.includes('DISPATCHER'));
    assert(roles.includes('DRIVER'));
    assert(roles.includes('WAREHOUSE_OPERATOR'));
    assert(roles.includes('CUSTOMER'));
  });

  test('Public Tracking Endpoint returns shipment history', async () => {
    const res = await fetch('http://localhost:5098/api/track/RS-2026-TRK-01');
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.trackingNumber, 'RS-2026-TRK-01');
    assert(data.status);
    assert(data.history && Array.isArray(data.history));
  });

  test('Shipment Creation succeeds with valid dispatcher token', async () => {
    const res = await fetch('http://localhost:5098/api/shipments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dispatcherToken}`
      },
      body: JSON.stringify({
        recipientName: 'Test Healthcare Clinic',
        recipientAddress: '789 Wellness Blvd, San Francisco, CA',
        weightKg: 45,
        priority: 'EXPEDITED'
      })
    });
    assert.strictEqual(res.status, 201);
    const data = await res.json();
    assert(data.trackingNumber.startsWith('RS-2026-TRK-'));
    assert.strictEqual(data.status, 'PENDING');
  });

  test('Dispatch Assignment rejects capacity violation (> vehicle capacity)', async () => {
    // RS-TRK-03 has 2,200kg capacity. Create a 3,500kg shipment.
    const createRes = await fetch('http://localhost:5098/api/shipments', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dispatcherToken}`
      },
      body: JSON.stringify({
        recipientName: 'Heavy Machinery Plant',
        recipientAddress: '999 Industrial Rd, Oakland, CA',
        weightKg: 3500,
        priority: 'STANDARD'
      })
    });
    const heavyShipment = await createRes.json();

    const assignRes = await fetch('http://localhost:5098/api/dispatch/assign', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dispatcherToken}`
      },
      body: JSON.stringify({
        shipmentId: heavyShipment.id,
        vehicleId: 'RS-TRK-03',
        driverId: 'USR-DRIVER-01'
      })
    });

    assert.strictEqual(assignRes.status, 400);
    const err = await assignRes.json();
    assert.strictEqual(err.error, 'Capacity Violation');
  });

  test('Dispatch Assignment succeeds when vehicle has sufficient capacity', async () => {
    const assignRes = await fetch('http://localhost:5098/api/dispatch/assign', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${dispatcherToken}`
      },
      body: JSON.stringify({
        shipmentId: 'SHP-1002',
        vehicleId: 'RS-TRK-01',
        driverId: 'USR-DRIVER-01'
      })
    });
    assert.strictEqual(assignRes.status, 200);
    const result = await assignRes.json();
    assert.strictEqual(result.success, true);
    assert.strictEqual(result.shipment.status, 'DISPATCHED');
  });

  test('Proof of Delivery (POD) submission transitions shipment to DELIVERED', async () => {
    const podRes = await fetch('http://localhost:5098/api/pod/submit', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${driverToken}`
      },
      body: JSON.stringify({
        shipmentId: 'SHP-1002',
        recipientName: 'Carlos Hernandez',
        notes: 'Handed directly to reception desk',
        deliveryLat: 37.7749,
        deliveryLng: -122.4194
      })
    });
    assert.strictEqual(podRes.status, 201);
    const podData = await podRes.json();
    assert.strictEqual(podData.success, true);
    assert.strictEqual(podData.pod.recipientName, 'Carlos Hernandez');
  });

  // Verify all 7 PDF Reports
  test('1. Shipment Summary PDF download returns application/pdf', async () => {
    const res = await fetch(`http://localhost:5098/api/reports/shipment-summary/SHP-1001/pdf?token=${adminToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('content-type'), 'application/pdf');
  });

  test('2. Shipping Label PDF download returns application/pdf', async () => {
    const res = await fetch(`http://localhost:5098/api/reports/shipping-label/SHP-1001/pdf?token=${adminToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('content-type'), 'application/pdf');
  });

  test('3. Dispatch Manifest PDF download returns application/pdf', async () => {
    const res = await fetch(`http://localhost:5098/api/reports/dispatch-manifest/pdf?token=${adminToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('content-type'), 'application/pdf');
  });

  test('4. Route Optimization PDF download returns application/pdf', async () => {
    const res = await fetch(`http://localhost:5098/api/reports/route-optimization/pdf?token=${adminToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('content-type'), 'application/pdf');
  });

  test('5. Proof of Delivery PDF download returns application/pdf', async () => {
    const res = await fetch(`http://localhost:5098/api/reports/pod/SHP-1001/pdf?token=${adminToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('content-type'), 'application/pdf');
  });

  test('6. Maintenance Report PDF download returns application/pdf', async () => {
    const res = await fetch(`http://localhost:5098/api/reports/maintenance/pdf?token=${adminToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('content-type'), 'application/pdf');
  });

  test('7. Analytics Audit PDF download returns application/pdf', async () => {
    const res = await fetch(`http://localhost:5098/api/reports/analytics/pdf?token=${adminToken}`);
    assert.strictEqual(res.status, 200);
    assert.strictEqual(res.headers.get('content-type'), 'application/pdf');
  });

  test('CSV Export returns text/csv', async () => {
    const res = await fetch(`http://localhost:5098/api/reports/shipments/csv?token=${adminToken}`);
    assert.strictEqual(res.status, 200);
    assert(res.headers.get('content-type').includes('text/csv'));
  });

  test('GPS Ingestion rejects invalid coordinates', async () => {
    const res = await fetch('http://localhost:5098/api/gps/ingest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        event_id: 'GPS-TEST-INVALID',
        vehicle_id: 'RS-TRK-01',
        latitude: 145.2, // Invalid: > 90
        longitude: -122.4
      })
    });
    assert.strictEqual(res.status, 422);
  });
});
