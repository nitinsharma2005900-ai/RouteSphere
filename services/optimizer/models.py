from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field

class GpsIngestPayload(BaseModel):
    event_id: str = Field(..., description="Unique idempotency ID from tracker")
    vehicle_id: Optional[str] = None
    shipment_id: Optional[str] = None
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    speed_kmh: float = Field(default=0.0, ge=0.0, le=250.0)
    heading: float = Field(default=0.0, ge=0.0, le=360.0)
    altitude_m: float = Field(default=0.0)
    timestamp: datetime = Field(..., description="Hardware recording timestamp (ISO8601)")
    metadata: Optional[Dict[str, Any]] = None

class GpsIngestResponse(BaseModel):
    status: str
    event_id: str
    is_duplicate: bool = False
    is_out_of_order: bool = False
    latest_position_applied: bool = True
    projected_eta_min: Optional[float] = None
    shipment_status_updated: Optional[str] = None
    message: str

class VehicleState(BaseModel):
    vehicle_id: str
    latest_lat: float
    latest_lng: float
    speed_kmh: float
    heading: float
    last_event_id: str
    last_timestamp: datetime
    active_shipments: List[str] = []
    status: str = "IN_TRANSIT"

class EtaCalculationRequest(BaseModel):
    current_lat: float
    current_lng: float
    destination_lat: float
    destination_lng: float
    average_speed_kmh: float = 40.0
    traffic_factor: float = 1.15 # 15% traffic delay buffer

class EtaCalculationResponse(BaseModel):
    distance_km: float
    estimated_driving_time_min: float
    traffic_delay_min: float
    total_eta_min: float
    estimated_arrival_iso: str
