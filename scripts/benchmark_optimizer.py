from pathlib import Path
from time import perf_counter
import json,sys
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from services.optimizer.route_engine import RouteOptimizationRequest,RouteOptimizer
payload={'depot_latitude':37.7,'depot_longitude':-122.4,'vehicle':{'id':'benchmark','max_weight_kg':10000},'stops':[{'id':f'BENCH-{i}','address':f'Synthetic stop {i}','latitude':37.7+((i*17)%50)/1000,'longitude':-122.4+((i*23)%50)/1000,'demand_weight_kg':1} for i in range(50)]}
start=perf_counter();result=RouteOptimizer(RouteOptimizationRequest(**payload)).optimize();elapsed=perf_counter()-start
assert result.success and result.total_stops==50 and len({s.id for s in result.optimized_stops})==50
assert result.total_distance_km<=result.original_distance_km+0.01
evidence={'stops':50,'durationSeconds':round(elapsed,6),'baselineKm':result.original_distance_km,'optimizedKm':result.total_distance_km,'savingsPercent':result.percentage_savings,'correctness':'All 50 stops appear once; route does not exceed the identical-stop FIFO baseline','limitations':'Synthetic coordinates and heuristic distance factor; not a road-network or production-load benchmark'}
Path('artifacts/route-benchmark.json').write_text(json.dumps(evidence,indent=2));print(json.dumps(evidence,indent=2))
