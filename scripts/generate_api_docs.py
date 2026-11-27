"""Generate the endpoint inventory from the existing Express routes."""
from pathlib import Path
import re,json
import yaml
schemas={
 'Login':{'type':'object','required':['email','password'],'properties':{'email':{'type':'string','format':'email'},'password':{'type':'string','format':'password'}}},
 'Shipment':{'type':'object','required':['recipientName','recipientAddress','weightKg','volumeM3'],'properties':{'recipientName':{'type':'string'},'recipientAddress':{'type':'string'},'weightKg':{'type':'number','exclusiveMinimum':0},'volumeM3':{'type':'number','exclusiveMinimum':0},'recipientLat':{'type':'number','minimum':-90,'maximum':90},'recipientLng':{'type':'number','minimum':-180,'maximum':180},'priority':{'type':'string','enum':['STANDARD','EXPEDITED','HIGH','CRITICAL_MEDICAL']}}},
 'Assignment':{'type':'object','required':['shipmentId','vehicleId','driverId'],'properties':{key:{'type':'string'} for key in ['shipmentId','vehicleId','driverId']}},
 'GPS':{'type':'object','required':['event_id','vehicle_id','latitude','longitude','timestamp'],'properties':{'event_id':{'type':'string'},'vehicle_id':{'type':'string'},'shipment_id':{'type':'string'},'latitude':{'type':'number','minimum':-90,'maximum':90},'longitude':{'type':'number','minimum':-180,'maximum':180},'timestamp':{'type':'string','format':'date-time'},'speed_kmh':{'type':'number','minimum':0,'maximum':250}}},
 'POD':{'type':'object','required':['shipmentId','recipientName','signatureBase64','deliveryLat','deliveryLng'],'properties':{**{key:{'type':'string'} for key in ['shipmentId','recipientName','signatureBase64','photoBase64','notes']},'deliveryLat':{'type':'number','minimum':-90,'maximum':90},'deliveryLng':{'type':'number','minimum':-180,'maximum':180}}},
 'Status':{'type':'object','required':['status'],'properties':{'status':{'type':'string'},'notes':{'type':'string'}}}
}
paths={}
mapping={('/api/auth/login','post'):'Login',('/api/shipments','post'):'Shipment',('/api/dispatch/assign','post'):'Assignment',('/api/gps/ingest','post'):'GPS',('/api/pod/submit','post'):'POD'}
for file in ['server/index.js','server/operations.js']:
 for method,path in re.findall(r"app\.(get|post|put|patch|delete)\('([^']+)'",Path(file).read_text(encoding='utf-8')):
  route=re.sub(r':(\w+)',r'{\1}',path)
  public=path.startswith('/api/track/') or path in ['/api/health','/api/auth/login','/api/auth/refresh','/api/auth/demo-accounts']
  content='application/pdf' if path.endswith('/pdf') else 'text/csv' if path.endswith('/csv') else 'application/json'
  operation={'summary':method.upper()+' '+path,'operationId':method+re.sub(r'\W','_',path),'security':[] if public else [{'bearerAuth':[]},{'cookieAuth':[]}], 'responses':{'200':{'description':'Successful response','content':{content:{'schema':{'type':'string','format':'binary'} if content!='application/json' else {'type':'object'}}}},'400':{'description':'Invalid input'},'401':{'description':'Authentication required'},'403':{'description':'Role or resource permission denied'},'404':{'description':'Resource not found'},'409':{'description':'Assignment, transition or idempotency conflict'},'422':{'description':'Validation failed'},'503':{'description':'Dependency unavailable; no fabricated fallback result'}}}
  parameters=[{'name':name,'in':'path','required':True,'schema':{'type':'string'}} for name in re.findall(r'{(\w+)}',route)]
  if method=='get' and (path=='/api/shipments' or path.endswith('/csv')):parameters += [{'name':name,'in':'query','schema':{'type':'string'}} for name in ['search','status','limit','offset']]
  if parameters:operation['parameters']=parameters
  if method in ['post','put','patch']:
   schema=mapping.get((path,method),'Status' if path.endswith('/status') else None)
   operation['requestBody']={'required':True,'content':{'application/json':{'schema':{'$ref':f'#/components/schemas/{schema}'} if schema else {'type':'object'}}}}
  if path=='/api/webhooks/events':operation['security']=[{'webhookSignature':[]}]
  if path=='/api/cron/jobs':operation['security']=[{'cronSecret':[]}]
  paths.setdefault(route,{})[method]=operation
spec={'openapi':'3.0.3','info':{'title':'RouteSphere primary Express API','version':'1.1.0','description':'Cookie or Bearer session authentication; customers own shipments and drivers require assignments. Public tracking is redacted. GPS event IDs deduplicate identical payloads; old/anomalous events remain historical. Status DELIVERED requires signed POD. /api/v1 aliases /api. Source-generated endpoint inventory; operation schemas describe the main workflows. FastAPI is a separate service secured by X-Service-Token.'},'servers':[{'url':'https://routesphere.vercel.app'},{'url':'http://localhost:5010'}],'paths':paths,'components':{'securitySchemes':{'bearerAuth':{'type':'http','scheme':'bearer','bearerFormat':'JWT'},'cookieAuth':{'type':'apiKey','in':'cookie','name':'rs_access'},'webhookSignature':{'type':'apiKey','in':'header','name':'X-RouteSphere-Signature'},'cronSecret':{'type':'http','scheme':'bearer'}},'schemas':schemas}}
Path('docs/openapi.yaml').write_text(yaml.safe_dump(spec,sort_keys=False),encoding='utf-8')
items=[]
for path,methods in paths.items():
 for method in methods:
  request={'method':method.upper(),'url':{'raw':'{{baseUrl}}'+path,'host':['{{baseUrl}}'],'path':path.strip('/').split('/')},'header':[]}
  if method in ['post','put','patch']:
   request['header']=[{'key':'Content-Type','value':'application/json'}];request['body']={'mode':'raw','raw':json.dumps({'email':'{{email}}','password':'{{password}}'} if path=='/api/auth/login' else {},indent=2)}
  if path=='/api/auth/login':request['auth']={'type':'noauth'}
  items.append({'name':method.upper()+' '+path,'request':request})
collection={'info':{'name':'RouteSphere verified API inventory','schema':'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'},'auth':{'type':'bearer','bearer':[{'key':'token','value':'{{token}}','type':'string'}]},'variable':[{'key':'baseUrl','value':'https://routesphere.vercel.app'},{'key':'email','value':''},{'key':'password','value':''},{'key':'token','value':''}],'item':items}
Path('docs/routesphere.postman_collection.json').write_text(json.dumps(collection,indent=2),encoding='utf-8')
print(f'Documented {sum(map(len,paths.values()))} HTTP operations')
