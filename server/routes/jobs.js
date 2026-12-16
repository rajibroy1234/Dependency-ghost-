const express = require('express');
const multer = require('multer');
const crypto = require('node:crypto');
const { inspect } = require('../services/pdfInspector');
const { ordered, position } = require('../store/scheduler');
module.exports = ({ vault, hub, config, auth }) => {
  const router = express.Router();
  const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxFileBytes, files: 1 } }).single('file');
  let pendingBytes = 0;
  const reserveUploadMemory = (req, res, next) => {
    if (vault.bytes + pendingBytes + config.maxFileBytes > vault.limitBytes) return res.status(503).json({ error: 'Queue busy: temporary memory is full. Please try again shortly.' });
    pendingBytes += config.maxFileBytes;
    let released = false;
    const release = () => { if (!released) { released = true; pendingBytes = Math.max(0, pendingBytes - config.maxFileBytes); } };
    res.on('finish', release); res.on('close', release); req.on('aborted', release); next();
  };
  const publicJob = (job) => ({ id: job.id, ticket: job.ticket, name: job.originalName, pages: job.pages, copies: job.copies, mode: job.mode, duplex: job.duplex, price: job.price, createdAt: job.createdAt, expiresAt: job.expiresAt, position: position(vault.jobs.values(), job.id), state: job.state });
  const customerJob = job => ({ id:job.id, ticket:job.ticket, pages:job.pages, price:job.price, position:position(vault.jobs.values(),job.id), expiresAt:job.expiresAt, state:job.state });
  const snapshot = () => ordered(vault.jobs.values()).map(j => publicJob(j));
  const update = (job, event = 'update') => { hub.emitJob(job.id, event, customerJob(job)); hub.emitShop(config.shopId, 'queue', snapshot()); };
  router.post('/', reserveUploadMemory, (req, res, next) => upload(req, res, e => e ? next(e) : next()), async (req, res, next) => {
    try {
      if (!req.file) return res.status(400).json({ error: 'Choose a file to upload.' });
      const { mime, pages } = await inspect(req.file.buffer);
      if (pages < 1 || pages > 1000) { req.file.buffer.fill(0); return res.status(400).json({ error: 'The document page count must be between 1 and 1,000.' }); }
      const copies = Math.max(1, Math.min(20, parseInt(req.body.copies || '1', 10) || 1));
      const mode = req.body.mode === 'color' ? 'color' : 'bw';
      const duplex = req.body.duplex === 'true';
      const rate = mode === 'color' ? config.rates.color : config.rates.bw;
      const price = Math.round((duplex ? Math.ceil(pages / 2) * config.rates.duplex : pages * rate) * copies * 100) / 100;
      const safeName = (req.file.originalname || 'document').replace(/[\r\n"\\]/g, '_').slice(0, 160);
      const job = vault.add({ buffer: req.file.buffer, mime, pages, copies, mode, duplex, price, originalName: safeName });
      if (!job) { req.file.buffer.fill(0); return res.status(503).json({ error: 'Queue busy: temporary memory is full. Please try again shortly.' }); }
      update(job, 'created'); res.status(201).json({ ...customerJob(job), cancelToken: job.cancelToken });
    } catch (e) { if (req.file?.buffer && ![...vault.jobs.values()].some(job => job.buffer === req.file.buffer)) req.file.buffer.fill(0); next(e); }
  });
  router.get('/:id', (req, res) => { const j = vault.jobs.get(req.params.id); if (!j) return res.status(404).json({ error: 'This file has expired or was wiped.' }); res.json(customerJob(j)); });
  router.delete('/:id', (req, res) => { const j = vault.jobs.get(req.params.id); if (!j) return res.status(404).json({ error: 'This file has expired or was wiped.' }); const token=String(req.get('x-cancel-token')||''); if(token.length!==j.cancelToken.length||!crypto.timingSafeEqual(Buffer.from(token),Buffer.from(j.cancelToken))) return res.status(403).json({error:'Cancellation permission is missing or invalid.'}); hub.emitJob(j.id, 'wiped', { id: j.id, reason: 'cancelled' }); vault.wipe(j.id); hub.emitShop(config.shopId, 'queue', snapshot()); res.json({ ok: true }); });
  router.get('/:id/file', (req, res) => {
    if (!auth(req)) return res.status(401).json({ error: 'Shopkeeper login required.' });
    const j = vault.jobs.get(req.params.id);
    if (!j || j.expiresAt <= Date.now()) return res.status(410).json({ error: 'File expired or wiped.' });
    const token = String(req.query.token || '');
    if (!token || token.length !== j.fileToken.length || !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(j.fileToken)) || j.fileUsed) return res.status(410).json({ error: 'This one-time print link has expired.' });
    j.fileUsed = true; j.state = 'printing'; update(j);
    res.set({ 'Content-Type': j.mime, 'Content-Disposition': `inline; filename="${encodeURIComponent(j.originalName)}"`, 'Cache-Control': 'no-store, no-cache, must-revalidate, private', Pragma: 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    res.end(j.buffer);
  });
  router.post('/:id/print-token', (req, res) => { if (!auth(req)) return res.status(401).json({ error: 'Shopkeeper login required.' }); const j = vault.jobs.get(req.params.id); if (!j) return res.status(410).json({ error: 'File expired or wiped.' }); if (j.fileUsed) return res.status(410).json({ error: 'This file was already streamed once. Mark done, then ask for another upload if needed.' }); res.json({ token: j.fileToken }); });
  router.post('/:id/done', (req, res) => { if (!auth(req)) return res.status(401).json({ error: 'Shopkeeper login required.' }); const j = vault.jobs.get(req.params.id); if (!j) return res.status(410).json({ error: 'File expired or wiped.' }); hub.emitJob(j.id, 'wiped', { id: j.id, reason: 'done' }); vault.wipe(j.id); hub.emitShop(config.shopId, 'queue', snapshot()); res.json({ ok: true, wiped: true }); });
  router.get('/stream/job/:id', (req, res) => { const j = vault.jobs.get(req.params.id); if (!j) return res.status(404).json({ error: 'Job not found.' }); res.sse(); hub.job(j.id, res); res.write(`event: update\ndata: ${JSON.stringify(customerJob(j))}\n\n`); });
  router.get('/admin/stream/:shopId', (req, res) => { if (req.params.shopId !== config.shopId || !auth(req)) return res.status(401).json({ error: 'Shopkeeper login required.' }); res.sse(); hub.shop(config.shopId, res); res.write(`event: queue\ndata: ${JSON.stringify(snapshot())}\n\n`); });
  router.get('/admin/queue', (req, res) => { if (!auth(req)) return res.status(401).json({ error: 'Shopkeeper login required.' }); res.json(snapshot()); });
  return router;
};
