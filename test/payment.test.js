const test = require('node:test');
const assert = require('node:assert/strict');
const express = require('express');
const ShopStore = require('../server/store/shopStore');
const config = require('../server/config');
const { buildUpiIntent, normalizeQrFallbackData } = require('../server/services/payment');
const RamVault = require('../server/store/ramVault');
const jobsRoutes = require('../server/routes/jobs');
const shopRoutes = require('../server/routes/shop');
const PNG = 'data:image/png;base64,iVBORw0KGgo=';

test('UPI intent uses correctly encoded payee, exact paise amount, INR and ticket note', () => {
  const intent = buildUpiIntent({ upiId: 'merchant.name@bank', shopName: 'Raju & Sons', amount: 12.5, token: 42 });
  assert.match(intent, /^upi:\/\/pay\?/);
  const query = new URL(intent).searchParams;
  assert.equal(query.get('pa'), 'merchant.name@bank');
  assert.equal(query.get('pn'), 'Raju & Sons');
  assert.equal(query.get('am'), '12.50');
  assert.equal(query.get('cu'), 'INR');
  assert.equal(query.get('tn'), 'PrintToken42');
  assert.equal(buildUpiIntent({ upiId: '', shopName: 'Shop', amount: 2, token: 1 }), null);
  assert.throws(() => buildUpiIntent({ upiId: 'not-an-upi-id', shopName: 'Shop', amount: 2, token: 1 }), /valid UPI ID/);
  assert.throws(() => buildUpiIntent({ upiId: 'name@bank', shopName: 'Shop', amount: NaN, token: 1 }), /amount is invalid/);
});

test('QR fallback validation accepts image data and rejects malformed, oversized, or non-image content', () => {
  assert.equal(normalizeQrFallbackData(PNG), PNG);
  assert.equal(normalizeQrFallbackData(''), null);
  assert.throws(() => normalizeQrFallbackData('data:image/png;base64,abc'), /valid JPG or PNG/);
  assert.throws(() => normalizeQrFallbackData('x'.repeat(110000)), /too large/);
  assert.throws(() => normalizeQrFallbackData('data:image/png;base64,SGVsbG8='), /not a valid JPG or PNG/);
});

test('payment profile updates persist per shop and reject invalid UPI IDs', async () => {
  const store = new ShopStore(config);
  const one = ShopStore.hashPin('123456');
  const two = ShopStore.hashPin('654321');
  store.memory.set('alpha', { shopId: 'alpha', name: 'Alpha', ...one, rates: { bw: 2, color: 8, duplex: 1 } });
  store.memory.set('beta', { shopId: 'beta', name: 'Beta', ...two, rates: { bw: 2, color: 8, duplex: 1 } });
  const saved = await store.setPayment('alpha', { upiId: 'alpha@bank', qrFallbackData: PNG });
  assert.deepEqual(saved, { upiId: 'alpha@bank', qrFallbackData: PNG });
  assert.equal((await store.get('alpha')).upiId, 'alpha@bank');
  assert.equal((await store.get('alpha')).qrFallbackData, PNG);
  assert.equal((await store.get('beta')).upiId, undefined);
  await assert.rejects(store.setPayment('alpha', { upiId: 'bad', qrFallbackData: '' }), /valid UPI ID/);
});

test('authenticated payment profile API loads, saves and isolates shop settings', async t => {
  const store = new ShopStore(config);
  for (const shopId of ['alpha', 'beta']) {
    const pin = ShopStore.hashPin('123456');
    store.memory.set(shopId, { shopId, name: shopId, ...pin, rates: { bw: 2, color: 8, duplex: 1 } });
  }
  const app = express(); app.use(express.json());
  app.use('/api/shop', shopRoutes({ shops: store, auth: (_req, id) => id === 'alpha', sessionTtlMs: 60000, sessionSecret: 'test' }));
  const server = app.listen(0); t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  let response = await fetch(`${base}/api/shop/alpha/payment`);
  assert.equal(response.status, 200); assert.deepEqual(await response.json(), { upiId: '', qrFallbackData: '' });
  response = await fetch(`${base}/api/shop/alpha/payment`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ upiId: 'alpha@bank', qrFallbackData: PNG }) });
  assert.equal(response.status, 200); assert.deepEqual(await response.json(), { ok: true, hasUpiId: true, hasQrFallback: true });
  assert.equal((await store.get('alpha')).upiId, 'alpha@bank');
  response = await fetch(`${base}/api/shop/beta/payment`); assert.equal(response.status, 401);
  response = await fetch(`${base}/api/shop/alpha/payment`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ upiId: 'bad', qrFallbackData: '' }) });
  assert.equal(response.status, 400);
});

test('customer upload returns amount-specific UPI QR and fallback, payment report notifies queue once and is shop-isolated', async t => {
  const vault = new RamVault(10 * 1024 * 1024, 600000);
  const notifications = [];
  const hub = { emitJob: (id, event, payload) => notifications.push({ kind: 'job', id, event, payload }), emitShop: (id, event, payload) => notifications.push({ kind: 'shop', id, event, payload }) };
  const shops = { get: async id => ['alpha', 'beta'].includes(id) ? { shopId: id, name: `${id} print`, rates: { bw: 2, color: 10, duplex: 3 }, upiId: `${id}@bank`, qrFallbackData: PNG } : null };
  const app = express(); app.use(express.json());
  app.use('/api/shops', jobsRoutes({ vault, hub, config: { ...config, maxFileBytes: 2 * 1024 * 1024 }, shops, auth: () => true }));
  const server = app.listen(0); t.after(() => server.close());
  const base = `http://127.0.0.1:${server.address().port}`;
  async function upload(shopId) {
    const form = new FormData(); form.append('file', new Blob([Buffer.from([137,80,78,71,13,10,26,10,1,2,3])], { type: 'image/png' }), 'receipt.png');
    const response = await fetch(`${base}/api/shops/${shopId}/jobs`, { method: 'POST', body: form });
    assert.equal(response.status, 201); return response.json();
  }
  const [job, other] = await Promise.all([upload('alpha'), upload('beta')]);
  assert.equal(job.upiId, 'alpha@bank'); assert.equal(job.qrFallbackData, PNG);
  assert.match(job.upiIntentUrl, /^upi:\/\/pay\?/); assert.ok(job.paymentQrData.startsWith('data:image/png;base64,'));
  assert.equal(new URL(job.upiIntentUrl).searchParams.get('am'), Number(job.price).toFixed(2));
  assert.equal(job.paymentClaimed, false);
  let response = await fetch(`${base}/api/shops/alpha/jobs/${job.id}/mark-paid`, { method: 'POST' });
  assert.equal(response.status, 200); assert.deepEqual(await response.json(), { ok: true, paymentClaimed: true });
  const firstNotificationCount = notifications.length; assert.ok(firstNotificationCount > 0);
  assert.equal(notifications.at(-1).kind, 'shop'); assert.equal(notifications.at(-1).id, 'alpha');
  assert.equal(notifications.at(-1).payload.find(item => item.id === job.id).paymentClaimed, true);
  response = await fetch(`${base}/api/shops/alpha/jobs/${job.id}/mark-paid`, { method: 'POST' });
  assert.equal(response.status, 200); assert.equal(notifications.length, firstNotificationCount);
  response = await fetch(`${base}/api/shops/alpha/jobs/${other.id}/mark-paid`, { method: 'POST' });
  assert.equal(response.status, 410); assert.equal(vault.jobs.get(other.id).paymentClaimed, false);
});
