class SSEHub {
  constructor() { this.shops = new Map(); this.jobs = new Map(); }
  add(registry, key, res) { if (!registry.has(key)) registry.set(key, new Set()); registry.get(key).add(res); res.on('close', () => { const set = registry.get(key); if (set) { set.delete(res); if (!set.size) registry.delete(key); } }); }
  shop(shopId, res) { this.add(this.shops, shopId, res); }
  job(jobId, res) { this.add(this.jobs, jobId, res); }
  send(set, event, payload) { if (!set) return; const text = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`; for (const res of set) if (!res.write(text)) res.destroy(); }
  emitShop(id, event, payload) { this.send(this.shops.get(id), event, payload); }
  emitJob(id, event, payload) { this.send(this.jobs.get(id), event, payload); }
  heartbeat() { for (const registry of [this.shops,this.jobs]) for (const set of registry.values()) for (const res of set) if (!res.write(': heartbeat\n\n')) res.destroy(); }
}
module.exports = SSEHub;
