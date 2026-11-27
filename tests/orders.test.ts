import { beforeEach, describe, expect, it } from 'vitest';
import db from '@/lib/db';
import { createOrder, OrderError, priceLines, quoteOrder, MIN_ORDER_VALUE } from '@/lib/orders';
import { addScheme, addUser, resetDb } from './helpers';

beforeEach(resetDb);

const credit = (phone: string) =>
  (db.prepare('SELECT credit_balance FROM users WHERE phone = ?').get(phone) as { credit_balance: number }).credit_balance;

describe('priceLines', () => {
  it.each([
    [-40, 'negative'],
    [0, 'zero'],
    [1.5, 'fractional'],
    [10001, 'too large'],
    ['abc', 'non-numeric'],
  ])('rejects a %s quantity (%s)', (quantity: unknown, _label: string) => {
    expect(() => priceLines([{ id: 1, quantity }])).toThrow(OrderError);
  });

  it('rejects a cart that mixes positive and negative lines (the old exploit)', () => {
    expect(() => priceLines([{ id: 1, quantity: 30 }, { id: 2, quantity: -40 }])).toThrow(/whole number/);
  });

  it('rejects unknown products instead of silently skipping them', () => {
    expect(() => priceLines([{ id: 999, quantity: 1 }])).toThrow(/no longer exists/);
  });

  it('prices from the database (PTR first, then price) and merges duplicate lines', () => {
    const { lines, subtotal } = priceLines([
      { id: 1, quantity: 10 },
      { id: 1, quantity: 5 },
      { id: 2, quantity: 2 },
    ]);
    expect(lines).toEqual([
      { id: 1, quantity: 15, price: 100 },
      { id: 2, quantity: 2, price: 80 },
    ]);
    expect(subtotal).toBe(1660);
  });
});

describe('quoteOrder', () => {
  it('enforces the minimum order value', () => {
    expect(() => quoteOrder([{ id: 1, quantity: 24 }], null, '9000000001')).toThrow(`₹${MIN_ORDER_VALUE}`);
  });

  it('adds 12% GST on the subtotal', () => {
    const q = quoteOrder([{ id: 1, quantity: 30 }], null, '9000000001');
    expect(q).toMatchObject({ subtotal: 3000, discount: 0, gst: 360, total: 3360, schemeCode: null });
  });

  it('applies a percentage scheme capped by max_discount, before GST', () => {
    addScheme('SAVE10', { discount_percent: 10, max_discount: 200 });
    const q = quoteOrder([{ id: 1, quantity: 30 }], 'save10', '9000000001');
    expect(q).toMatchObject({ discount: 200, gst: 336, total: 3136, schemeCode: 'SAVE10' });
  });

  it('ignores expired or inactive schemes', () => {
    addScheme('OLD', { end_date: '2001-01-01' });
    expect(quoteOrder([{ id: 1, quantity: 30 }], 'OLD', '9000000001').schemeCode).toBeNull();
  });

  it('enforces a scheme global usage limit', () => {
    addScheme('ONCE', { usage_limit: 1, times_used: 1 });
    expect(() => quoteOrder([{ id: 1, quantity: 30 }], 'ONCE', '9000000001')).toThrow(/global usage limit/);
  });
});

describe('createOrder', () => {
  it('stores the order with server prices and adds the total to the customer credit', () => {
    const user = addUser('9000000001');
    const order = createOrder(user, { id: 'ORD-1', items: [{ id: 1, quantity: 30 }] });
    expect(order).toMatchObject({ id: 'ORD-1', total: 3360 });
    const items = db.prepare('SELECT product_id, quantity, price_at_time FROM order_items WHERE order_id = ?').all('ORD-1');
    expect(items).toEqual([{ product_id: 1, quantity: 30, price_at_time: 100 }]);
    expect(credit('9000000001')).toBe(3360);
  });

  it('only updates the ordering customer, even if another account has the same store name', () => {
    const user = addUser('9000000001', { store: 'City Pharma' });
    addUser('9000000002', { store: 'City Pharma' });
    createOrder(user, { items: [{ id: 1, quantity: 30 }] });
    expect(credit('9000000001')).toBe(3360);
    expect(credit('9000000002')).toBe(0);
  });

  it('refuses an order that would go over the credit limit', () => {
    const user = addUser('9000000001', { creditLimit: 5000, balance: 2000 });
    expect(() => createOrder(user, { items: [{ id: 1, quantity: 30 }] })).toThrow(/credit limit/);
    expect(db.prepare('SELECT COUNT(*) AS n FROM orders').get()).toEqual({ n: 0 });
  });

  it('enforces the per-user coupon limit and counts scheme usage', () => {
    addScheme('FIRST', { per_user_limit: 1 });
    const user = addUser('9000000001');
    createOrder(user, { items: [{ id: 1, quantity: 30 }], scheme_code: 'FIRST' });
    expect(db.prepare("SELECT times_used FROM schemes WHERE code = 'FIRST'").get()).toEqual({ times_used: 1 });
    expect(() => createOrder(user, { items: [{ id: 1, quantity: 30 }], scheme_code: 'FIRST' })).toThrow(/usage limit/);
  });

  it('generates an ID when the client sends an unsafe one, and rejects duplicates', () => {
    const user = addUser('9000000001');
    const generated = createOrder(user, { id: '<script>', items: [{ id: 1, quantity: 30 }] });
    expect(generated.id).toMatch(/^ORD-\d+-[A-Z0-9]+$/);
    createOrder(user, { id: 'ORD-DUP', items: [{ id: 1, quantity: 30 }] });
    expect(() => createOrder(user, { id: 'ORD-DUP', items: [{ id: 1, quantity: 30 }] })).toThrow(/Duplicate/);
  });
});
