const express = require('express');
const crypto = require('node:crypto');
module.exports = ({ config, auth, sessions }) => {
  const r = express.Router();
  r.get('/:shopId', (req, res) => { if (req.params.shopId !== config.shopId) return res.status(404).json({ error: 'Shop not found.' }); res.json({ id: config.shopId, name: config.shopName, rates: config.rates }); });
  r.post('/login', (req, res) => {
    const pin = String(req.body.pin || ''); const a = Buffer.from(pin); const b = Buffer.from(config.adminPin);
    if (a.length !== b.length || !crypto.timingSafeEqual(a,b)) return res.status(401).json({ error: 'That PIN did not match.' });
    const token = crypto.randomBytes(32).toString('hex'); const ttl = 12 * 60 * 60 * 1000; for (const [key, expiry] of sessions) if (expiry <= Date.now()) sessions.delete(key); if (sessions.size >= 500) sessions.delete(sessions.keys().next().value); sessions.set(token, Date.now() + ttl); res.cookie('printdrop_session', token, { httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', maxAge: ttl, path: '/' }); res.json({ token, shopId: config.shopId });
  });
  r.post('/logout', (req,res) => { const token = String((req.get('authorization') || '').replace(/^Bearer\s+/i,'') || (req.headers.cookie || '').split(';').map(v=>v.trim()).find(v=>v.startsWith('printdrop_session='))?.slice('printdrop_session='.length) || ''); sessions.delete(decodeURIComponent(token)); res.clearCookie('printdrop_session', { httpOnly:true, sameSite:'strict', secure:process.env.NODE_ENV==='production', path:'/' }); res.json({ ok:true }); });
  r.post('/rates', (req, res) => { if (!auth(req)) return res.status(401).json({ error: 'Shopkeeper login required.' }); for (const key of ['bw','color','duplex']) if (Number.isFinite(Number(req.body[key])) && Number(req.body[key]) >= 0 && Number(req.body[key]) <= 10000) config.rates[key] = Number(req.body[key]); res.json({ rates: config.rates }); });
  return r;
};
