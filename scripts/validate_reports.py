from pathlib import Path
from pypdf import PdfReader
import json
evidence=json.loads(Path('artifacts/live-verification.json').read_text())
results=[]
for file in Path('artifacts/live-downloads').glob('*.pdf'):
 reader=PdfReader(file,strict=True)
 text='\n'.join(page.extract_text() or '' for page in reader.pages)
 assert len(reader.pages)>0 and len(text)>30,file
 if file.stem in ['summary','label','pod']:
  assert evidence['trackingNumber'] in text,(file,'tracking number missing')
 results.append({'file':file.name,'pages':len(reader.pages),'textCharacters':len(text),'status':'passed'})
assert len(results)==7
try:
 import fitz,cv2,numpy as np
 doc=fitz.open('artifacts/live-downloads/label.pdf')
 pix=doc[0].get_pixmap(matrix=fitz.Matrix(3,3))
 bitmap=np.frombuffer(pix.samples,dtype=np.uint8).reshape(pix.height,pix.width,pix.n)
 value,_,_=cv2.QRCodeDetector().detectAndDecode(bitmap)
 assert value==evidence['trackingNumber'], 'QR payload did not match tracking number'
 results.append({'check':'Shipping-label QR decoded from rendered PDF','value':value,'status':'passed'})
except ImportError:
 results.append({'check':'QR decoder','status':'not-run','reason':'OpenCV is not installed; Code128/QR generation uses bwip-js'})
Path('artifacts/pdf-verification.json').write_text(json.dumps(results,indent=2))
print(json.dumps(results,indent=2))
