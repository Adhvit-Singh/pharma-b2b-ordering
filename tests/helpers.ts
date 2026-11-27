import db from '@/lib/db';

/** Wipe all rows so every test starts from the same small fixture. */
export function resetDb() {
  db.exec(`
    DELETE FROM order_items; DELETE FROM invoices; DELETE FROM orders;
    DELETE FROM sessions; DELETE FROM admin_sessions; DELETE FROM schemes;
    DELETE FROM products; DELETE FROM users;
  `);
  db.prepare(
    `INSERT INTO products (id, name, company, category, price, price_ptr, stock)
     VALUES (1, 'Paracetamol 500', 'DemoPharma', 'General', 120, 100, 500),
            (2, 'Amoxicillin 250', 'DemoPharma', 'Antibiotic', 80, NULL, 500)`
  ).run();
}

export function addUser(phone: string, opts: { store?: string; creditLimit?: number; balance?: number; approved?: boolean } = {}) {
  db.prepare(
    `INSERT INTO users (phone, store_name, is_approved, role, credit_limit, credit_balance)
     VALUES (?, ?, ?, 'client', ?, ?)`
  ).run(phone, opts.store ?? `Store ${phone}`, opts.approved === false ? 0 : 1, opts.creditLimit ?? 0, opts.balance ?? 0);
  db.prepare('INSERT INTO sessions (id, user_phone) VALUES (?, ?)').run(`sess-${phone}`, phone);
  return { phone, store_name: opts.store ?? `Store ${phone}` };
}

export function addScheme(code: string, fields: Record<string, unknown> = {}) {
  const row = {
    title: code, code, scheme_type: 'Discount', discount_percent: 10, flat_discount: null,
    min_order_value: 0, max_discount: null, start_date: '2000-01-01', end_date: '2999-12-31',
    is_active: 1, usage_limit: 0, per_user_limit: 0, times_used: 0, ...fields,
  };
  db.prepare(
    `INSERT INTO schemes (title, code, scheme_type, discount_percent, flat_discount, min_order_value,
       max_discount, start_date, end_date, is_active, usage_limit, per_user_limit, times_used)
     VALUES (@title, @code, @scheme_type, @discount_percent, @flat_discount, @min_order_value,
       @max_discount, @start_date, @end_date, @is_active, @usage_limit, @per_user_limit, @times_used)`
  ).run(row);
}

export const authed = (url: string, phone: string, init: RequestInit = {}) =>
  new Request(url, { ...init, headers: { ...(init.headers || {}), Authorization: `Bearer sess-${phone}` } });
