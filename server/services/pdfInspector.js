const { PDFDocument } = require('pdf-lib');
async function inspect(buffer) {
  if (buffer.subarray(0,5).toString() === '%PDF-') {
    try { const doc = await PDFDocument.load(buffer, { ignoreEncryption: true, updateMetadata: false }); return { mime: 'application/pdf', pages: doc.getPageCount() }; }
    catch { throw Object.assign(new Error('This PDF could not be read. Try exporting it again.'), { status: 400 }); }
  }
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return { mime: 'image/jpeg', pages: 1 };
  if (buffer.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10]))) return { mime: 'image/png', pages: 1 };
  throw Object.assign(new Error('Only valid PDF, JPG, or PNG files are accepted.'), { status: 415 });
}
module.exports = { inspect };
