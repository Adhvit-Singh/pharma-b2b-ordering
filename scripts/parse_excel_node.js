const xlsx = require('xlsx');
const fs = require('fs');
const path = require('path');

const supplier_aMasterPath = path.join('public', 'supplier_a_master.xls');
const supplier_bMasterPath = path.join('public', 'supplier_b_master.xls');
const supplier_aCatPath = path.join('public', 'supplier_a_categories.xls');
const supplier_bCatPath = path.join('public', 'supplier_b_categories.xls');

function parseExcelSheet(filePath, headerIndex = 6) {
  const wb = xlsx.readFile(filePath);
  const sheet = wb.Sheets[wb.SheetNames[0]];
  const rawRows = xlsx.utils.sheet_to_json(sheet, { header: 1 });
  
  if (rawRows.length <= headerIndex) return [];
  
  const headers = rawRows[headerIndex].map(h => (h ? String(h).trim() : ''));
  const dataRows = rawRows.slice(headerIndex + 1);
  
  const result = [];
  dataRows.forEach((row, idx) => {
    if (!row || row.length === 0) return;
    const obj = {};
    let hasData = false;
    headers.forEach((h, colIdx) => {
      if (h) {
        let val = row[colIdx];
        if (val !== undefined && val !== null) {
          if (typeof val === 'string') val = val.trim();
          obj[h] = val;
          hasData = true;
        } else {
          obj[h] = null;
        }
      }
    });
    if (hasData && obj['Product Name']) {
      result.push(obj);
    }
  });
  return result;
}

console.log('--- Reading Supplier A Master ---');
const supplier_aProducts = parseExcelSheet(supplier_aMasterPath, 6);
console.log(`Supplier A product items count: ${supplier_aProducts.length}`);

console.log('--- Reading Supplier B Master ---');
const supplier_bProducts = parseExcelSheet(supplier_bMasterPath, 6);
console.log(`Supplier B product items count: ${supplier_bProducts.length}`);

console.log('--- Reading Categories ---');
const supplier_aCats = parseExcelSheet(supplier_aCatPath, 6);
const supplier_bCats = parseExcelSheet(supplier_bCatPath, 6);
console.log(`Supplier A categories: ${supplier_aCats.length}, Supplier B categories: ${supplier_bCats.length}`);

// Combine and map
const allProductsMap = new Map();

function cleanProduct(p, dist) {
  const name = String(p['Product Name'] || '').trim();
  const code = p['Code'];
  const drugName = p['Drug Name'] ? String(p['Drug Name']).trim() : '';
  const packing = p['Packing'] ? String(p['Packing']).trim() : '';
  const mfr = p['MFR'] ? String(p['MFR']).trim() : '';
  const supplier = p['Supplier'] ? String(p['Supplier']).trim() : '';
  const mrp = Number(p['Recent MRP']) || 0;
  const purRate = Number(p['Recent PurRate']) || 0;
  const salRate = Number(p['Recent SalRate']) || 0;
  const ptr = Number(p['Recent PTR']) || 0;
  const pts = Number(p['Recent PTS']) || 0;
  const hsn = p['HSN'] ? String(p['HSN']).trim() : '';
  const gst = Number(p['GST Tax%']) || 0;
  const stockStatus = p['Stock Status'] ? String(p['Stock Status']).trim() : 'Not Available';

  return {
    distributor: dist,
    code: code,
    name: name,
    drug_name: drugName,
    packing: packing,
    manufacturer: mfr,
    supplier: supplier,
    mrp: mrp,
    pur_rate: purRate,
    sal_rate: salRate,
    ptr: ptr,
    pts: pts,
    hsn: hsn,
    gst_percent: gst,
    stock_status: stockStatus
  };
}

const cleanedSupplier A = supplier_aProducts.map(p => cleanProduct(p, 'Supplier A'));
const cleanedSupplier B = supplier_bProducts.map(p => cleanProduct(p, 'Supplier B'));

const combinedList = [];
const nameSeen = new Set();

[...cleanedSupplier A, ...cleanedSupplier B].forEach(p => {
  const normName = p.name.toUpperCase();
  if (!nameSeen.has(normName)) {
    nameSeen.add(normName);
    combinedList.push(p);
  }
});

console.log(`\n================ SUMMARY ================`);
console.log(`Supplier A Master Products Count: ${cleanedSupplier A.length}`);
console.log(`Supplier B Master Products Count: ${cleanedSupplier B.length}`);
console.log(`Total Products Across Both Excel Files: ${cleanedSupplier A.length + cleanedSupplier B.length}`);
console.log(`Unique Product Names Combined: ${combinedList.length}`);
console.log(`=========================================\n`);

const outputData = {
  supplier_a_total: cleanedSupplier A.length,
  supplier_b_total: cleanedSupplier B.length,
  combined_total: cleanedSupplier A.length + cleanedSupplier B.length,
  unique_combined_total: combinedList.length,
  supplier_a_categories: supplier_aCats,
  supplier_b_categories: supplier_bCats,
  supplier_a_products: cleanedSupplier A,
  supplier_b_products: cleanedSupplier B,
  unique_products: combinedList
};

const outputPath = path.join('public', 'excel_parsed_data.json');
fs.writeFileSync(outputPath, JSON.stringify(outputData, null, 2));
console.log(`Saved detailed parsed data to ${outputPath}`);
