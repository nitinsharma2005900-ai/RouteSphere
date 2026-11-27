const fs = require('node:fs');
const path = require('node:path');
const { AsyncLocalStorage } = require('node:async_hooks');
const { Pool } = require('pg');
const tables = {
  users: 'users', warehouses: 'warehouses', vehicles: 'vehicles', drivers: 'drivers',
  shipments: 'shipments', shipmentHistory: 'shipment_history', routePlans: 'route_plans',
  gpsEvents: 'gps_events', proofOfDeliveries: 'proof_of_deliveries',
  maintenanceRecords: 'maintenance_records', notifications: 'notifications', auditLogs: 'audit_logs',
  sessions: 'sessions', jobs: 'jobs', files: 'files', webhookEvents: 'webhook_events'
};
const empty = () => Object.fromEntries(Object.keys(tables).map(k => [k, []]));
const context = new AsyncLocalStorage();
const schema=process.env.DATABASE_SCHEMA;
if(schema&&!/^[a-z][a-z0-9_]{0,60}$/.test(schema))throw new Error('Invalid database schema');
const local = process.env.NODE_ENV !== 'production' ? require('./local-store') : null;
const connectionUrl=process.env.DATABASE_URL ? new URL(process.env.DATABASE_URL) : null;
if(connectionUrl?.searchParams.get('sslmode')==='require')connectionUrl.searchParams.set('sslmode','verify-full');
const pool = connectionUrl ? new Pool({ connectionString: connectionUrl.toString(), max: 3, connectionTimeoutMillis: 10000,
  ...(process.env.DATABASE_TLS_SERVERNAME?{ssl:{servername:process.env.DATABASE_TLS_SERVERNAME,rejectUnauthorized:true}}:{})
}) : null;
let migration;
let queue = Promise.resolve();
function read() {
  const active = context.getStore();
  if (active) return active.data;
  if (pool) throw new Error('PostgreSQL access requires db.transaction');
  if(!local)throw new Error('Production database is not configured');
  return {...empty(),...local.read()};
}
function write(data) {
  const active = context.getStore();
  if (active) { active.data = data; return; }
  if (pool) throw new Error('PostgreSQL access requires db.transaction');
  if(!local)throw new Error('Production database is not configured');
  local.write(data);
}
async function migrate() {
  if (!pool) return;
  migration ||= (async()=>{
    const client=await pool.connect();
    try{
      await client.query('BEGIN');
      if(schema)await client.query(`SET LOCAL search_path TO ${schema}`);
      await client.query('SELECT pg_advisory_xact_lock(104211)');
      await client.query(fs.readFileSync(path.join(process.cwd(), 'migrations/001_domain.sql'), 'utf8'));
      await client.query('COMMIT');
    }catch(error){await client.query('ROLLBACK');migration=null;throw error;}
    finally{client.release();}
  })();
  await migration;
}
async function transaction(fn, readOnly = false) {
  const run = async () => {
    await migrate();
    const client = pool && await pool.connect();
    try {
      let data;
      if (client) {
        await client.query('BEGIN');
        if(schema)await client.query(`SET LOCAL search_path TO ${schema}`);
        if (!readOnly) await client.query('SELECT pg_advisory_xact_lock(104210)');
        else await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
        data = empty();
        const rows = await client.query(Object.entries(tables).map(([key,table])=>`SELECT '${key}' AS collection, data, ordinal, id FROM rs_${table}`).join(' UNION ALL ')+' ORDER BY collection, ordinal, id');
        for(const row of rows.rows)data[row.collection].push(row.data);
      } else data = read();
      const before = JSON.stringify(data);
      const result = await context.run({ data }, async () => {
        const result = await fn();
        data = context.getStore().data;
        return result;
      });
      if (!readOnly && JSON.stringify(data) !== before) {
        if (client) {
          const old = JSON.parse(before);
          for (const [key, table] of Object.entries(tables)) {
            if (JSON.stringify(old[key]) === JSON.stringify(data[key])) continue;
            const ids = data[key].map(v => String(v.id || v.event_id));
            await client.query(`DELETE FROM rs_${table} WHERE NOT(id = ANY($1::text[]))`, [ids]);
            await client.query(`INSERT INTO rs_${table}(id,data,ordinal) SELECT COALESCE(value->>'id',value->>'event_id'),value,(n-1)::integer FROM jsonb_array_elements($1::jsonb) WITH ORDINALITY AS entries(value,n) ON CONFLICT(id) DO UPDATE SET data=EXCLUDED.data,ordinal=EXCLUDED.ordinal`,[JSON.stringify(data[key])]);
          }
        } else write(data);
      }
      if (client) await client.query('COMMIT');
      return result;
    } catch (e) {
      if (client) await client.query('ROLLBACK');
      throw e;
    } finally { if (client) client.release(); }
  };
  if (pool) return run();
  const work = queue.then(run);
  queue = work.catch(() => {});
  return work;
}
function middleware(req, res, next) {
  const chunks = [];
  const end = res.end.bind(res);
  const write = res.write.bind(res);
  let finish;
  const complete = new Promise(resolve => { finish = resolve; });
  res.write = (chunk, encoding, callback) => {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk, typeof encoding === 'string' ? encoding : undefined));
    if (typeof encoding === 'function') encoding();
    if (callback) callback();
    return true;
  };
  res.end = (chunk, encoding, callback) => {
    if (chunk) res.write(chunk, encoding);
    finish(callback);
    return res;
  };
  transaction(async () => {
    const original = structuredClone(read());
    next();
    const callback = await complete;
    if (res.statusCode >= 400) context.getStore().data = original;
    return callback;
  }, ['GET', 'HEAD'].includes(req.method) && req.path !== '/api/cron/jobs').then(callback => {
    res.write = write; res.end = end;
    end(Buffer.concat(chunks), callback);
  }).catch(error => {
    res.write = write; res.end = end;
    console.error(JSON.stringify({ event: 'database_error', requestId: req.id, code: error.code || 'DB_ERROR' }));
    res.removeHeader('Content-Disposition'); res.removeHeader('Content-Length');
    res.status(503).json({ error: 'Persistence unavailable. Please retry.', requestId: req.id });
  });
}
module.exports = { read, write, transaction, middleware, migrate, pool, tables,
  getCollection: name => read()[name] || [],
  saveCollection(name, items) { const data = read(); data[name] = items; write(data); }
};
