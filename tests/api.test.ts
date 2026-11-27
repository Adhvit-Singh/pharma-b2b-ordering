import { beforeEach, describe, expect, it } from 'vitest';
import { GET as getInvoice } from '@/app/api/invoice/route';
import { POST as uploadImage } from '@/app/api/product-image/route';
import { POST as dataPost } from '@/app/api/data/route';
import { POST as verify } from '@/app/api/auth/verify/route';
import { createOrder } from '@/lib/orders';
import { addUser, authed, resetDb } from './helpers';

beforeEach(resetDb);

const BASE = 'http://localhost';

describe('POST /api/data (create order)', () => {
  it('rejects the negative-quantity exploit with a 400', async () => {
    addUser('9000000001');
    const res = await dataPost(authed(`${BASE}/api/data`, '9000000001', {
      method: 'POST',
      body: JSON.stringify({
        collection: 'orders', action: 'create',
        item: { id: 'ORD-NEG', items: [{ id: 1, quantity: 30 }, { id: 2, quantity: -40 }] },
      }),
    }));
    expect(res.status).toBe(400);
  });

  it('returns the server-computed order', async () => {
    addUser('9000000001');
    const res = await dataPost(authed(`${BASE}/api/data`, '9000000001', {
      method: 'POST',
      body: JSON.stringify({ collection: 'orders', action: 'create', item: { id: 'ORD-OK', total: 1, items: [{ id: 1, quantity: 30 }] } }),
    }));
    expect(res.status).toBe(200);
    expect((await res.json()).order).toMatchObject({ id: 'ORD-OK', total: 3360 });
  });

  it('requires a logged-in customer', async () => {
    const res = await dataPost(new Request(`${BASE}/api/data`, {
      method: 'POST',
      body: JSON.stringify({ collection: 'orders', action: 'create', item: { items: [{ id: 1, quantity: 30 }] } }),
    }));
    expect(res.status).toBe(401);
  });
});

describe('GET /api/invoice', () => {
  it('requires login', async () => {
    const res = await getInvoice(new Request(`${BASE}/api/invoice?id=ORD-1`));
    expect(res.status).toBe(401);
  });

  it("does not show another customer's invoice", async () => {
    createOrder(addUser('9000000001'), { id: 'ORD-1', items: [{ id: 1, quantity: 30 }] });
    addUser('9000000002');
    const res = await getInvoice(authed(`${BASE}/api/invoice?id=ORD-1`, '9000000002'));
    expect(res.status).toBe(404);
  });

  it('renders the owner\'s invoice with 12% GST and escapes store names', async () => {
    const user = addUser('9000000001', { store: '<img src=x onerror=alert(1)>' });
    createOrder(user, { id: 'ORD-1', items: [{ id: 1, quantity: 30 }] });
    const res = await getInvoice(authed(`${BASE}/api/invoice?id=ORD-1`, '9000000001'));
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('GST (12%)');
    expect(html).toContain('₹3360.00');
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;');
    expect(html).not.toContain('<img src=x');
  });
});

describe('POST /api/product-image', () => {
  it('is admin-only', async () => {
    const form = new FormData();
    form.append('file', new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'x.png', { type: 'image/png' }));
    form.append('productId', '1');
    const res = await uploadImage(new Request(`${BASE}/api/product-image`, { method: 'POST', body: form }));
    expect(res.status).toBe(403);
  });
});

describe('POST /api/auth/verify', () => {
  it('rejects requests without a Firebase token', async () => {
    const res = await verify(new Request(`${BASE}/api/auth/verify`, { method: 'POST', body: JSON.stringify({}) }));
    expect(res.status).toBe(400);
  });
});
