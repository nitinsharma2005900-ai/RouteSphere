"""Executed against actual Compose containers in GitHub Actions, not mocked services."""
import json,os,time,urllib.request

def request(path,body=None,token=None,base='http://127.0.0.1:5000'):
    headers={'Content-Type':'application/json'}
    if token: headers['Authorization']='Bearer '+token
    req=urllib.request.Request(base+path,data=json.dumps(body).encode() if body is not None else None,headers=headers)
    with urllib.request.urlopen(req,timeout=10) as response:
        return response.status,json.loads(response.read())

for attempt in range(30):
    try:
        assert request('/api/health')[0]==200
        break
    except Exception:
        if attempt==29: raise
        time.sleep(2)

if os.environ.get('SMOKE_RECHECK'):
    marker=json.load(open('artifacts/container-state.json'))
    status,shipment=request('/api/shipments/'+marker['id'],token=marker['token'])
    assert status==200 and shipment['recipientName']=='Container persistence verification'
    print('Container restart retained shipment and authenticated session')
else:
    status,login=request('/api/auth/login',{'email':'dispatcher@routesphere.io','password':os.environ['SEED_PASSWORD']})
    assert status==200
    token=login['token']
    status,shipment=request('/api/shipments',{'recipientName':'Container persistence verification','recipientAddress':'100 Container Test Street','weightKg':10,'volumeM3':0.1},token)
    assert status==201
    os.makedirs('artifacts',exist_ok=True)
    with open('artifacts/container-state.json','w') as file:json.dump({'id':shipment['id'],'token':token},file)
    status,ready=request('/api/ready',token=token)
    assert status==200 and ready['checks']['redis']=='healthy' and ready['checks']['optimizer']=='healthy'
    with urllib.request.urlopen('http://127.0.0.1:3000',timeout=10) as response:assert response.status==200
    print('Container UI, API, PostgreSQL, Redis, Python and persistent shipment verified')
