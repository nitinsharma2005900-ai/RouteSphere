import pytest
from fastapi.testclient import TestClient
from services.optimizer.main import app
from services.optimizer.route_engine import RouteOptimizationRequest, RouteOptimizer
from services.optimizer.models import EtaCalculationRequest, GpsIngestPayload
from pydantic import ValidationError

@pytest.fixture
def client(monkeypatch):
    monkeypatch.setenv('SERVICE_TOKEN','unit-service-token')
    return TestClient(app)

def test_service_auth_and_health(client):
    assert client.get('/health').status_code == 200
    assert client.post('/api/v1/eta/calculate',json={}).status_code == 401

def test_eta_http_success_and_invalid_speed(client):
    payload=dict(current_lat=37.7,current_lng=-122.4,destination_lat=37.8,destination_lng=-122.4)
    response=client.post('/api/v1/eta/calculate',json=payload,headers={'X-Service-Token':'unit-service-token'})
    assert response.status_code == 200
    assert response.json()['total_eta_min'] > 0
    assert client.post('/api/v1/eta/calculate',json={**payload,'average_speed_kmh':0},headers={'X-Service-Token':'unit-service-token'}).status_code == 422

def test_optimizer_http_rejects_coordinates_and_honors_capacity(client):
    payload=dict(depot_latitude=37.7,depot_longitude=-122.4,stops=[dict(id='S1',address='Test street',latitude=37.8,longitude=-122.4,demand_weight_kg=100)],vehicle=dict(id='V1',max_weight_kg=50))
    response=client.post('/optimize',json=payload,headers={'X-Service-Token':'unit-service-token'})
    assert response.status_code == 200
    assert response.json()['unassigned_stops'] == ['S1']
    payload['stops'][0]['latitude']=100
    assert client.post('/optimize',json=payload,headers={'X-Service-Token':'unit-service-token'}).status_code == 422

def test_delivery_windows_wait_and_fail_safely(client):
    payload=dict(depot_latitude=37.7,depot_longitude=-122.4,stops=[dict(id='S1',address='Test street',latitude=37.71,longitude=-122.4,time_window_start_min=100,time_window_end_min=120)])
    result=RouteOptimizer(RouteOptimizationRequest(**payload)).optimize()
    assert result.optimized_stops[0].estimated_arrival_min == 100
    payload['stops'][0]['time_window_start_min']=0
    payload['stops'][0]['time_window_end_min']=0
    response=client.post('/optimize',json=payload,headers={'X-Service-Token':'unit-service-token'})
    assert response.status_code == 422
    assert 'No feasible arrival' in response.json()['detail']

def test_nonfinite_coordinates_and_timezone_are_rejected():
    with pytest.raises(ValidationError):
        EtaCalculationRequest(current_lat=float('nan'),current_lng=0,destination_lat=0,destination_lng=0)
    with pytest.raises(ValidationError):
        GpsIngestPayload(event_id='e1',vehicle_id='v1',latitude=0,longitude=0,timestamp='2026-01-01T10:00:00')

def test_tracking_service_does_not_claim_ephemeral_history_is_persistent(client,monkeypatch):
    monkeypatch.delenv('CORE_API_URL',raising=False)
    response=client.get('/api/v1/gps/events',headers={'X-Service-Token':'unit-service-token'})
    assert response.status_code == 503
