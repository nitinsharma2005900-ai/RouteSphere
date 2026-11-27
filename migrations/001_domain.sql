CREATE TABLE IF NOT EXISTS rs_schema_versions (version integer PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
DO $$
DECLARE name text;
BEGIN
  FOREACH name IN ARRAY ARRAY['users','warehouses','vehicles','drivers','shipments','shipment_history','route_plans','gps_events','proof_of_deliveries','maintenance_records','notifications','audit_logs','sessions','jobs','files','webhook_events'] LOOP
    EXECUTE format('CREATE TABLE IF NOT EXISTS rs_%I (id text PRIMARY KEY, data jsonb NOT NULL CHECK(jsonb_typeof(data) = ''object''), ordinal integer NOT NULL DEFAULT 0)', name);
  END LOOP;
END $$;
CREATE UNIQUE INDEX IF NOT EXISTS rs_users_email ON rs_users (lower(data->>'email'));
CREATE UNIQUE INDEX IF NOT EXISTS rs_shipments_tracking ON rs_shipments ((data->>'trackingNumber'));
CREATE UNIQUE INDEX IF NOT EXISTS rs_pod_shipment ON rs_proof_of_deliveries ((data->>'shipmentId'));
CREATE INDEX IF NOT EXISTS rs_gps_vehicle_time ON rs_gps_events ((data->>'vehicle_id'), (data->>'timestamp'));
CREATE INDEX IF NOT EXISTS rs_shipment_customer_status ON rs_shipments ((data->>'customerId'), (data->>'status'));
CREATE INDEX IF NOT EXISTS rs_history_shipment ON rs_shipment_history ((data->>'shipmentId'));
CREATE INDEX IF NOT EXISTS rs_job_status ON rs_jobs ((data->>'status'), (data->>'nextAttemptAt'));
INSERT INTO rs_schema_versions(version) VALUES (1) ON CONFLICT DO NOTHING;
DO $$
BEGIN
  IF NOT EXISTS(SELECT 1 FROM rs_schema_versions WHERE version=2) THEN
    ALTER TABLE rs_shipments ADD COLUMN vehicle_id text GENERATED ALWAYS AS (data->>'assignedVehicleId') STORED REFERENCES rs_vehicles(id) DEFERRABLE INITIALLY DEFERRED;
    ALTER TABLE rs_shipments ADD COLUMN driver_id text GENERATED ALWAYS AS (data->>'assignedDriverId') STORED REFERENCES rs_drivers(id) DEFERRABLE INITIALLY DEFERRED;
    ALTER TABLE rs_shipments ADD COLUMN customer_id text GENERATED ALWAYS AS (data->>'customerId') STORED REFERENCES rs_users(id) DEFERRABLE INITIALLY DEFERRED;
    ALTER TABLE rs_shipments ADD CONSTRAINT rs_cargo_positive CHECK((data->>'weightKg')::numeric > 0 AND (data->>'volumeM3')::numeric > 0);
    ALTER TABLE rs_shipment_history ADD COLUMN shipment_id text GENERATED ALWAYS AS (data->>'shipmentId') STORED REFERENCES rs_shipments(id) DEFERRABLE INITIALLY DEFERRED;
    ALTER TABLE rs_proof_of_deliveries ADD COLUMN shipment_id text GENERATED ALWAYS AS (data->>'shipmentId') STORED REFERENCES rs_shipments(id) DEFERRABLE INITIALLY DEFERRED;
    ALTER TABLE rs_files ADD COLUMN shipment_id text GENERATED ALWAYS AS (data->>'shipmentId') STORED REFERENCES rs_shipments(id) DEFERRABLE INITIALLY DEFERRED;
    ALTER TABLE rs_gps_events ADD COLUMN vehicle_id text GENERATED ALWAYS AS (data->>'vehicle_id') STORED REFERENCES rs_vehicles(id) DEFERRABLE INITIALLY DEFERRED;
    ALTER TABLE rs_gps_events ADD CONSTRAINT rs_gps_bounds CHECK((data->>'latitude')::numeric BETWEEN -90 AND 90 AND (data->>'longitude')::numeric BETWEEN -180 AND 180);
    INSERT INTO rs_schema_versions(version) VALUES(2);
  END IF;
END $$;
