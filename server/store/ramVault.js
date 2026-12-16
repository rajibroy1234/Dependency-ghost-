const crypto = require('node:crypto');
class RamVault {
  constructor(limitBytes, ttlMs) { this.limitBytes = limitBytes; this.ttlMs = ttlMs; this.jobs = new Map(); this.bytes = 0; this.nextTicket = 1; }
  add(data) {
    if (this.bytes + data.buffer.length > this.limitBytes) return null;
    const id = crypto.randomBytes(12).toString('hex');
    const now = Date.now();
    const ticket = this.nextTicket++;
    const job = { id, ticket, shopId: data.shopId, buffer: data.buffer, mime: data.mime, originalName: data.originalName, pages: data.pages, copies: data.copies, mode: data.mode, duplex: data.duplex, price: data.price, createdAt: now, expiresAt: now + this.ttlMs, state: 'queued', paymentClaimed: false, paidAt: null, fileToken: crypto.randomBytes(24).toString('hex'), cancelToken: crypto.randomBytes(24).toString('hex'), fileUsed: false };
    this.jobs.set(id, job); this.bytes += job.buffer.length; return job;
  }
  wipe(id) {
    const job = this.jobs.get(id); if (!job) return false;
    job.buffer.fill(0); this.bytes = Math.max(0, this.bytes - job.buffer.length); job.fileToken = ''; job.cancelToken = ''; this.jobs.delete(id); return true;
  }
  sweep(now = Date.now()) { for (const [id, job] of this.jobs) if (job.expiresAt <= now) this.wipe(id); }
  stats() { return { usedBytes: this.bytes, limitBytes: this.limitBytes, jobs: this.jobs.size }; }
}
module.exports = RamVault;
