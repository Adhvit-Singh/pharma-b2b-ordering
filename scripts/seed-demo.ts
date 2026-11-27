/**
 * Fill a fresh database with FICTIONAL demo data: an admin, a few pharmacy
 * accounts, ~40 common generic medicines with made-up prices, and two schemes.
 *
 *   npm run seed:demo                 # admin 9000000000 / password: demo1234
 *   ADMIN_PASSWORD=... npm run seed:demo
 *
 * Safe to re-run: existing demo rows are replaced.
 */
import bcrypt from 'bcrypt';
import db from '../src/lib/db';

const ADMIN_PHONE = process.env.ADMIN_PHONE || '9000000000';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'demo1234';

const MAKERS = ['Acme Pharma', 'Northwind Labs', 'Demo Healthcare', 'Sample Biotech'];

// [name, category, body system, packing, PTR (price to retailer), MRP]
const MEDICINES: [string, string, string, string, number, number][] = [
  ['Paracetamol 500mg', 'Analgesic', 'General', '10x10 tabs', 18, 25],
  ['Paracetamol 650mg', 'Analgesic', 'General', '10x15 tabs', 26, 35],
  ['Ibuprofen 400mg', 'Analgesic', 'General', '10x10 tabs', 22, 32],
  ['Diclofenac Gel 30g', 'Analgesic', 'Musculoskeletal', '1 tube', 58, 85],
  ['Amoxicillin 500mg', 'Antibiotic', 'Infection', '10x10 caps', 72, 98],
  ['Azithromycin 500mg', 'Antibiotic', 'Infection', '10x3 tabs', 64, 89],
  ['Cefixime 200mg', 'Antibiotic', 'Infection', '10x10 tabs', 96, 135],
  ['Ciprofloxacin 500mg', 'Antibiotic', 'Infection', '10x10 tabs', 48, 69],
  ['Doxycycline 100mg', 'Antibiotic', 'Infection', '10x10 caps', 55, 78],
  ['Metformin 500mg', 'Diabetes', 'Endocrine', '10x15 tabs', 24, 34],
  ['Metformin SR 1000mg', 'Diabetes', 'Endocrine', '10x15 tabs', 42, 60],
  ['Glimepiride 2mg', 'Diabetes', 'Endocrine', '10x10 tabs', 38, 55],
  ['Sitagliptin 100mg', 'Diabetes', 'Endocrine', '10x10 tabs', 145, 210],
  ['Amlodipine 5mg', 'Cardiac', 'Heart', '10x10 tabs', 16, 24],
  ['Telmisartan 40mg', 'Cardiac', 'Heart', '10x10 tabs', 34, 49],
  ['Atorvastatin 10mg', 'Cardiac', 'Heart', '10x10 tabs', 39, 57],
  ['Rosuvastatin 10mg', 'Cardiac', 'Heart', '10x10 tabs', 62, 90],
  ['Clopidogrel 75mg', 'Cardiac', 'Heart', '10x10 tabs', 48, 70],
  ['Metoprolol 50mg', 'Cardiac', 'Heart', '10x10 tabs', 29, 42],
  ['Pantoprazole 40mg', 'Gastro', 'Digestive', '10x15 tabs', 46, 66],
  ['Omeprazole 20mg', 'Gastro', 'Digestive', '10x10 caps', 30, 44],
  ['Rabeprazole 20mg', 'Gastro', 'Digestive', '10x10 tabs', 44, 64],
  ['Ondansetron 4mg', 'Gastro', 'Digestive', '10x10 tabs', 36, 52],
  ['ORS Sachet 21g', 'Gastro', 'Digestive', '30 sachets', 15, 22],
  ['Cetirizine 10mg', 'Allergy', 'Respiratory', '10x10 tabs', 12, 18],
  ['Levocetirizine 5mg', 'Allergy', 'Respiratory', '10x10 tabs', 17, 25],
  ['Montelukast 10mg', 'Allergy', 'Respiratory', '10x10 tabs', 78, 112],
  ['Salbutamol Inhaler', 'Respiratory', 'Respiratory', '200 doses', 92, 130],
  ['Cough Syrup 100ml', 'Respiratory', 'Respiratory', '1 bottle', 54, 79],
  ['Vitamin D3 60K', 'Supplement', 'General', '4 caps', 38, 55],
  ['Vitamin B-Complex', 'Supplement', 'General', '10x10 caps', 22, 32],
  ['Calcium + D3', 'Supplement', 'Musculoskeletal', '10x15 tabs', 64, 92],
  ['Iron + Folic Acid', 'Supplement', 'General', '10x10 tabs', 19, 28],
  ['Multivitamin', 'Supplement', 'General', '10x15 tabs', 75, 108],
  ['Clotrimazole Cream 15g', 'Dermatology', 'Skin', '1 tube', 41, 60],
  ['Mupirocin Ointment 5g', 'Dermatology', 'Skin', '1 tube', 68, 98],
  ['Povidone Iodine 100ml', 'Antiseptic', 'Skin', '1 bottle', 52, 75],
  ['Hand Sanitizer 500ml', 'Hygiene', 'General', '1 bottle', 95, 140],
  ['Digital Thermometer', 'Device', 'General', '1 unit', 110, 165],
  ['Surgical Masks', 'Device', 'General', '50 pcs', 85, 125],
];

const CUSTOMERS = [
  { phone: '9000000001', store: 'Green Cross Pharmacy', city: 'Demo City', limit: 100000, approved: 1 },
  { phone: '9000000002', store: 'Sunrise Medicals', city: 'Demo City', limit: 50000, approved: 1 },
  { phone: '9000000003', store: 'Wellness Chemists', city: 'Sample Town', limit: 75000, approved: 1 },
  { phone: '9000000004', store: 'New Life Pharma (pending)', city: 'Sample Town', limit: 0, approved: 0 },
];

const seed = db.transaction(() => {
  db.exec('DELETE FROM order_items; DELETE FROM invoices; DELETE FROM orders; DELETE FROM sessions; DELETE FROM admin_sessions; DELETE FROM schemes; DELETE FROM products; DELETE FROM users;');

  db.prepare(
    `INSERT INTO users (phone, store_name, is_approved, role, password_hash, city)
     VALUES (?, 'Pharma B2B Admin', 1, 'admin', ?, 'Demo City')`
  ).run(ADMIN_PHONE, bcrypt.hashSync(ADMIN_PASSWORD, 10));

  const addUser = db.prepare(
    `INSERT INTO users (phone, store_name, is_approved, role, credit_limit, city, user_type, address)
     VALUES (?, ?, ?, 'client', ?, ?, 'Retail Pharmacy', '1 Demo Road, ' || ?)`
  );
  for (const c of CUSTOMERS) addUser.run(c.phone, c.store, c.approved, c.limit, c.city, c.city);

  const addProduct = db.prepare(
    `INSERT INTO products (name, company, category, body_system, packing, price, price_ptr, mrp, stock, hsn, gst_percent)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, '3004', 12)`
  );
  MEDICINES.forEach(([name, category, system, packing, ptr, mrp], i) => {
    addProduct.run(name, MAKERS[i % MAKERS.length], category, system, packing, mrp, ptr, mrp, 200 + ((i * 37) % 300));
  });

  const addScheme = db.prepare(
    `INSERT INTO schemes (title, description, code, scheme_type, discount_percent, flat_discount,
       min_order_value, max_discount, start_date, end_date, is_active, usage_limit, per_user_limit)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, '2026-01-01', '2030-12-31', 1, ?, ?)`
  );
  addScheme.run('Welcome offer', '5% off your first order', 'WELCOME5', 'Discount', 5, null, 2500, 500, 0, 1);
  addScheme.run('Bulk order', 'Flat ₹300 off orders above ₹10,000', 'BULK300', 'Flat', null, 300, 10000, null, 100, 3);
});

seed();
console.log(`Seeded ${MEDICINES.length} products, ${CUSTOMERS.length} customers and 2 schemes.`);
console.log(`Admin login: phone ${ADMIN_PHONE} / password ${process.env.ADMIN_PASSWORD ? '(from ADMIN_PASSWORD)' : 'demo1234'}`);
