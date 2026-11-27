from datetime import datetime
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, field_validator

class GpsIngestPayload(BaseModel):
    event_id: str = Field(..., description="Unique idempotency ID from tracker")
    vehicle_id: str = Field(min_length=1)
    shipment_id: Optional[str] = None
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    speed_kmh: float = Field(default=0.0, ge=0.0, le=250.0)
    heading: float = Field(default=0.0, ge=0.0, le=360.0)
    altitude_m: float = Field(default=0.0)
    timestamp: datetime = Field(..., description="Hardware recording timestamp (ISO8601)")
    metadata: Optional[Dict[str, Any]] = None

    @field_validator('timestamp')
    @classmethod
    def timezone_required(cls, value):
        if value.tzinfo is None:
            raise ValueError('GPS timestamp requires a timezone')
        return value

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
    current_lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    current_lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    destination_lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    destination_lng: float = Field(ge=-180, le=180, allow_inf_nan=False)
    average_speed_kmh: float = Field(default=40, gt=0, le=130, allow_inf_nan=False)
    traffic_factor: float = Field(default=1.15, ge=1, le=5, allow_inf_nan=False)

class EtaCalculationResponse(BaseModel):
    distance_km: float
    estimated_driving_time_min: float
    traffic_delay_min: float
    total_eta_min: float
    estimated_arrival_iso: str
