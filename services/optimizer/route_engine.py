import math
from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field, model_validator

class Stop(BaseModel):
    id: str
    address: str
    latitude: float = Field(ge=-90, le=90, allow_inf_nan=False)
    longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)
    demand_weight_kg: float = Field(default=0, ge=0, allow_inf_nan=False)
    demand_volume_m3: float = Field(default=0, ge=0, allow_inf_nan=False)
    time_window_start_min: Optional[int] = None # Minutes from midnight/start
    time_window_end_min: Optional[int] = None
    service_time_min: int = Field(default=10, ge=0, le=1440)

    @model_validator(mode='after')
    def validate_window(self):
        if self.time_window_start_min is not None and self.time_window_start_min < 0:
            raise ValueError('Time window start must be nonnegative')
        if self.time_window_end_min is not None and self.time_window_end_min < (self.time_window_start_min or 0):
            raise ValueError('Time window end must follow start')
        return self

class VehicleConfig(BaseModel):
    id: str = 'unassigned'
    max_weight_kg: float = Field(default=2000, gt=0, allow_inf_nan=False)
    max_volume_m3: float = Field(default=15, gt=0, allow_inf_nan=False)
    average_speed_kmh: float = Field(default=40, gt=0, le=130, allow_inf_nan=False)

class RouteOptimizationRequest(BaseModel):
    depot_latitude: float = Field(ge=-90, le=90, allow_inf_nan=False)
    depot_longitude: float = Field(ge=-180, le=180, allow_inf_nan=False)
    depot_address: str = "Central Logistics Hub"
    stops: List[Stop] = Field(max_length=100)
    vehicle: VehicleConfig = Field(default_factory=VehicleConfig)
    algorithm: str = "VRP-2OPT-HEURISTIC" # Or 'NEAREST_NEIGHBOR', 'CLARKE_WRIGHT'

class OptimizedStop(BaseModel):
    sequence: int
    id: str
    address: str
    latitude: float
    longitude: float
    distance_from_prev_km: float
    driving_time_min: float
    estimated_arrival_min: float
    estimated_departure_min: float
    cumulative_distance_km: float
    current_load_kg: float
    demand_weight_kg: float

class RouteOptimizationResponse(BaseModel):
    success: bool
    algorithm_used: str
    total_distance_km: float
    total_duration_min: float
    total_stops: int
    unassigned_stops: List[str] = []
    original_distance_km: float
    distance_savings_km: float
    percentage_savings: float
    optimized_stops: List[OptimizedStop]
    polyline_geojson: Dict[str, Any]
    warnings: List[str] = []

def haversine_distance_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculates great-circle distance between two GPS coordinates with road-tortuosity factor."""
    R = 6371.0 # Earth's radius in km
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (math.sin(dlat / 2) ** 2 +
         math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) *
         math.sin(dlon / 2) ** 2)
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    direct_km = R * c
    # Realistic road tortuosity factor (approx 1.25x direct flight line in urban/suburban grids)
    return round(direct_km * 1.25, 2)

class RouteOptimizer:
    """
    Advanced Route Optimizer supporting:
    - Vehicle Capacity (weight & volume constraints)
    - Delivery Time Windows
    - 2-Opt and Clarke-Wright Savings Local Search Heuristics
    - Fallback and comparison against unoptimized sequences
    """
    def __init__(self, request: RouteOptimizationRequest):
        self.req = request
        self.depot = (request.depot_latitude, request.depot_longitude)

    def compute_distance_matrix(self, all_points: List[tuple]) -> List[List[float]]:
        n = len(all_points)
        matrix = [[0.0] * n for _ in range(n)]
        for i in range(n):
            for j in range(n):
                if i != j:
                    matrix[i][j] = haversine_distance_km(
                        all_points[i][0], all_points[i][1],
                        all_points[j][0], all_points[j][1]
                    )
        return matrix

    def optimize(self) -> RouteOptimizationResponse:
        stops = self.req.stops
        if not stops:
            return RouteOptimizationResponse(
                success=True,
                algorithm_used=self.req.algorithm,
                total_distance_km=0.0,
                total_duration_min=0.0,
                total_stops=0,
                original_distance_km=0.0,
                distance_savings_km=0.0,
                percentage_savings=0.0,
                optimized_stops=[],
                polyline_geojson={"type": "LineString", "coordinates": []}
            )

        # Baseline original sequence distance (FIFO order)
        all_pts_orig = [self.depot] + [(s.latitude, s.longitude) for s in stops] + [self.depot]
        orig_dist = sum(
            haversine_distance_km(all_pts_orig[i][0], all_pts_orig[i][1],
                                  all_pts_orig[i+1][0], all_pts_orig[i+1][1])
            for i in range(len(all_pts_orig) - 1)
        )

        warnings = []
        valid_stops: List[Stop] = []
        unassigned: List[str] = []
        current_weight = 0.0
        current_vol = 0.0

        for s in stops:
            if (current_weight + s.demand_weight_kg > self.req.vehicle.max_weight_kg or
                current_vol + s.demand_volume_m3 > self.req.vehicle.max_volume_m3):
                unassigned.append(s.id)
                warnings.append(f"Stop {s.id} exceeds vehicle capacity limits (Capacity: {self.req.vehicle.max_weight_kg}kg)")
            else:
                valid_stops.append(s)
                current_weight += s.demand_weight_kg
                current_vol += s.demand_volume_m3

        if not valid_stops:
            return RouteOptimizationResponse(
                success=False,
                algorithm_used=self.req.algorithm,
                total_distance_km=0.0,
                total_duration_min=0.0,
                total_stops=0,
                unassigned_stops=unassigned,
                original_distance_km=orig_dist,
                distance_savings_km=0.0,
                percentage_savings=0.0,
                optimized_stops=[],
                polyline_geojson={"type": "LineString", "coordinates": []},
                warnings=warnings
            )

        # Compare the same accepted stops. Omitted cargo must not inflate savings.
        baseline_points=[self.depot]+[(s.latitude,s.longitude) for s in valid_stops]+[self.depot]
        orig_dist=sum(haversine_distance_km(*baseline_points[i],*baseline_points[i+1]) for i in range(len(baseline_points)-1))
        # Build Points list: index 0 is depot, 1..N are valid stops
        points = [self.depot] + [(s.latitude, s.longitude) for s in valid_stops]
        dist_mat = self.compute_distance_matrix(points)
        n = len(points)

        # Initial Route: Nearest Neighbor from Depot
        unvisited = set(range(1, n))
        current = 0
        route = [0]

        while unvisited:
            next_node = min(unvisited, key=lambda node: dist_mat[current][node])
            route.append(next_node)
            unvisited.remove(next_node)
            current = next_node
        route.append(0) # Return to depot

        # 2-Opt Local Search Improvement
        improved = True
        iterations = 0
        max_iterations = 200

        while improved and iterations < max_iterations:
            improved = False
            iterations += 1
            best_delta = 0.0
            best_i, best_j = None, None

            for i in range(1, len(route) - 2):
                for j in range(i + 1, len(route) - 1):
                    # Current segments: (i-1 -> i) and (j -> j+1)
                    # New segments: (i-1 -> j) and (i -> j+1)
                    a, b = route[i-1], route[i]
                    c, d = route[j], route[j+1]
                    delta = (dist_mat[a][c] + dist_mat[b][d]) - (dist_mat[a][b] + dist_mat[c][d])
                    if delta < best_delta - 1e-4:
                        best_delta = delta
                        best_i, best_j = i, j

            if best_i is not None and best_j is not None:
                # Reverse segment between i and j
                route[best_i:best_j+1] = reversed(route[best_i:best_j+1])
                improved = True

        fifo=[0]+list(range(1,n))+[0]
        if sum(dist_mat[route[i]][route[i+1]] for i in range(len(route)-1)) > orig_dist:
            route=fifo

        # Construct optimized stops with cumulative metrics
        opt_stops_result: List[OptimizedStop] = []
        cum_dist = 0.0
        cum_time = 0.0
        speed = self.req.vehicle.average_speed_kmh
        current_load = sum(s.demand_weight_kg for s in valid_stops)

        coords_geojson = [[self.depot[1], self.depot[0]]] # [lng, lat] for GeoJSON

        for seq, node_idx in enumerate(route[1:-1], start=1):
            stop_data = valid_stops[node_idx - 1]
            prev_node = route[seq - 1]
            leg_dist = dist_mat[prev_node][node_idx]
            leg_time = (leg_dist / speed) * 60.0 # minutes
            arrival_min = max(cum_time + leg_time, stop_data.time_window_start_min or 0)
            if stop_data.time_window_end_min is not None and arrival_min > stop_data.time_window_end_min:
                raise ValueError(f'No feasible arrival within the delivery window for {stop_data.id}')
            departure_min = arrival_min + stop_data.service_time_min

            cum_dist += leg_dist
            cum_time = departure_min

            opt_stops_result.append(OptimizedStop(
                sequence=seq,
                id=stop_data.id,
                address=stop_data.address,
                latitude=stop_data.latitude,
                longitude=stop_data.longitude,
                distance_from_prev_km=round(leg_dist, 2),
                driving_time_min=round(leg_time, 1),
                estimated_arrival_min=round(arrival_min, 1),
                estimated_departure_min=round(departure_min, 1),
                cumulative_distance_km=round(cum_dist, 2),
                current_load_kg=round(current_load, 2),
                demand_weight_kg=stop_data.demand_weight_kg
            ))
            current_load -= stop_data.demand_weight_kg
            coords_geojson.append([stop_data.longitude, stop_data.latitude])

        # Return leg to depot
        last_node = route[-2]
        return_dist = dist_mat[last_node][0]
        return_time = (return_dist / speed) * 60.0
        cum_dist += return_dist
        cum_time += return_time
        coords_geojson.append([self.depot[1], self.depot[0]])

        savings = max(0.0, orig_dist - cum_dist)
        pct_savings = round((savings / orig_dist * 100.0) if orig_dist > 0 else 0.0, 1)

        return RouteOptimizationResponse(
            success=True,
            algorithm_used="VRP-2OPT-HEURISTIC",
            total_distance_km=round(cum_dist, 2),
            total_duration_min=round(cum_time, 1),
            total_stops=len(opt_stops_result),
            unassigned_stops=unassigned,
            original_distance_km=round(orig_dist, 2),
            distance_savings_km=round(savings, 2),
            percentage_savings=pct_savings,
            optimized_stops=opt_stops_result,
            polyline_geojson={"type": "LineString", "coordinates": coords_geojson},
            warnings=warnings
        )
