import pandas as pd
import json
import os

files = {
    'supplier_a_master': 'public/supplier_a_master.xls',
    'supplier_b_master': 'public/supplier_b_master.xls',
    'supplier_a_cat': 'public/supplier_a_categories.xls',
    'supplier_b_cat': 'public/supplier_b_categories.xls',
}

def load_excel_table(filepath, header_row=6):
    df = pd.read_excel(filepath, header=header_row)
    # drop completely empty rows
    df = df.dropna(how='all')
    return df

print("--- Parsing Supplier A Master ---")
df_supplier_a = load_excel_table(files['supplier_a_master'], header_row=6)
print(f"Supplier A total product rows: {len(df_supplier_a)}")
print("Columns:", list(df_supplier_a.columns))

print("\n--- Parsing Supplier B Master ---")
df_supplier_b = load_excel_table(files['supplier_b_master'], header_row=6)
print(f"Supplier B total product rows: {len(df_supplier_b)}")
print("Columns:", list(df_supplier_b.columns))

print("\n--- Parsing Supplier A Categories ---")
df_supplier_a_cat = load_excel_table(files['supplier_a_cat'], header_row=6)
print(f"Supplier A categories count: {len(df_supplier_a_cat)}")

print("\n--- Parsing Supplier B Categories ---")
df_supplier_b_cat = load_excel_table(files['supplier_b_cat'], header_row=6)
print(f"Supplier B categories count: {len(df_supplier_b_cat)}")

# Cleaning function for product record
def clean_product_record(row, source_distributor):
    name = str(row.get('Product Name', '')).strip()
    code = row.get('Code', '')
    drug_name = str(row.get('Drug Name', '')).strip() if pd.notna(row.get('Drug Name')) else ""
    packing = str(row.get('Packing', '')).strip() if pd.notna(row.get('Packing')) else ""
    mfr = str(row.get('MFR', '')).strip() if pd.notna(row.get('MFR')) else ""
    supplier = str(row.get('Supplier', '')).strip() if pd.notna(row.get('Supplier')) else ""
    
    mrp = float(row.get('Recent MRP')) if pd.notna(row.get('Recent MRP')) else 0.0
    pur_rate = float(row.get('Recent PurRate')) if pd.notna(row.get('Recent PurRate')) else 0.0
    sal_rate = float(row.get('Recent SalRate')) if pd.notna(row.get('Recent SalRate')) else 0.0
    ptr = float(row.get('Recent PTR')) if pd.notna(row.get('Recent PTR')) else 0.0
    pts = float(row.get('Recent PTS')) if pd.notna(row.get('Recent PTS')) else 0.0
    
    hsn = str(row.get('HSN', '')).strip() if pd.notna(row.get('HSN')) else ""
    gst = float(row.get('GST Tax%')) if pd.notna(row.get('GST Tax%')) else 0.0
    stock_status = str(row.get('Stock Status', '')).strip() if pd.notna(row.get('Stock Status')) else "Not Available"
    
    return {
        "distributor": source_distributor,
        "code": code,
        "name": name,
        "drug_name": drug_name,
        "packing": packing,
        "manufacturer": mfr,
        "supplier": supplier,
        "mrp": mrp,
        "pur_rate": pur_rate,
        "sal_rate": sal_rate,
        "ptr": ptr,
        "pts": pts,
        "hsn": hsn,
        "gst_percent": gst,
        "stock_status": stock_status
    }

supplier_a_products = [clean_product_record(row, "Supplier A") for _, row in df_supplier_a.iterrows() if pd.notna(row.get('Product Name'))]
supplier_b_products = [clean_product_record(row, "Supplier B") for _, row in df_supplier_b.iterrows() if pd.notna(row.get('Product Name'))]

print(f"\nCleaned Supplier A Products count: {len(supplier_a_products)}")
print(f"Cleaned Supplier B Products count: {len(supplier_b_products)}")

# Unique products combined
combined_map = {}
for p in supplier_a_products + supplier_b_products:
    key = p['name'].upper()
    if key not in combined_map:
        combined_map[key] = p
    else:
        # Merge info if needed
        if not combined_map[key]['drug_name'] and p['drug_name']:
            combined_map[key]['drug_name'] = p['drug_name']
        if not combined_map[key]['packing'] and p['packing']:
            combined_map[key]['packing'] = p['packing']
        if not combined_map[key]['manufacturer'] and p['manufacturer']:
            combined_map[key]['manufacturer'] = p['manufacturer']

print(f"Total Combined Unique Product Names across both Excel files: {len(combined_map)}")

# Save parsed json
output_path = 'public/excel_products_parsed.json'
with open(output_path, 'w', encoding='utf-8') as f:
    json.dump({
        "supplier_a_count": len(supplier_a_products),
        "supplier_b_count": len(supplier_b_products),
        "combined_unique_count": len(combined_map),
        "supplier_a_products": supplier_a_products,
        "supplier_b_products": supplier_b_products,
        "unique_products": list(combined_map.values())
    }, f, indent=2)

print(f"Saved parsed excel products to {output_path}")
