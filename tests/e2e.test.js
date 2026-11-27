const test = require('node:test');
const assert = require('node:assert');

const API_BASE = 'http://localhost:5010/api';
const OPTIMIZER_BASE = 'http://localhost:8010';

let adminToken = '';
let dispatcherToken = '';
let driverToken = '';
let warehouseToken = '';
let customerToken = '';

test.describe('RouteSphere Full-Stack E2E Multi-Role & Lifecycle Suite', () => {

  // 1. RBAC Authentication for all 5 roles
  test('1. Authenticate all 5 User Roles and verify RBAC claims', async () => {
    const roles = [
      { email: 'admin@routesphere.io', role: 'ADMIN', assign: (t) => adminToken = t },
      { email: 'dispatcher@routesphere.io', role: 'DISPATCHER', assign: (t) => dispatcherToken = t },
      { email: 'driver@routesphere.io', role: 'DRIVER', assign: (t) => driverToken = t },
      { email: 'warehouse@routesphere.io', role: 'WAREHOUSE_OPERATOR', assign: (t) => warehouseToken = t },
      { email: 'customer@routesphere.io', role: 'CUSTOMER', assign: (t) => customerToken = t },
    ];

    for (const r of roles) {
      const res = await fetch(`${API_BASE}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: r.email, password: 'RouteSphere@2026' })
      });
      assert.strictEqual(res.status, 200, `Login should succeed for ${r.email}`);
      const data = await res.json();
      assert.ok(data.token, 'Should return JWT token');
      assert.strictEqual(data.user.role, r.role, 'User role should match payload');
      r.assign(data.token);
    }
  });

  // 2. Python VRP Route Optimization Integration
  test('2. Python VRP Optimization Service computes optimal stop sequence and savings', async () => {
    const payload = {
      depot_latitude: 37.7749,
      depot_longitude: -122.4194,
      stops: [
        { id: 'STOP-1', address: 'Market St, SF', latitude: 37.7833, longitude: -122.4167, demand_weight_kg: 50.0 },
        { id: 'STOP-2', address: 'Oakland Way, Oakland', latitude: 37.8044, longitude: -122.2711, demand_weight_kg: 80.0 },
        { id: 'STOP-3', address: 'Mission St, Daly City', latitude: 37.6879, longitude: -122.4702, demand_weight_kg: 40.0 }
      ],
      vehicle: { id: 'VEH-RS-01', max_weight_kg: 2500.0 }
    };

    const res = await fetch(`${OPTIMIZER_BASE}/optimize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    assert.strictEqual(data.success, true);
    assert.ok(data.total_distance_km > 0);
    assert.ok(data.original_distance_km >= data.total_distance_km);
    assert.strictEqual(data.optimized_stops.length, 3);
  });

  // 3. Out-of-Order and Delayed GPS Ingestion (Capstone Challenge)
  test('3. GPS Ingestion preserves event history and avoids overwriting newer positions with older events', async () => {
    const vehicleId = 'RS-TRK-01';
    const now = Date.now();

    // Event 1: T0 (Current position)
    const t0 = new Date(now - 10000).toISOString();
    const res1 = await fetch(`${API_BASE}/gps/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${driverToken}` },
      body: JSON.stringify({
        vehicleId,
        latitude: 37.7750,
        longitude: -122.4190,
        speedKmh: 45.0,
        heading: 90.0,
        timestamp: t0
      })
    });
    assert.strictEqual(res1.status, 200);

    // Event 2: T1 (Newer position)
    const t1 = new Date(now).toISOString();
    const res2 = await fetch(`${API_BASE}/gps/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${driverToken}` },
      body: JSON.stringify({
        vehicleId,
        latitude: 37.7800,
        longitude: -122.4100,
        speedKmh: 50.0,
        heading: 85.0,
        timestamp: t1
      })
    });
    assert.strictEqual(res2.status, 200);

    // Event 3: Delayed/out-of-order event from past (T0 - 20s)
    const tPast = new Date(now - 30000).toISOString();
    const res3 = await fetch(`${API_BASE}/gps/ingest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${driverToken}` },
      body: JSON.stringify({
        vehicleId,
        latitude: 37.7700,
        longitude: -122.4250,
        speedKmh: 40.0,
        heading: 80.0,
        timestamp: tPast
      })
    });
    assert.strictEqual(res3.status, 200);
    const body3 = await res3.json();
    assert.strictEqual(body3.outOfOrder, true, 'Should detect out-of-order event');

    // Verify current vehicle location in DB is still T1, NOT overwritten by tPast!
    const vehRes = await fetch(`${API_BASE}/fleet/vehicles`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const vehicles = await vehRes.json();
    const v = vehicles.find(veh => veh.id === vehicleId || veh.vehicleNumber === vehicleId);
    assert.ok(v, `Vehicle ${vehicleId} should exist in fleet`);
    assert.strictEqual(v.currentLat, 37.7800, 'Latest latitude must stay 37.7800');
    assert.strictEqual(v.currentLng, -122.4100, 'Latest longitude must stay -122.4100');
  });

  // 4. Shipment Creation, Warehouse Scan, Dispatch & Proof of Delivery Flow
  test('4. End-to-end Shipment Lifecycle with POD and PDF Generation', async () => {
    // A. Dispatcher creates shipment
    const createRes = await fetch(`${API_BASE}/shipments`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dispatcherToken}` },
      body: JSON.stringify({
        originAddress: 'Warehouse Alpha, San Francisco, CA',
        destinationAddress: 'Tech Core Hub, Palo Alto, CA',
        recipientName: 'Dr. Jane Cooper',
        recipientPhone: '+1 (555) 392-1092',
        weightKg: 85.5,
        priority: 'HIGH',
        declaredValue: 2400.0,
        destLat: 37.4419,
        destLng: -122.1430
      })
    });
    assert.strictEqual(createRes.status, 201);
    const newShipment = await createRes.json();
    const shipmentId = newShipment.id;

    // B. Warehouse scans barcode into staging bay
    const scanRes = await fetch(`${API_BASE}/warehouse/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${warehouseToken}` },
      body: JSON.stringify({
        barcode: newShipment.trackingNumber,
        bayCode: 'B-12',
        scanType: 'INBOUND_INTAKE'
      })
    });
    assert.strictEqual(scanRes.status, 200);

    // C. Dispatcher assigns vehicle & driver
    const assignRes = await fetch(`${API_BASE}/dispatch/assign`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dispatcherToken}` },
      body: JSON.stringify({
        shipmentId,
        vehicleId: 'RS-TRK-02',
        driverId: 'USR-DRIVER-01'
      })
    });
    assert.strictEqual(assignRes.status, 200);

    // D. Driver updates status to OUT_FOR_DELIVERY
    const outRes = await fetch(`${API_BASE}/shipments/${shipmentId}/status`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${driverToken}` },
      body: JSON.stringify({
        status: 'OUT_FOR_DELIVERY',
        location: 'Palo Alto Commercial Corridor',
        notes: 'Arrived at delivery perimeter'
      })
    });
    assert.strictEqual(outRes.status, 200);

    // E. Driver submits POD with base64 signature and delivery photo
    const podRes = await fetch(`${API_BASE}/pod/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${driverToken}` },
      body: JSON.stringify({
        shipmentId,
        recipientName: 'Dr. Jane Cooper',
        signatureBase64: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        photoUrl: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=400',
        deliveryNotes: 'Delivered directly to recipient security desk',
        latitude: 37.4420,
        longitude: -122.1432
      })
    });
    assert.ok(podRes.status === 200 || podRes.status === 201, 'POD submission should succeed');

    // F. Verify final status is DELIVERED
    const finalShipRes = await fetch(`${API_BASE}/shipments/${shipmentId}`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    const finalShip = await finalShipRes.json();
    assert.strictEqual(finalShip.status, 'DELIVERED');

    // G. Verify POD Certificate PDF generation
    const podPdfRes = await fetch(`${API_BASE}/reports/pod/${shipmentId}/pdf`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.strictEqual(podPdfRes.status, 200);
    const pdfBuf = Buffer.from(await podPdfRes.arrayBuffer());
    assert.ok(pdfBuf.slice(0, 5).toString('ascii').startsWith('%PDF-'), 'Must be valid PDF');
  });

  // 5. Verification of all 7 binary PDF downloads
  test('5. Verify all 7 PDF endpoints return valid application/pdf binary streams', async () => {
    const endpoints = [
      `/reports/shipment-summary/RS-2026-TRK-01/pdf`,
      `/reports/shipping-label/RS-2026-TRK-01/pdf`,
      `/reports/dispatch-manifest/pdf`,
      `/reports/route-optimization/pdf`,
      `/reports/pod/RS-2026-TRK-02/pdf`,
      `/reports/maintenance/pdf`,
      `/reports/analytics/pdf`
    ];

    for (const ep of endpoints) {
      const res = await fetch(`${API_BASE}${ep}`, {
        headers: { Authorization: `Bearer ${adminToken}` }
      });
      assert.strictEqual(res.status, 200, `Endpoint ${ep} should return 200`);
      assert.strictEqual(res.headers.get('content-type'), 'application/pdf');
      const buf = Buffer.from(await res.arrayBuffer());
      assert.ok(buf.length > 200, 'PDF buffer should be non-empty');
      assert.strictEqual(buf.slice(0, 4).toString('ascii'), '%PDF', 'Must start with %PDF magic header');
    }
  });

  // 6. CSV Export Verification
  test('6. Filtered CSV Export returns text/csv with valid headers and records', async () => {
    const res = await fetch(`${API_BASE}/reports/shipments/csv`, {
      headers: { Authorization: `Bearer ${adminToken}` }
    });
    assert.strictEqual(res.status, 200);
    assert.ok(res.headers.get('content-type').includes('text/csv'));
    const text = await res.text();
    const lines = text.trim().split('\n');
    assert.ok(lines.length >= 50, 'CSV should contain 50+ shipment records');
    assert.ok(lines[0].includes('Tracking Number'), 'Header row must include Tracking Number');
  });

  // 7. Customer Resource-Level Authorization Protection
  test('7. Customer Authorization: Customers cannot view other customers shipments', async () => {
    const res = await fetch(`${API_BASE}/shipments`, {
      headers: { Authorization: `Bearer ${customerToken}` }
    });
    assert.strictEqual(res.status, 200);
    const data = await res.json();
    const shipments = data.shipments || data;
    for (const s of shipments) {
      assert.ok(s.customerId === 'USR-CUSTOMER-01', 'Customer can only view their own consignments');
    }
  });

});
