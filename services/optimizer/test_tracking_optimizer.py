import pytest
from datetime import datetime, timezone, timedelta
from services.optimizer.route_engine import RouteOptimizer, RouteOptimizationRequest, Stop, VehicleConfig
from services.optimizer.tracking_engine import TrackingEventEngine
from services.optimizer.models import GpsIngestPayload, EtaCalculationRequest

def test_route_optimizer_nearest_neighbor_and_2opt():
    depot_lat, depot_lng = 37.7749, -122.4194 # San Francisco Hub
    stops = [
        Stop(id="STOP-1", address="Stop 1", latitude=37.7833, longitude=-122.4167, demand_weight_kg=100),
        Stop(id="STOP-2", address="Stop 2", latitude=37.7650, longitude=-122.4200, demand_weight_kg=150),
        Stop(id="STOP-3", address="Stop 3", latitude=37.7900, longitude=-122.4000, demand_weight_kg=200),
    ]
    req = RouteOptimizationRequest(
        depot_latitude=depot_lat,
        depot_longitude=depot_lng,
        stops=stops,
        vehicle=VehicleConfig(id="VAN-01", max_weight_kg=1000)
    )
    optimizer = RouteOptimizer(req)
    result = optimizer.optimize()

    assert result.success is True
    assert result.total_stops == 3
    assert result.total_distance_km > 0
    assert len(result.optimized_stops) == 3
    assert result.optimized_stops[0].sequence == 1
    assert result.optimized_stops[2].sequence == 3
    assert result.polyline_geojson["type"] == "LineString"

def test_route_optimizer_capacity_exceeded():
    stops = [
        Stop(id="HEAVY-1", address="Heavy Load", latitude=37.78, longitude=-122.41, demand_weight_kg=2500)
    ]
    req = RouteOptimizationRequest(
        depot_latitude=37.77,
        depot_longitude=-122.42,
        stops=stops,
        vehicle=VehicleConfig(id="VAN-SMALL", max_weight_kg=1000)
    )
    optimizer = RouteOptimizer(req)
    result = optimizer.optimize()

    assert result.success is False
    assert "HEAVY-1" in result.unassigned_stops
    assert len(result.warnings) > 0

def test_gps_idempotency_and_deduplication():
    engine = TrackingEventEngine()
    now = datetime.now(timezone.utc)
    event1 = GpsIngestPayload(
        event_id="GPS-EVT-001",
        vehicle_id="TRUCK-101",
        latitude=37.7749,
        longitude=-122.4194,
        speed_kmh=45.0,
        timestamp=now
    )
    # First ingest
    res1 = engine.ingest_event(event1)
    assert res1.status == "ACCEPTED"
    assert res1.is_duplicate is False
    assert res1.latest_position_applied is True

    # Duplicate ingest with same event_id
    res2 = engine.ingest_event(event1)
    assert res2.status == "DEDUPLICATED"
    assert res2.is_duplicate is True
    assert res2.latest_position_applied is False

def test_gps_out_of_order_preservation():
    engine = TrackingEventEngine()
    t_now = datetime.now(timezone.utc)
    t_earlier = t_now - timedelta(minutes=10)

    event_newer = GpsIngestPayload(
        event_id="GPS-EVT-100",
        vehicle_id="TRUCK-202",
        latitude=37.7800,
        longitude=-122.4100,
        speed_kmh=50.0,
        timestamp=t_now
    )
    event_older = GpsIngestPayload(
        event_id="GPS-EVT-099",
        vehicle_id="TRUCK-202",
        latitude=37.7700,
        longitude=-122.4200,
        speed_kmh=30.0,
        timestamp=t_earlier
    )

    # Newer event arrives first
    res_newer = engine.ingest_event(event_newer)
    assert res_newer.status == "ACCEPTED"
    assert engine.latest_vehicle_states["TRUCK-202"].latest_lat == 37.7800

    # Delayed older event arrives later
    res_older = engine.ingest_event(event_older)
    assert res_older.status == "ACCEPTED_OUT_OF_ORDER"
    assert res_older.is_out_of_order is True
    assert res_older.latest_position_applied is False
    # The vehicle state MUST NOT revert to older coordinates!
    assert engine.latest_vehicle_states["TRUCK-202"].latest_lat == 37.7800
    # But event MUST be stored in history!
    assert any(e.event_id == "GPS-EVT-099" for e in engine.event_history)

def test_gps_invalid_coordinates_rejected():
    import pydantic
    # Pydantic schema validation rejects coordinates outside [-90, 90]
    with pytest.raises(pydantic.ValidationError):
        GpsIngestPayload(
            event_id="GPS-EVT-ERR",
            vehicle_id="TRUCK-999",
            latitude=120.0, # Invalid lat > 90
            longitude=-122.4100,
            timestamp=datetime.now(timezone.utc)
        )

def test_eta_calculation():
    engine = TrackingEventEngine()
    req = EtaCalculationRequest(
        current_lat=37.7749,
        current_lng=-122.4194,
        destination_lat=37.8044,
        destination_lng=-122.2712, # Oakland, approx ~15-20km driving
        average_speed_kmh=50.0
    )
    eta_res = engine.calculate_eta(req)
    assert eta_res.distance_km > 0
    assert eta_res.total_eta_min > 0
    assert "T" in eta_res.estimated_arrival_iso
