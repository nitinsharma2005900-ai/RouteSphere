import uvicorn
import os
import hmac
import httpx
from fastapi import FastAPI, HTTPException, status, Request
from fastapi.middleware.cors import CORSMiddleware
from .models import (
    GpsIngestPayload, GpsIngestResponse,
    EtaCalculationRequest, EtaCalculationResponse
)
from .route_engine import (
    RouteOptimizer, RouteOptimizationRequest, RouteOptimizationResponse
)
from .tracking_engine import TrackingEventEngine

app = FastAPI(
    title="RouteSphere Python Optimization & Tracking Microservice",
    version="1.0.0",
    description="Nearest-neighbor and 2-Opt route sequencing, durable core-backed GPS access, and estimated ETA calculations."
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

engine = TrackingEventEngine()

@app.middleware('http')
async def service_auth(request: Request, call_next):
    from starlette.responses import JSONResponse
    if request.url.path == '/health':
        return await call_next(request)
    secret = os.environ.get('SERVICE_TOKEN', '')
    if not secret or not hmac.compare_digest(request.headers.get('x-service-token', ''), secret):
        return JSONResponse({'detail': 'Service authentication required'}, status_code=401)
    return await call_next(request)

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
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Route optimization calculation failed"
        ) from e

@app.post("/api/v1/gps/ingest", response_model=GpsIngestResponse)
async def ingest_gps_event(payload: GpsIngestPayload):
    """
    Idempotent GPS event stream ingestion:
    - Deduplicates repeated event IDs
    - Validates coordinate bounds
    - Handles delayed and out-of-order events
    - Updates latest vehicle state safely
    """
    data = await core_request('POST', '/api/gps/ingest', payload.model_dump(mode='json'))
    return GpsIngestResponse(status=data['status'], event_id=payload.event_id, is_duplicate=data['status']=='ACK_DEDUPLICATED', is_out_of_order=data.get('outOfOrder', False), latest_position_applied=data.get('latest_position_applied', False), message='Authoritative event persisted by core API')

@app.post("/api/v1/eta/calculate", response_model=EtaCalculationResponse)
def calculate_eta(request: EtaCalculationRequest):
    """
    Calculates road distance, traffic buffer, and estimated arrival time.
    """
    return engine.calculate_eta(request)

@app.get("/api/v1/gps/vehicle/{vehicle_id}/latest")
async def get_latest_vehicle_position(vehicle_id: str):
    vehicles = await core_request('GET', '/api/fleet/vehicles')
    vehicle = next((v for v in vehicles if v['id'] == vehicle_id), None)
    if not vehicle:
        raise HTTPException(status_code=404, detail='Vehicle not found')
    return vehicle

@app.get("/api/v1/gps/events")
async def get_all_events(limit: int = 100):
    events = await core_request('GET', '/api/gps/events')
    return events[-max(1, min(limit, 100)):]

@app.get('/api/v1/fleet/report')
async def fleet_report():
    vehicles = await core_request('GET', '/api/fleet/vehicles')
    return {'total': len(vehicles), 'with_recent_gps': sum(bool(v.get('lastGpsAt')) for v in vehicles), 'vehicles': vehicles}

async def core_request(method, path, payload=None):
    base = os.environ.get('CORE_API_URL')
    if not base:
        raise HTTPException(status_code=503, detail='Core persistence service is not configured')
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.request(method, base+path, json=payload, headers={'X-Service-Token': os.environ.get('SERVICE_TOKEN', '')})
        if response.status_code >= 400:
            raise HTTPException(status_code=response.status_code, detail='Core service rejected request')
        return response.json()
    except httpx.HTTPError as e:
        raise HTTPException(status_code=503, detail='Core persistence service unavailable') from e

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8010, reload=True)
