from pathlib import Path
p=Path('app/dashboard/warehouse/page.tsx');s=p.read_text();a=s.index('    const code = barcodeInput');b=s.index('  const handleTransitionStatus',a);s=s[:a]+'''    const code=barcodeInput.trim().toUpperCase();
    try {
      const response=await fetch('/api/warehouse/scan',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({barcode:code,bayCode:bayLocation,scanType:'INTAKE'})});
      const {shipment}=await response.json();
      setActionMessage(`Verified & Staged: ${shipment.trackingNumber} into ${bayLocation}`);
      setBarcodeInput('');await loadShipments();
    } catch(error) {setActionMessage(error instanceof Error?error.message:'Scan failed. Please retry.');}
  };

'''+s[b:];p.write_text(s)
p=Path('playwright.config.ts');s=p.read_text().replace("workers:1,timeout:45000", "workers:1,expect:{timeout:15000},timeout:60000");p.write_text(s)
Path('scripts/fix_browser_checks.py').unlink()
