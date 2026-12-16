(() => {
  const UPI_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,118}@[A-Za-z0-9][A-Za-z0-9.-]{1,63}$/;
  const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

  async function imageFromFile(file) {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      if (image.decode) await image.decode();
      else await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = reject; });
      return { image, url };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }

  async function handleQrImageUpload(file, upiInput) {
    if (!file || !['image/jpeg', 'image/png'].includes(file.type)) throw new Error('Choose a JPG or PNG image of your UPI QR.');
    if (file.size > MAX_IMAGE_BYTES) throw new Error('QR image must be 10 MB or smaller.');
    const { image, url } = await imageFromFile(file);
    try {
      const scale = Math.min(1, 1000 / Math.max(image.naturalWidth || image.width, image.naturalHeight || image.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round((image.naturalWidth || image.width) * scale));
      canvas.height = Math.max(1, Math.round((image.naturalHeight || image.height) * scale));
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);

      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const decoded = window.jsQR ? window.jsQR(pixels.data, pixels.width, pixels.height, { inversionAttempts: 'attemptBoth' }) : null;
      if (decoded && /^upi:\/\/pay(?:\?|$)/i.test(decoded.data)) {
        try {
          const intent = new URL(decoded.data);
          const upiId = intent.searchParams.get('pa') || '';
          if (UPI_ID_RE.test(upiId)) {
            upiInput.value = upiId;
            return { upiId, qrFallbackData: '', decoded: true };
          }
        } catch { /* Preserve malformed/unsupported QR as a manual-scan fallback. */ }
      }

      let fallback = canvas.toDataURL('image/jpeg', 0.68);
      if (fallback.length > 90000) {
        const smaller = document.createElement('canvas');
        const downscale = Math.min(1, 600 / Math.max(canvas.width, canvas.height));
        smaller.width = Math.max(1, Math.round(canvas.width * downscale));
        smaller.height = Math.max(1, Math.round(canvas.height * downscale));
        const smallerContext = smaller.getContext('2d');
        smallerContext.fillStyle = '#fff';
        smallerContext.fillRect(0, 0, smaller.width, smaller.height);
        smallerContext.drawImage(canvas, 0, 0, smaller.width, smaller.height);
        fallback = smaller.toDataURL('image/jpeg', 0.48);
      }
      if (fallback.length > 90000) throw new Error('QR image could not be compressed enough. Choose a smaller image.');
      return { upiId: '', qrFallbackData: fallback, decoded: false };
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  window.handleQrImageUpload = handleQrImageUpload;
})();
