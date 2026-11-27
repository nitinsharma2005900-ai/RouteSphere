const fs = require('fs');
const path = require('path');

// Simple, durable JSON file-backed database layer for reliable local execution and zero-dependency dev runs
const DB_FILE = path.join(__dirname, 'db-store.json');

const INITIAL_DATA = {
  users: [],
  warehouses: [],
  vehicles: [],
  drivers: [],
  shipments: [],
  shipmentHistory: [],
  routePlans: [],
  gpsEvents: [],
  proofOfDeliveries: [],
  maintenanceRecords: [],
  notifications: [],
  auditLogs: []
};

class JsonDatabase {
  constructor() {
    this.init();
  }

  init() {
    if (!fs.existsSync(DB_FILE)) {
      fs.writeFileSync(DB_FILE, JSON.stringify(INITIAL_DATA, null, 2), 'utf-8');
    }
  }

  read() {
    try {
      const data = fs.readFileSync(DB_FILE, 'utf-8');
      return JSON.parse(data);
    } catch (e) {
      return INITIAL_DATA;
    }
  }

  write(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), 'utf-8');
  }

  getCollection(name) {
    const data = this.read();
    return data[name] || [];
  }

  saveCollection(name, items) {
    const data = this.read();
    data[name] = items;
    this.write(data);
  }
}

const db = new JsonDatabase();
module.exports = db;
