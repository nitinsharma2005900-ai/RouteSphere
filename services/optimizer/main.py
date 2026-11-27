import uvicorn
from fastapi import FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from services.optimizer.models import (
    GpsIngestPayload, GpsIngestResponse,
    EtaCalculationRequest, EtaCalculationResponse
)
from services.optimizer.route_engine import (
    RouteOptimizer, RouteOptimizationRequest, RouteOptimizationResponse
)
from services.optimizer.tracking_engine import TrackingEventEngine

app = FastAPI(
    title="RouteSphere Python Optimization & Tracking Microservice",
    version="1.0.0",
    description="Dedicated domain microservice providing VRP Route Optimization (OR-Tools/2-Opt), GPS Stream Ingestion, and Real-Time ETA Projections."
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

engine = TrackingEventEngine()

@app.get("/health")
def health_check():
    return {
        "status": "HEALTHY",
        "service": "routesphere-python-optimizer",
        "version": "1.0.0",
        "cached_events_count": len(engine.event_history),
        "tracked_vehicles_count": len(engine.latest_vehicle_states)
    }

@app.post("/api/v1/optimize-route", response_model=RouteOptimizationResponse)
@app.post("/optimize", response_model=RouteOptimizationResponse)
def optimize_route(request: RouteOptimizationRequest):
    """
    Solves Vehicle Routing Problem (VRP) with capacity and delivery constraints.
    Returns optimized stop sequence, total distance, driving times, and comparison against FIFO order.
    """
    try:
        optimizer = RouteOptimizer(request)
        result = optimizer.optimize()
        return result
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Route optimization calculation failed: {str(e)}"
        )

@app.post("/api/v1/gps/ingest", response_model=GpsIngestResponse)
def ingest_gps_event(payload: GpsIngestPayload):
    """
    Idempotent GPS event stream ingestion:
    - Deduplicates repeated event IDs
    - Validates coordinate bounds
    - Handles delayed and out-of-order events
    - Updates latest vehicle state safely
    """
    result = engine.ingest_event(payload)
    return result

@app.post("/api/v1/eta/calculate", response_model=EtaCalculationResponse)
def calculate_eta(request: EtaCalculationRequest):
    """
    Calculates road distance, traffic buffer, and estimated arrival time.
    """
    return engine.calculate_eta(request)

@app.get("/api/v1/gps/vehicle/{vehicle_id}/latest")
def get_latest_vehicle_position(vehicle_id: str):
    if vehicle_id not in engine.latest_vehicle_states:
        raise HTTPException(status_code=404, detail=f"Vehicle {vehicle_id} has no GPS records")
    return engine.latest_vehicle_states[vehicle_id]

@app.get("/api/v1/gps/events")
def get_all_events(limit: int = 100):
    return engine.event_history[-limit:]

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8010, reload=True)
