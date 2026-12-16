const n = (key, fallback) => Number(process.env[key] || fallback);
module.exports = {
  maxFileBytes: n('MAX_FILE_MB', 5) * 1024 * 1024,
  maxRamBytes: n('MAX_RAM_MB', 150) * 1024 * 1024,
  ttlMs: n('JOB_TTL_SECONDS', 600) * 1000,
  adminPin: process.env.ADMIN_PIN || '1234',
  shopId: (process.env.SHOP_ID || 'raju-xerox').replace(/[^a-z0-9-]/gi, '').slice(0, 48),
  shopName: process.env.SHOP_NAME || 'Raju Xerox',
  rates: { bw: n('BW_RATE', 3), color: n('COLOR_RATE', 10), duplex: n('DUPLEX_RATE', 1) }
};
