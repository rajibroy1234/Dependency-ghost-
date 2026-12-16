const crypto = require('node:crypto');
const { normalizeUpiId, normalizeQrFallbackData } = require('../services/payment');

function slugBase(name) {
  return name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 28) || 'shop';
}
function hashPin(pin, salt = crypto.randomBytes(16).toString('hex')) {
  return { salt, hash: crypto.scryptSync(pin, salt, 64).toString('hex') };
}
function verifyPin(pin, salt, expected) {
  const actual = crypto.scryptSync(pin, salt, 64);
  const wanted = Buffer.from(expected, 'hex');
  return actual.length === wanted.length && crypto.timingSafeEqual(actual, wanted);
}

class ShopStore {
  constructor(config) {
    this.config = config;
    this.memory = new Map();
    this.pool = null;
    this.persistent = Boolean(process.env.DATABASE_URL);
    if (this.persistent) {
      const { Pool } = require('pg');
      this.pool = new Pool({
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.DATABASE_SSL === 'false' ? false : { rejectUnauthorized: false },
        max: 5,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000
      });
    }
  }

  async init() {
    if (this.pool) {
      await this.pool.query('CREATE SCHEMA IF NOT EXISTS printdrop');
      await this.pool.query(`CREATE TABLE IF NOT EXISTS printdrop.shops (
        shop_id TEXT PRIMARY KEY,
        shop_name TEXT NOT NULL,
        pin_salt TEXT NOT NULL,
        pin_hash TEXT NOT NULL,
        rates JSONB NOT NULL DEFAULT '{"bw":3,"color":10,"duplex":1}'::jsonb,
        upi_id TEXT,
        qr_fallback_data TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )`);
      await this.pool.query('ALTER TABLE printdrop.shops ADD COLUMN IF NOT EXISTS upi_id TEXT');
      await this.pool.query('ALTER TABLE printdrop.shops ADD COLUMN IF NOT EXISTS qr_fallback_data TEXT');
      await this.pool.query('CREATE INDEX IF NOT EXISTS printdrop_shops_created_at_idx ON printdrop.shops (created_at)');
    }
    const existing = await this.get(this.config.shopId);
    if (!existing) await this.createSeed(this.config.shopId, this.config.shopName, this.config.adminPin, this.config.rates);
  }

  async createSeed(shopId, name, pin, rates) {
    const { salt, hash } = hashPin(pin);
    const row = { shopId, name, salt, hash, rates: { ...rates }, createdAt: new Date().toISOString() };
    if (this.pool) {
      await this.pool.query(`INSERT INTO printdrop.shops (shop_id, shop_name, pin_salt, pin_hash, rates)
        VALUES ($1,$2,$3,$4,$5::jsonb) ON CONFLICT (shop_id) DO NOTHING`, [shopId, name, salt, hash, JSON.stringify(rates)]);
    } else this.memory.set(shopId, row);
  }

  async get(shopId) {
    if (this.pool) {
      const { rows } = await this.pool.query('SELECT shop_id, shop_name, pin_salt, pin_hash, rates, upi_id, qr_fallback_data, created_at FROM printdrop.shops WHERE shop_id=$1', [shopId]);
      return rows[0] ? { shopId: rows[0].shop_id, name: rows[0].shop_name, salt: rows[0].pin_salt, hash: rows[0].pin_hash, rates: rows[0].rates, upiId: rows[0].upi_id, qrFallbackData: rows[0].qr_fallback_data, createdAt: rows[0].created_at } : null;
    }
    return this.memory.get(shopId) || null;
  }

  async register(name, pin, payment = {}) {
    const trimmed = String(name || '').trim();
    if (trimmed.length < 2 || trimmed.length > 80) throw Object.assign(new Error('Shop name must be 2–80 characters.'), { status: 400 });
    if (!/^\d{6,12}$/.test(String(pin || ''))) throw Object.assign(new Error('PIN must contain 6–12 digits.'), { status: 400 });
    const upiId = normalizeUpiId(payment.upiId);
    const qrFallbackData = normalizeQrFallbackData(payment.qrFallbackData);
    if (!this.persistent) throw Object.assign(new Error('Shop registration is temporarily unavailable until the database is connected.'), { status: 503 });
    const base = slugBase(trimmed);
    for (let attempt = 0; attempt < 5; attempt++) {
      const shopId = `${base}-${crypto.randomBytes(3).toString('hex')}`;
      const { salt, hash } = hashPin(String(pin));
      try {
        const { rows } = await this.pool.query(`INSERT INTO printdrop.shops (shop_id, shop_name, pin_salt, pin_hash, rates, upi_id, qr_fallback_data)
          VALUES ($1,$2,$3,$4,$5::jsonb,$6,$7) RETURNING shop_id, shop_name, rates, upi_id, qr_fallback_data, created_at`, [shopId, trimmed, salt, hash, JSON.stringify(this.config.rates), upiId, qrFallbackData]);
        const row = rows[0];
        return { shopId: row.shop_id, name: row.shop_name, rates: row.rates, upiId: row.upi_id, qrFallbackData: row.qr_fallback_data, createdAt: row.created_at };
      } catch (error) {
        if (error.code !== '23505') throw error;
      }
    }
    throw Object.assign(new Error('Could not create a unique shop link. Please try again.'), { status: 503 });
  }

  async authenticate(shopId, pin) {
    const identifier = String(shopId || '').trim();
    const secret = String(pin || '');
    if (!identifier || !/^\d{6,12}$/.test(secret)) return null;

    // Shop IDs are unique. If the user enters a shop name instead, check all
    // exact case-insensitive name matches and accept only a unique PIN match.
    const byId = await this.get(identifier);
    if (byId) return verifyPin(secret, byId.salt, byId.hash) ? byId : null;

    let candidates;
    if (this.pool) {
      const { rows } = await this.pool.query(
        'SELECT shop_id, shop_name, pin_salt, pin_hash, rates, created_at FROM printdrop.shops WHERE LOWER(shop_name)=LOWER($1)',
        [identifier]
      );
      candidates = rows.map(row => ({ shopId: row.shop_id, name: row.shop_name, salt: row.pin_salt, hash: row.pin_hash, rates: row.rates, createdAt: row.created_at }));
    } else {
      candidates = [...this.memory.values()].filter(shop => shop.name.toLowerCase() === identifier.toLowerCase());
    }
    const matches = candidates.filter(shop => verifyPin(secret, shop.salt, shop.hash));
    return matches.length === 1 ? matches[0] : null;
  }

  async setRates(shopId, rates) {
    const current = await this.get(shopId);
    if (!current) return null;
    const next = { ...current.rates };
    for (const key of ['bw', 'color', 'duplex']) {
      const value = Number(rates[key]);
      if (Number.isFinite(value) && value >= 0 && value <= 10000) next[key] = value;
    }
    if (this.pool) {
      await this.pool.query('UPDATE printdrop.shops SET rates=$2::jsonb WHERE shop_id=$1', [shopId, JSON.stringify(next)]);
    } else current.rates = next;
    return next;
  }

  async setPayment(shopId, payment = {}) {
    const current = await this.get(shopId);
    if (!current) return null;
    const upiId = normalizeUpiId(payment.upiId);
    const qrFallbackData = normalizeQrFallbackData(payment.qrFallbackData);
    if (this.pool) {
      await this.pool.query('UPDATE printdrop.shops SET upi_id=$2, qr_fallback_data=$3 WHERE shop_id=$1', [shopId, upiId, qrFallbackData]);
    } else {
      current.upiId = upiId;
      current.qrFallbackData = qrFallbackData;
    }
    return { upiId, qrFallbackData };
  }

  async close() { if (this.pool) await this.pool.end(); }
}

module.exports = ShopStore;
module.exports.hashPin = hashPin;
module.exports.verifyPin = verifyPin;
