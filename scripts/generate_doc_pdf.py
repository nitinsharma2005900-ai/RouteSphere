"""Build the professional audit report only from recorded evidence and actual screenshots."""
from pathlib import Path
from datetime import datetime
import json,subprocess
from xml.sax.saxutils import escape
from reportlab.platypus import SimpleDocTemplate,Paragraph,Spacer,Table,TableStyle,PageBreak,Image,KeepTogether
from reportlab.lib import colors
from reportlab.lib.styles import getSampleStyleSheet,ParagraphStyle
from reportlab.lib.enums import TA_LEFT
from reportlab.graphics.shapes import Drawing,Rect,String,Line,Polygon
from reportlab.lib.utils import ImageReader

ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'RouteSphere_Project_Documentation.pdf'
GREEN=colors.HexColor('#087f5b');DARK=colors.HexColor('#142620');IVORY=colors.HexColor('#faf8f0');MUTED=colors.HexColor('#576a61')
styles=getSampleStyleSheet()
styles.add(ParagraphStyle(name='Cover',fontName='Helvetica-Bold',fontSize=38,leading=42,textColor=DARK,spaceAfter=18))
styles.add(ParagraphStyle(name='Section',fontName='Helvetica-Bold',fontSize=20,leading=25,textColor=DARK,spaceAfter=14))
styles.add(ParagraphStyle(name='Lead',fontSize=11,leading=17,textColor=MUTED,spaceAfter=12))
styles.add(ParagraphStyle(name='Copy',fontSize=9,leading=13,textColor=DARK,spaceAfter=8))
styles.add(ParagraphStyle(name='SmallCopy',fontSize=7.7,leading=10.5,textColor=DARK,spaceAfter=5))
styles.add(ParagraphStyle(name='Label',fontName='Helvetica-Bold',fontSize=9,leading=13,textColor=GREEN,spaceAfter=7))
story=[]
def load(file,default):
 p=ROOT/file
 return json.loads(p.read_text(encoding='utf-8')) if p.exists() else default
def para(text,style='Copy'):
 return Paragraph(escape(str(text)).replace('\n','<br/>'),styles[style])
def add(text,style='Copy'):story.append(para(text,style))
def title(text):add(text,'Section')
def table(rows,widths):
 t=Table([[para(c,'SmallCopy') for c in row] for row in rows],colWidths=widths,hAlign='LEFT',repeatRows=1)
 t.setStyle(TableStyle([('BACKGROUND',(0,0),(-1,0),colors.HexColor('#dcefe6')),('VALIGN',(0,0),(-1,-1),'TOP'),('ROWBACKGROUNDS',(0,1),(-1,-1),[colors.white,IVORY]),('BOTTOMPADDING',(0,0),(-1,-1),9),('TOPPADDING',(0,0),(-1,-1),9),('LEFTPADDING',(0,0),(-1,-1),8),('LINEBELOW',(0,0),(-1,0),1,GREEN),('LINEBELOW',(0,1),(-1,-1),0.3,colors.HexColor('#d9e3dc'))]))
 story.append(t)
def page():story.append(PageBreak())
def diagram(nodes,edges,height=370):
 d=Drawing(490,height)
 for start,end in edges:
  a=nodes[start];b=nodes[end];x1=a[0]+a[2]/2;y1=a[1];x2=b[0]+b[2]/2;y2=b[1]+b[3]
  d.add(Line(x1,y1,x2,y2,strokeColor=GREEN,strokeWidth=1.4))
  d.add(Polygon([x2,y2,x2-4,y2+7,x2+4,y2+7],fillColor=GREEN,strokeColor=GREEN))
 for x,y,w,h,heading,sub in nodes.values():
  d.add(Rect(x,y,w,h,rx=10,ry=10,fillColor=IVORY,strokeColor=GREEN,strokeWidth=1))
  d.add(String(x+w/2,y+h-19,heading,fontName='Helvetica-Bold',fontSize=10,textAnchor='middle',fillColor=DARK))
  for i,line in enumerate(sub.split('|')):d.add(String(x+w/2,y+h-34-i*12,line,fontName='Helvetica',fontSize=8,textAnchor='middle',fillColor=MUTED))
 return d

verification=load('artifacts/verification.json',{'results':[]})
live=load('artifacts/live-verification.json',{'checks':[]})
browser=load('artifacts/browser-results.json',{})
ci=load('artifacts/ci-status.json',{})
assessment=load('docs/assessment-results.json',[])
pdf=load('artifacts/pdf-verification.json',[])
commit=subprocess.check_output(['git','rev-parse','--short','HEAD'],cwd=ROOT,text=True).strip()
browser_stats=browser.get('stats',{})

story.append(Spacer(1,35));add('ROUTESPHERE / ENGINEERING DELIVERY','Label');add('RouteSphere','Cover')
add('Fleet, shipment, dispatch & delivery intelligence','Lead')
add('Verified remediation and assessment report','Section')
add('Audit date: 28 November 2026 · Asia/Calcutta\nExisting Antigravity implementation preserved\nEvidence snapshot: '+commit,'Lead')
story.append(Spacer(1,18))
table([['Deliverable','Verified location'],['Application','https://routesphere.vercel.app'],['Python service','https://routesphere-optimizer.vercel.app/health'],['GitHub repository','https://github.com/nitinsharma2005900-ai/RouteSphere'],['Review trail','https://github.com/nitinsharma2005900-ai/RouteSphere/pull/1']],[120,370])
story.append(Spacer(1,22));add('This report records observed checks, repaired functionality and remaining constraints. It does not turn partial integrations, missing human review or unexecuted checks into completed assessments. Credentials are excluded.','Lead')
page();title('01 / Audit outcome')
add('The original application had substantial UI coverage but unsafe authentication and authorization, file-only persistence, incomplete workflow guards, fabricated report metrics and false-success fallback behavior. Those defects were corrected in the existing implementation.','Lead')
for heading,text in [
 ('Identity and location boundaries','Removed password bypasses and public administrator demos; added session revocation, refresh rotation, resource guards and redacted tracking. Driver telemetry is limited to active assignments.'),
 ('Committed logistics state','PostgreSQL migrations, constraints and atomic response buffering replace the production JSON-only path. Capacity, assignment conflicts, cancellation, reassignment and delivery transitions are enforced in the API.'),
 ('Real operational workflows','Forms call same-origin APIs. Warehouse staging persists its selected bay; route results and ETA come from FastAPI; GPS simulations, notifications, private photos and drawn signatures persist.'),
 ('Trustworthy downloads','Reports use stored data, POD requires evidence, QR/Code128 labels encode the real tracking number and CSV escaping prevents malformed rows or spreadsheet formulas.'),
 ('Observed production repairs','Migration tracing, PDF runtime compatibility, report pagination, browser fixture isolation and Redis test cleanup were repaired after actual failing runs.')]:
 add(heading,'Label');add(text)
add('The full requirements in project10.pdf were treated as assessment data. The user’s request to preserve this codebase, avoid paid purchases and omit Loom material controlled execution.','SmallCopy')

page();title('02 / Deployed architecture')
story.append(diagram({
 'ui':(90,300,310,60,'Next.js / five role workspaces','HTTPS · same-origin API · Leaflet'),
 'api':(90,195,310,65,'Express primary business API','JWT/session guards · validation · domain invariants'),
 'db':(0,70,205,72,'Neon PostgreSQL','Entities · GPS history · sessions|Atomic writes · durable outbox'),
 'py':(270,70,220,72,'FastAPI / Vercel','Route sequencing · ETA|Authenticated core-backed tracking')
},[('ui','api'),('api','db'),('api','py')]))
add('Express runs through a Next.js Pages API adapter. Python is deployed separately and does not own a duplicate shipment or GPS database. Private Vercel Blob stores delivery images; authenticated API endpoints stream evidence. Redis is disposable cache state; PostgreSQL owns durable jobs.','Lead')
add('Background processing','Label');add('In-app notifications are committed with business state. Daily Vercel Hobby Cron processes a bounded batch; the supplied worker runs continuously in Docker or a separately hosted process. No paid worker was purchased. Outgoing notifications require explicit provider configuration.')
add('Operational access','Label');add('Production requires strong environment secrets and PostgreSQL. Public login has no administrator registration or advertised shared password. Service credentials and file URLs are not included in this report.')

page();title('03 / Data ownership and integrity')
story.append(diagram({
 'shipment':(130,300,230,58,'Shipment aggregate','Customer · status · cargo · assignments'),
 'fleet':(0,180,220,67,'Fleet and drivers','Vehicle capacity and availability|Driver assignment and status'),
 'proof':(270,180,220,67,'History, GPS and POD','Events · transitions · image metadata|Unique event/POD identities'),
 'ops':(130,55,230,65,'Operational records','Routes + embedded ordered stops|Maintenance · notifications · jobs')
},[('shipment','fleet'),('shipment','proof'),('fleet','ops'),('proof','ops')]))
table([['Control','Implementation'],['Storage model','Domain JSONB tables through pg; the original Prisma file is a retained design artifact, not the active ORM.'],['Atomic mutations','PostgreSQL transaction + advisory lock. HTTP success is buffered until commit.'],['Constraints','Primary keys, tracking/POD uniqueness, shipment references, positive cargo and bounded GPS coordinates.'],['GPS projection','Identical retries deduplicate. Older/equal-time or anomalous events remain historical and do not revert latest position.'],['Backups','Checksummed snapshot; restore requires an empty target. An isolated PostgreSQL restore drill is part of the integration suite.']],[110,380])

for start,end in [(0,5),(5,10),(10,15)]:
 page();title(f'04 / Assessments {start+1:02d}–{end:02d}')
 for item in assessment[start:end]:
  add(f"{item['id']:02d}  {item['name']} — {item['status']}",'Label')
  add(item['implementation'])
  add('Evidence: '+item['evidence'],'SmallCopy')
  add('Limits: '+item['limitations'],'SmallCopy');story.append(Spacer(1,7))

page();title('05 / Executed verification')
rows=[['Check','Result','Evidence']]
for result in verification.get('results',[]):
 status='PASS' if result.get('exitCode')==0 else 'FAIL'
 count=f" · {result.get('passed',0)}/{result['tests']}" if 'tests' in result else ''
 rows.append([result['name'],status+count,result['command']+'\n'+str(round(result['durationMs']/1000,1))+' seconds'])
rows.append(['Live browser',f"{browser_stats.get('expected','?')} passed / {browser_stats.get('unexpected','?')} failed",'Chromium; full live run recorded in artifacts/browser-results.json'])
table(rows,[90,110,290]);story.append(Spacer(1,12))
add('Security scan','Label');add(str(load('artifacts/secret-scan.json',{})))
add('GitHub Actions','Label');add(json.dumps(ci,indent=2) if ci else 'CI evidence was not available at report generation. No success is assumed.','SmallCopy')
add('Limits of the evidence','Label');add('These results establish the exercised success and failure paths. They do not certify every possible input, device, load condition or third-party outage. Historical failed runs remain in GitHub/Vercel history; only the final observed state is reported here.')
add('Route correctness/performance sample','Label');add(json.dumps(load('artifacts/route-benchmark.json',{})),'SmallCopy')

page();title('06 / Live workflow evidence')
table([['Workflow / check','Observed result']]+[[item['name'],item['status']] for item in live.get('checks',[])],[365,125])
story.append(Spacer(1,12));add('Dependencies observed: '+json.dumps(live.get('dependencies',{})),'SmallCopy')
add('Synthetic live verification shipment: '+live.get('trackingNumber','not recorded'),'SmallCopy')
add('No real-world shipment, identity or hardware GPS feed was used. Private signature/photo retrieval was tested with authentication and a SHA256 comparison.','SmallCopy')

page();title('07 / Reports and files')
table([['Artifact / validation','Result']]+[[item.get('file',item.get('check','')),f"{item['status']}"+(f" · {item['pages']} page(s)" if 'pages' in item else '')] for item in pdf],[370,120])
story.append(Spacer(1,14));add('All seven PDF endpoints and the filtered CSV were downloaded from the deployed application. PDFs were parsed with a separate reader; shipment reports were checked for the expected tracking number. The rendered label was independently decoded to verify both Code128 and QR payloads.','Lead')
add('Existing historical delivered seed rows have no invented signature. Their POD download returns 404 until evidence exists. Uploads validate decoded PNG/JPEG bytes, size and dimensions. Private files require shipment authorization.','Copy')

for role,caption in [('home','Public tracking and role entry'),('admin','Fleet administrator'),('dispatcher','Dispatcher'),('driver','Driver task and telemetry'),('warehouse','Warehouse staging'),('customer','Customer shipment visibility'),('home-mobile','Mobile landing page')]:
 file=ROOT/f'artifacts/screenshots/{role}.png'
 if not file.exists():continue
 page();title('08 / '+caption);add('Actual browser screenshot from the verification run. No generated UI mockup.','SmallCopy')
 width,height=ImageReader(str(file)).getSize();scale=min(490/width,610/height)
 story.append(Image(str(file),width=width*scale,height=height*scale,hAlign='LEFT'))

page();title('09 / Incident readiness and limits')
for heading,text in [
 ('Wrong or delayed GPS','Duplicates, out-of-order arrivals and impossible jumps are regression-tested. History is retained while the projection remains monotonic.'),
 ('Route calculation outage','The API returns a bounded, safe failure rather than inventing a result. Capacity and impossible time windows are validated.'),
 ('Notification outage / backlog','Retries and dead-letter recovery persist in PostgreSQL. Daily Hobby scheduling is a documented latency limit.'),
 ('Production packaging','The audit reproduced and repaired PDF dependency and migration tracing failures. Fixed-position report footers were checked for unintended extra pages.'),
 ('Hosting and review limits','The source, PR, CI configuration and live application are delivered. Hosted Redis confirmation/terms, independent human review, account-plan-dependent private branch protection and absent local Docker remain explicit constraints unless later evidence records completion.')]:
 add(heading,'Label');add(text)
add('Runbooks','Label');add('README.md contains environment, migration, seed, run, test, deployment and backup/restore commands. docs/incident_rca.md records causes, fixes and regression evidence. Secrets, backup snapshots, authentication state and local access files are excluded from Git. No paid service was purchased and no Loom script was generated.')

def decorate(canvas,doc):
 canvas.saveState();w,h=doc.pagesize
 canvas.setFillColor(DARK);canvas.rect(0,h-29,w,29,fill=1,stroke=0)
 canvas.setFillColor(IVORY);canvas.setFont('Helvetica-Bold',8);canvas.drawString(42,h-19,'ROUTESPHERE  /  VERIFIED ENGINEERING REPORT')
 canvas.setStrokeColor(GREEN);canvas.line(42,37,w-42,37);canvas.setFillColor(MUTED);canvas.setFont('Helvetica',7)
 canvas.drawString(42,25,'28 November 2026 · Asia/Calcutta · synthetic logistics data');canvas.drawRightString(w-42,25,f'{doc.page}')
 canvas.restoreState()
doc=SimpleDocTemplate(str(OUT),pagesize=(595.28,841.89),leftMargin=48,rightMargin=48,topMargin=55,bottomMargin=55,title='RouteSphere Project Documentation',author='RouteSphere Engineering')
doc.build(story,onFirstPage=decorate,onLaterPages=decorate)
print(f'Created {OUT.name}')
