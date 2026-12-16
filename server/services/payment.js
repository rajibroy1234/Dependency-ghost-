const UPI_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,118}@[A-Za-z0-9][A-Za-z0-9.-]{1,63}$/;
const QR_FALLBACK_MAX_BYTES = 70 * 1024;

function invalid(message) {
  return Object.assign(new Error(message), { status: 400 });
}

function normalizeUpiId(value) {
  const upiId = String(value || '').trim();
  if (!upiId) return null;
  if (!UPI_ID_RE.test(upiId)) throw invalid('Enter a valid UPI ID (for example name@bank).');
  return upiId;
}

function normalizeQrFallbackData(value) {
  if (value == null || value === '') return null;
  if (typeof value !== 'string' || value.length > QR_FALLBACK_MAX_BYTES * 1.4) {
    throw invalid('QR image is too large. Choose a smaller JPG or PNG image.');
  }
  const match = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
  if (!match) throw invalid('QR fallback must be a JPG or PNG image.');
  const bytes = Buffer.from(match[2], 'base64');
  if (!bytes.length || bytes.length > QR_FALLBACK_MAX_BYTES) throw invalid('QR image is too large. Choose a smaller image.');
  const isJpeg = bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isPng = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if ((match[1] === 'jpeg' && !isJpeg) || (match[1] === 'png' && !isPng)) throw invalid('The uploaded QR image is not a valid JPG or PNG.');
  return value;
}

function buildUpiIntent({ upiId, shopName, amount, token }) {
  const payee = normalizeUpiId(upiId);
  if (!payee) return null;
  const numericAmount = Number(amount);
  if (!Number.isFinite(numericAmount) || numericAmount < 0) throw invalid('Payment amount is invalid.');
  const params = new URLSearchParams({
    pa: payee,
    pn: String(shopName || 'Print shop').trim().slice(0, 80),
    am: numericAmount.toFixed(2),
    cu: 'INR',
    tn: `PrintToken${String(token || '').slice(0, 40)}`
  });
  return `upi://pay?${params.toString()}`;
}

module.exports = { normalizeUpiId, normalizeQrFallbackData, buildUpiIntent, QR_FALLBACK_MAX_BYTES };
