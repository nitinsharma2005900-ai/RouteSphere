require('dotenv').config({path:['.env.development.local','.env.local','.env'],quiet:true});
const bcrypt = require('bcryptjs');
const db = require('./db');

async function seedDatabase() {
  if (db.getCollection('users').length) throw new Error('Database is not empty; seed refuses to overwrite existing data');
  if (!process.env.SEED_PASSWORD || process.env.SEED_PASSWORD.length < 16) throw new Error('Set SEED_PASSWORD to a private value of at least 16 characters');
  const passwordHash = bcrypt.hashSync(process.env.SEED_PASSWORD, 12);

  // 1. Five Local Demo User Accounts
  const users = [
    {
      id: 'USR-ADMIN-01',
      name: 'Elena Rostova',
      email: 'admin@routesphere.io',
      passwordHash,
      role: 'ADMIN',
      phone: '+1 (555) 019-2831',
      avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
      createdAt: new Date().toISOString()
    },
    {
      id: 'USR-DISPATCH-01',
      name: 'Marcus Vance',
      email: 'dispatcher@routesphere.io',
      passwordHash,
      role: 'DISPATCHER',
      phone: '+1 (555) 018-9942',
      avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150',
      createdAt: new Date().toISOString()
    },
    {
      id: 'USR-DRIVER-01',
      name: 'David Miller',
      email: 'driver@routesphere.io',
      passwordHash,
      role: 'DRIVER',
      phone: '+1 (555) 014-4321',
      avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=150',
      createdAt: new Date().toISOString()
    },
    {
      id: 'USR-WAREHOUSE-01',
      name: 'Sarah Chen',
      email: 'warehouse@routesphere.io',
      passwordHash,
      role: 'WAREHOUSE_OPERATOR',
      phone: '+1 (555) 017-8822',
      avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150',
      createdAt: new Date().toISOString()
    },
    {
      id: 'USR-CUSTOMER-01',
      name: 'Apex Global Logistics LLC',
      email: 'customer@routesphere.io',
      passwordHash,
      role: 'CUSTOMER',
      phone: '+1 (555) 012-7711',
      avatar: 'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=150',
      createdAt: new Date().toISOString()
    }
  ];

  // 2. Warehouses (5 major logistics nodes)
  const warehouses = [
    {
      id: 'WH-SFO-01',
      code: 'WH-SFO',
      name: 'San Francisco Central Hub',
      address: '1000 Logistics Blvd, South San Francisco, CA',
      city: 'South San Francisco',
      state: 'CA',
      latitude: 37.6547,
      longitude: -122.4077,
      capacity: 10000,
      activeShipmentsCount: 24
    },
    {
      id: 'WH-OAK-02',
      code: 'WH-OAK',
      name: 'East Bay Port Distribution Center',
      address: '500 Maritime St, Oakland, CA',
      city: 'Oakland',
      state: 'CA',
      latitude: 37.8044,
      longitude: -122.2980,
      capacity: 15000,
      activeShipmentsCount: 38
    },
    {
      id: 'WH-SJC-03',
      code: 'WH-SJC',
      name: 'Silicon Valley Fulfillment Depot',
      address: '2200 Tech Way, San Jose, CA',
      city: 'San Jose',
      state: 'CA',
      latitude: 37.3382,
      longitude: -121.8863,
      capacity: 12000,
      activeShipmentsCount: 19
    },
    {
      id: 'WH-SAC-04',
      code: 'WH-SAC',
      name: 'Sacramento Inland Gateway',
      address: '880 Northgate Blvd, Sacramento, CA',
      city: 'Sacramento',
      state: 'CA',
      latitude: 38.5816,
      longitude: -121.4944,
      capacity: 8000,
      activeShipmentsCount: 14
    },
    {
      id: 'WH-FRE-05',
      code: 'WH-FRE',
      name: 'Fremont Advanced Sorting Facility',
      address: '44000 Warm Springs Blvd, Fremont, CA',
      city: 'Fremont',
      state: 'CA',
      latitude: 37.5485,
      longitude: -121.9886,
      capacity: 9500,
      activeShipmentsCount: 22
    }
  ];

  // 3. Vehicles (15 fleet assets)
  const vehicleMakes = [
    { model: 'Freightliner eCascadia', make: 'Freightliner', capW: 18000, capV: 65.0 },
    { model: 'Volvo VNR Electric', make: 'Volvo', capW: 15000, capV: 55.0 },
    { model: 'Mercedes-Benz eActros', make: 'Mercedes', capW: 14000, capV: 50.0 },
    { model: 'Ford E-Transit 350', make: 'Ford', capW: 2200, capV: 14.5 },
    { model: 'Rivian Commercial Van 700', make: 'Rivian', capW: 2500, capV: 18.2 }
  ];

  const vehicles = [];
  const statuses = ['AVAILABLE', 'IN_TRANSIT', 'ASSIGNED', 'AVAILABLE', 'MAINTENANCE'];

  for (let i = 1; i <= 15; i++) {
    const template = vehicleMakes[i % vehicleMakes.length];
    const num = i < 10 ? `0${i}` : `${i}`;
    vehicles.push({
      id: `VEH-RS-${num}`,
      vehicleNumber: `RS-TRK-${num}`,
      make: template.make,
      model: template.model,
      year: 2024 + (i % 3),
      vin: `1FTNE3Y89PK${100000 + i}`,
      capacityWeightKg: template.capW,
      capacityVolumeM3: template.capV,
      status: statuses[i % statuses.length],
      currentLat: 37.6547 + (Math.sin(i) * 0.15),
      currentLng: -122.4077 + (Math.cos(i) * 0.15),
      fuelLevel: Math.floor(65 + Math.random() * 35),
      odometerKm: 12400 + i * 1850,
      stationedWarehouseId: warehouses[i % warehouses.length].id,
      updatedAt: new Date().toISOString()
    });
  }

  // 4. Drivers (20 drivers)
  const driverNames = [
    'David Miller', 'James Wilson', 'Michael Chang', 'Robert Santos', 'Maria Rodriguez',
    'Anthony Rossi', 'Kevin Patel', 'Thomas Becker', 'John O\'Connor', 'Daniel Kim',
    'Lucas Meyer', 'Carlos Diaz', 'Emily Thorne', 'Brandon Lee', 'Andre Washington',
    'Samuel Green', 'Jason Brooks', 'Victor Vance', 'Rachel Ward', 'Nathan Scott'
  ];

  const drivers = [];
  for (let i = 0; i < driverNames.length; i++) {
    const num = i + 1 < 10 ? `0${i + 1}` : `${i + 1}`;
    drivers.push({
      id: `DRV-00${num}`,
      userId: i === 0 ? 'USR-DRIVER-01' : `USR-DRV-GEN-${num}`,
      name: driverNames[i],
      licenseNumber: `DL-CA-994${100 + i}`,
      licenseExpiry: '2028-12-31T00:00:00Z',
      status: i < 5 ? 'ASSIGNED' : i < 15 ? 'AVAILABLE' : 'ON_DUTY',
      phone: `+1 (555) 301-44${num}`,
      currentLat: 37.7749 + (Math.sin(i * 1.5) * 0.08),
      currentLng: -122.4194 + (Math.cos(i * 1.5) * 0.08),
      safetyScore: Number((95.0 + (i % 5)).toFixed(1)),
      totalDeliveries: 120 + i * 35,
      activeVehicleId: i < 5 ? vehicles[i].id : null,
      updatedAt: new Date().toISOString()
    });
  }

  // 5. Shipments (50 shipments covering various stages)
  const shipmentStatuses = [
    'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'WAREHOUSE_RECEIVED',
    'LOADING', 'DISPATCHED', 'PENDING', 'DELAYED'
  ];

  const shipments = [];
  const shipmentHistory = [];
  const baseLat = 37.7749;
  const baseLng = -122.4194;

  for (let i = 1; i <= 50; i++) {
    const num = i < 10 ? `0${i}` : `${i}`;
    const trackingNumber = `RS-2026-TRK-${num}`;
    const status = shipmentStatuses[i % shipmentStatuses.length];
    const isDelayed = status === 'DELAYED' || (i % 7 === 0);
    const assignedDriver = (status === 'IN_TRANSIT' || status === 'OUT_FOR_DELIVERY' || status === 'DELIVERED') ? drivers[i % 5] : null;
    const assignedVehicle = assignedDriver ? vehicles[i % 5] : null;

    const sLat = baseLat + (Math.sin(i * 0.3) * 0.12);
    const sLng = baseLng + (Math.cos(i * 0.3) * 0.12);
    const dLat = baseLat + (Math.sin((i + 3) * 0.3) * 0.15);
    const dLng = baseLng + (Math.cos((i + 3) * 0.3) * 0.15);

    const shipment = {
      id: `SHP-${1000 + i}`,
      trackingNumber,
      senderName: `Supplier Hub Alpha-${(i % 5) + 1}`,
      senderAddress: `${100 + i * 12} Industrial Pkwy, South San Francisco, CA`,
      senderLat: sLat,
      senderLng: sLng,
      recipientName: `Client Facility ${i} Corp`,
      recipientAddress: `${500 + i * 8} Market Street, Suite ${i * 10}, San Francisco, CA`,
      recipientLat: dLat,
      recipientLng: dLng,
      recipientPhone: `+1 (555) 789-10${num}`,
      customerId: 'USR-CUSTOMER-01',
      originWarehouseId: warehouses[i % warehouses.length].id,
      destWarehouseId: warehouses[(i + 1) % warehouses.length].id,
      assignedDriverId: assignedDriver ? assignedDriver.id : null,
      assignedVehicleId: assignedVehicle ? assignedVehicle.id : null,
      weightKg: Math.round(15 + (i * 8.5) % 450),
      volumeM3: Number((0.2 + (i * 0.15) % 4.5).toFixed(2)),
      packageCount: (i % 6) + 1,
      description: `High-priority freight bundle #RS-${num}`,
      status,
      priority: i % 3 === 0 ? 'CRITICAL' : i % 2 === 0 ? 'HIGH' : 'STANDARD',
      deliveryWindowStart: new Date(Date.now() - 3600000 * 2).toISOString(),
      deliveryWindowEnd: new Date(Date.now() + 3600000 * 6).toISOString(),
      estimatedDelivery: new Date(Date.now() + 3600000 * 3).toISOString(),
      actualDelivery: status === 'DELIVERED' ? new Date().toISOString() : null,
      isDelayed,
      delayReason: isDelayed ? 'Heavy Bay Bridge Corridor Congestion & Route Re-sequencing' : null,
      createdAt: new Date(Date.now() - 3600000 * (55 - i)).toISOString(),
      updatedAt: new Date().toISOString()
    };
    shipments.push(shipment);

    // Initial audit log & status history
    shipmentHistory.push({
      id: `HIST-${1000 + i}-1`,
      shipmentId: shipment.id,
      status: 'PENDING',
      location: 'Origin Facility',
      notes: 'Shipment manifest registered in RouteSphere system',
      recordedAt: shipment.createdAt
    });

    if (status !== 'PENDING') {
      shipmentHistory.push({
        id: `HIST-${1000 + i}-2`,
        shipmentId: shipment.id,
        status,
        location: `${shipment.senderAddress}`,
        notes: `Status advanced to ${status}`,
        recordedAt: new Date().toISOString()
      });
    }
  }

  // 6. Maintenance records
  const maintenanceRecords = [
    {
      id: 'MAINT-001',
      vehicleId: vehicles[0].id,
      maintenanceType: 'ROUTINE_INSPECTION',
      description: 'Quarterly brake lining inspection and battery coolant test',
      cost: 450.0,
      scheduledDate: new Date(Date.now() - 86400000 * 2).toISOString(),
      completedDate: new Date(Date.now() - 86400000 * 1).toISOString(),
      status: 'COMPLETED',
      performedBy: 'FleetTech Solutions LLC',
      odometerReading: 14250.0
    },
    {
      id: 'MAINT-002',
      vehicleId: vehicles[4].id,
      maintenanceType: 'TIRE_ROTATION',
      description: 'Front suspension calibration and tire replacement',
      cost: 820.0,
      scheduledDate: new Date().toISOString(),
      status: 'IN_PROGRESS',
      performedBy: 'Bay Fleet Maintenance',
      odometerReading: 21800.0
    },
    {
      id: 'MAINT-003',
      vehicleId: vehicles[9].id,
      maintenanceType: 'EMERGENCY_REPAIR',
      description: 'Auxiliary power converter diagnostics',
      cost: 1150.0,
      scheduledDate: new Date(Date.now() + 86400000 * 1).toISOString(),
      status: 'SCHEDULED',
      performedBy: 'Metro EV Specialists',
      odometerReading: 31040.0
    }
  ];

  // 7. Notifications
  const notifications = [
    {
      id: 'NOTIF-001',
      userId: 'USR-ADMIN-01',
      type: 'DELAY_ALERT',
      title: 'Bay Bridge Route Delay Detected',
      message: 'Shipment RS-2026-TRK-07 is running 45 minutes behind scheduled window due to highway congestion.',
      isRead: false,
      createdAt: new Date().toISOString()
    },
    {
      id: 'NOTIF-002',
      userId: 'USR-DISPATCH-01',
      type: 'DISPATCH_ASSIGNMENT',
      title: 'Ready for Dispatch Batch Approval',
      message: '4 shipments at San Francisco Central Hub are staged and awaiting vehicle dispatch confirmation.',
      isRead: false,
      createdAt: new Date(Date.now() - 1800000).toISOString()
    },
    {
      id: 'NOTIF-003',
      userId: 'USR-DRIVER-01',
      type: 'SHIPMENT_UPDATE',
      title: 'New Stop Added to Active Manifest',
      message: 'Route Plan RP-SFO-88 has been re-sequenced. Check driver task portal for updated turn-by-turn navigation.',
      isRead: false,
      createdAt: new Date(Date.now() - 3600000).toISOString()
    }
  ];

  // Write all seeded data to json db store
  const seedBundle = {
    users,
    warehouses,
    vehicles,
    drivers,
    shipments,
    shipmentHistory,
    routePlans: [],
    gpsEvents: [],
    proofOfDeliveries: [],
    maintenanceRecords,
    notifications,
    auditLogs: [], sessions: [], files: [], jobs: [], webhookEvents: []
  };

  db.write(seedBundle);
  console.log('✅ RouteSphere database successfully seeded with:');
  console.log(` - ${users.length} User Accounts (5 demo roles)`);
  console.log(` - ${warehouses.length} Logistics Warehouses`);
  console.log(` - ${vehicles.length} Fleet Vehicles`);
  console.log(` - ${drivers.length} Certified Drivers`);
  console.log(` - ${shipments.length} Persistent Shipments`);
  console.log(` - ${maintenanceRecords.length} Vehicle Maintenance Schedules`);
  console.log(` - ${notifications.length} Initial Alerts`);
}

if (require.main === module) {
  require('dotenv').config();
  db.transaction(seedDatabase).then(() => db.pool?.end()).catch(error => { console.error(error.message); process.exitCode = 1; db.pool?.end(); });
}
module.exports = seedDatabase;
