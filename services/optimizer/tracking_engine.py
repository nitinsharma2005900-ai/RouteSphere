import logging
from datetime import datetime, timezone, timedelta
from typing import Dict, List, Optional
from .models import GpsIngestPayload, GpsIngestResponse, VehicleState, EtaCalculationRequest, EtaCalculationResponse
from .route_engine import haversine_distance_km

logger = logging.getLogger("routesphere.tracking")

class TrackingEventEngine:
    """
    Robust GPS Ingestion & State Projection Engine:
    - Deduplicates repeated events via event_id
    - Rejects invalid coordinates (lat [-90, 90], lng [-180, 180])
    - Handles out-of-order and delayed events without overwriting newer state
    - Preserves immutable historical event audit trail
    - Computes real-time dynamic ETA projections
    - Detects GPS teleportation / anomaly speed (> 180 km/h)
    """
    def __init__(self):
        # In-memory fast projection state (syncable with DB/Redis)
        self.seen_event_ids: set = set()
        self.event_history: List[GpsIngestPayload] = []
        self.latest_vehicle_states: Dict[str, VehicleState] = {}
        self.shipment_positions: Dict[str, GpsIngestPayload] = {}

    def ingest_event(self, event: GpsIngestPayload) -> GpsIngestResponse:
        # 1. Idempotency Check: deduplicate repeated events
        if event.event_id in self.seen_event_ids:
            logger.warning(f"Duplicate GPS event ignored: {event.event_id}")
            return GpsIngestResponse(
                status="DEDUPLICATED",
                event_id=event.event_id,
                is_duplicate=True,
                is_out_of_order=False,
                latest_position_applied=False,
                message="Duplicate event_id detected. Event preserved in idempotent state."
            )

        # 2. Coordinate Sanity Validation
        if not (-90.0 <= event.latitude <= 90.0 and -180.0 <= event.longitude <= 180.0):
            return GpsIngestResponse(
                status="REJECTED_INVALID_COORDINATES",
                event_id=event.event_id,
                is_duplicate=False,
                is_out_of_order=False,
                latest_position_applied=False,
                message=f"Impossible GPS coordinates: ({event.latitude}, {event.longitude})"
            )

        # 3. Anomaly & Speed Check
        is_teleportation = False
        v_id = event.vehicle_id or "UNKNOWN"
        if v_id in self.latest_vehicle_states:
            prev_state = self.latest_vehicle_states[v_id]
            time_diff_sec = (event.timestamp - prev_state.last_timestamp).total_seconds()
            if time_diff_sec > 0:
                dist_km = haversine_distance_km(prev_state.latest_lat, prev_state.latest_lng,
                                                event.latitude, event.longitude)
                implied_speed = (dist_km / (time_diff_sec / 3600.0))
                if implied_speed > 220.0: # Impossible road speed (>220 km/h)
                    is_teleportation = True
                    logger.warning(f"GPS anomaly teleportation detected for vehicle {v_id}: {implied_speed:.1f} km/h")

        # Record to immutable audit history
        self.seen_event_ids.add(event.event_id)
        self.event_history.append(event)

        # 4. Out-of-order check against latest recorded hardware timestamp
        is_out_of_order = False
        applied_to_latest = True

        if v_id in self.latest_vehicle_states:
            current_latest = self.latest_vehicle_states[v_id]
            if event.timestamp <= current_latest.last_timestamp:
                # Older event arriving late: keep in history, but DO NOT overwrite current vehicle position!
                is_out_of_order = True
                applied_to_latest = False
                logger.info(f"Delayed/out-of-order event {event.event_id} for vehicle {v_id} stored in history without reverting latest position.")

        if is_teleportation:
            applied_to_latest = False

        if applied_to_latest:
            self.latest_vehicle_states[v_id] = VehicleState(
                vehicle_id=v_id,
                latest_lat=event.latitude,
                latest_lng=event.longitude,
                speed_kmh=event.speed_kmh,
                heading=event.heading,
                last_event_id=event.event_id,
                last_timestamp=event.timestamp,
                status="IN_TRANSIT"
            )

        if event.shipment_id and applied_to_latest:
            self.shipment_positions[event.shipment_id] = event

        return GpsIngestResponse(
            status="ACCEPTED" if not is_out_of_order else "ACCEPTED_OUT_OF_ORDER",
            event_id=event.event_id,
            is_duplicate=False,
            is_out_of_order=is_out_of_order,
            latest_position_applied=applied_to_latest,
            message="GPS event verified, validated, and state projected successfully."
        )

    def calculate_eta(self, req: EtaCalculationRequest) -> EtaCalculationResponse:
        dist_km = haversine_distance_km(
            req.current_lat, req.current_lng,
            req.destination_lat, req.destination_lng
        )
        base_time_min = (dist_km / max(req.average_speed_kmh, 10.0)) * 60.0
        traffic_min = base_time_min * (req.traffic_factor - 1.0)
        total_time_min = round(base_time_min + traffic_min, 1)

        eta_dt = datetime.now(timezone.utc) + timedelta(minutes=total_time_min)

        return EtaCalculationResponse(
            distance_km=dist_km,
            estimated_driving_time_min=round(base_time_min, 1),
            traffic_delay_min=round(traffic_min, 1),
            total_eta_min=total_time_min,
            estimated_arrival_iso=eta_dt.isoformat()
        )
