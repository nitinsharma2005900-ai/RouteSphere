from pathlib import Path
import re
import pytest
from pypdf import PdfReader

@pytest.mark.parametrize('name',['summary','label','manifest','route','pod','maintenance','analytics'])
def test_each_download_is_parseable_without_unintended_footer_pages(name):
    reader=PdfReader(Path('test-results')/f'{name}.pdf',strict=True)
    assert len(reader.pages)==1
    assert len(reader.pages[0].extract_text())>30

def test_shipment_report_tracking_and_signature_evidence_are_consistent():
    read=lambda name:PdfReader(Path('test-results')/f'{name}.pdf').pages[0].extract_text()
    tracking=re.search(r'RS-[A-F0-9-]{8,}',read('summary')).group(0)
    assert tracking in read('label') and tracking in read('pod')
    assert 'SHA256-POD-VALID' not in read('pod')
    assert re.search(r'Signature SHA256: [a-f0-9]{64}',read('pod'))

def test_empty_reports_do_not_invent_metrics_or_rows():
    read=lambda name:PdfReader(Path('test-results')/f'{name}.pdf').pages[0].extract_text()
    route=read('route-zero')
    assert '18.4' not in route and '25.6' not in route and '455' not in route
    assert '0 km' in route and 'Efficiency Gain: 0%' in route
    maintenance=read('maintenance-zero')
    assert '$0' in maintenance and '$250' not in maintenance and 'MAINT-' not in maintenance
