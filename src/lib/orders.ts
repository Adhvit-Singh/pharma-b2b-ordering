import db from './db';

/** Pricing rules shared by order creation and the invoice. */
export const MIN_ORDER_VALUE = 2500;
export const GST_RATE = 0.12;
export const MAX_QTY_PER_LINE = 10000;

const ORDER_ID_RE = /^[A-Za-z0-9_-]{1,40}$/;

export class OrderError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export interface OrderLineInput {
  id: unknown;
  quantity: unknown;
}

export interface PricedLine {
  id: number;
  quantity: number;
  price: number;
}

export interface OrderQuote {
  lines: PricedLine[];
  subtotal: number;
  discount: number;
  gst: number;
  total: number;
  schemeCode: string | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Validate the cart and price it from the database. Never trusts client
 * prices or totals. Rejects non-positive / fractional / huge quantities and
 * unknown products (instead of silently skipping them).
 */
export function priceLines(items: OrderLineInput[]): { lines: PricedLine[]; subtotal: number } {
  if (!Array.isArray(items) || items.length === 0) {
    throw new OrderError('Order must contain at least one item.');
  }

  // Merge duplicate product lines so each product appears once.
  const qtyById = new Map<number, number>();
  for (const raw of items) {
    const id = Number(raw?.id);
    const qty = Number(raw?.quantity);
    if (!Number.isInteger(id) || id <= 0) throw new OrderError('Invalid product in order.');
    if (!Number.isInteger(qty) || qty <= 0 || qty > MAX_QTY_PER_LINE) {
      throw new OrderError(`Quantity must be a whole number between 1 and ${MAX_QTY_PER_LINE}.`);
    }
    qtyById.set(id, (qtyById.get(id) || 0) + qty);
  }

  const getProduct = db.prepare('SELECT id, price, price_ptr FROM products WHERE id = ?');
  const lines: PricedLine[] = [];
  let subtotal = 0;
  for (const [id, quantity] of qtyById) {
    const product = getProduct.get(id) as { id: number; price: number; price_ptr: number | null } | undefined;
    if (!product) throw new OrderError(`Product ${id} no longer exists. Please refresh your catalog.`);
    const price = product.price_ptr || product.price || 0;
    if (price <= 0) throw new OrderError(`Product ${id} has no price set.`);
    lines.push({ id, quantity, price });
    subtotal += price * quantity;
  }
  return { lines, subtotal: round2(subtotal) };
}

/** Discount for an active scheme, or 0 (and null code) if it doesn't apply. */
export function schemeDiscount(code: unknown, subtotal: number, userPhone: string): { discount: number; schemeCode: string | null } {
  if (!code || typeof code !== 'string') return { discount: 0, schemeCode: null };
  const today = new Date().toISOString().split('T')[0];
  const scheme = db
    .prepare('SELECT * FROM schemes WHERE code = ? AND is_active = 1 AND start_date <= ? AND end_date >= ?')
    .get(code.toUpperCase(), today, today) as any;
  if (!scheme) return { discount: 0, schemeCode: null };
  if (scheme.min_order_value > 0 && subtotal < scheme.min_order_value) return { discount: 0, schemeCode: null };
  if (scheme.usage_limit > 0 && scheme.times_used >= scheme.usage_limit) {
    throw new OrderError('This scheme code has reached its global usage limit.');
  }
  if (scheme.per_user_limit > 0) {
    const used = db
      .prepare('SELECT COUNT(*) AS count FROM orders WHERE user_phone = ? AND scheme_code = ?')
      .get(userPhone, scheme.code) as { count: number };
    if (used.count >= scheme.per_user_limit) {
      throw new OrderError(`Coupon usage limit reached for this user (${scheme.per_user_limit} max).`);
    }
  }

  let discount = 0;
  if (scheme.scheme_type === 'Discount' && scheme.discount_percent) {
    discount = (subtotal * scheme.discount_percent) / 100;
    if (scheme.max_discount) discount = Math.min(discount, scheme.max_discount);
  } else if (scheme.scheme_type === 'Flat' && scheme.flat_discount) {
    discount = Math.min(scheme.flat_discount, subtotal);
  }
  return { discount: round2(discount), schemeCode: scheme.code };
}

/** Full server-side quote: lines, minimum order, scheme, GST. */
export function quoteOrder(items: OrderLineInput[], schemeCode: unknown, userPhone: string): OrderQuote {
  const { lines, subtotal } = priceLines(items);
  if (subtotal < MIN_ORDER_VALUE) {
    throw new OrderError(`Minimum order value is ₹${MIN_ORDER_VALUE}.`);
  }
  const { discount, schemeCode: code } = schemeDiscount(schemeCode, subtotal, userPhone);
  const taxable = subtotal - discount;
  const gst = round2(taxable * GST_RATE);
  return { lines, subtotal, discount, gst, total: round2(taxable + gst), schemeCode: code };
}

export interface CreateOrderInput {
  id?: unknown;
  date?: unknown;
  items: OrderLineInput[];
  scheme_code?: unknown;
}

/**
 * Create an order for an approved user inside one transaction:
 * price it, enforce the credit limit, insert order + lines, add to the
 * user's credit balance and count the scheme use.
 */
export function createOrder(user: { phone: string; store_name: string }, input: CreateOrderInput) {
  const id = typeof input.id === 'string' && ORDER_ID_RE.test(input.id)
    ? input.id
    : `ORD-${Date.now()}-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const date = typeof input.date === 'string' && input.date.length <= 40
    ? input.date
    : new Date().toISOString().split('T')[0];

  const run = db.transaction(() => {
    const quote = quoteOrder(input.items, input.scheme_code, user.phone);

    const credit = db
      .prepare('SELECT credit_balance, credit_limit FROM users WHERE phone = ?')
      .get(user.phone) as { credit_balance: number; credit_limit: number };
    if (credit.credit_limit > 0 && credit.credit_balance + quote.total > credit.credit_limit) {
      throw new OrderError(
        `This order would exceed your credit limit of ₹${credit.credit_limit}. Please clear pending dues first.`
      );
    }

    if (db.prepare('SELECT 1 FROM orders WHERE id = ?').get(id)) {
      throw new OrderError('Duplicate order ID. Please try again.', 409);
    }

    db.prepare(`
      INSERT INTO orders (id, user_phone, store_name, status, total, date, scheme_code)
      VALUES (?, ?, ?, 'Placed', ?, ?, ?)
    `).run(id, user.phone, user.store_name, quote.total, date, quote.schemeCode);

    const insertLine = db.prepare(
      'INSERT INTO order_items (order_id, product_id, quantity, price_at_time) VALUES (?, ?, ?, ?)'
    );
    for (const line of quote.lines) insertLine.run(id, line.id, line.quantity, line.price);

    db.prepare('UPDATE users SET credit_balance = credit_balance + ? WHERE phone = ?').run(quote.total, user.phone);
    if (quote.schemeCode) {
      db.prepare('UPDATE schemes SET times_used = times_used + 1 WHERE code = ?').run(quote.schemeCode);
    }
    return quote;
  });

  return { id, date, ...run() };
}
