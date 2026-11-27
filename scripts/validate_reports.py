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
 import pymupdf,zxingcpp
 from PIL import Image
 doc=pymupdf.open('artifacts/live-downloads/label.pdf')
 pix=doc[0].get_pixmap(matrix=pymupdf.Matrix(3,3))
 bitmap=Image.frombytes('RGB',(pix.width,pix.height),pix.samples)
 decoded=zxingcpp.read_barcodes(bitmap)
 assert any(str(item.format)=='Code 128' and item.text==evidence['trackingNumber'] for item in decoded)
 assert any(str(item.format)=='QR Code' and item.text==evidence['trackingNumber'] for item in decoded)
 results.append({'check':'Code128 and QR independently decoded from rendered shipping-label PDF','value':evidence['trackingNumber'],'status':'passed'})
except ImportError:
 results.append({'check':'Barcode decoder','status':'not-run','reason':'Install docs/requirements.txt to decode rendered labels'})
Path('artifacts/pdf-verification.json').write_text(json.dumps(results,indent=2))
print(json.dumps(results,indent=2))
