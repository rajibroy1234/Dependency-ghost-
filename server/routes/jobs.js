const express = require('express');
const multer = require('multer');
const crypto = require('node:crypto');
const QRCode = require('qrcode');
const { inspect } = require('../services/pdfInspector');
const { buildUpiIntent } = require('../services/payment');
const { ordered, position } = require('../store/scheduler');

module.exports = ({ vault, hub, shops, auth, config }) => {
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
  const jobsFor = shopId => [...vault.jobs.values()].filter(job => job.shopId === shopId);
  const adminJob = job => ({ id:job.id, ticket:job.ticket, shopId:job.shopId, name:job.originalName, pages:job.pages, copies:job.copies, mode:job.mode, duplex:job.duplex, price:job.price, paymentClaimed:Boolean(job.paymentClaimed), paidAt:job.paidAt||null, createdAt:job.createdAt, expiresAt:job.expiresAt, position:position(jobsFor(job.shopId),job.id), state:job.state });
  const customerJob = job => ({ id:job.id, ticket:job.ticket, pages:job.pages, price:job.price, paymentClaimed:Boolean(job.paymentClaimed), position:position(jobsFor(job.shopId),job.id), expiresAt:job.expiresAt, state:job.state });
  const snapshot = shopId => ordered(jobsFor(shopId)).map(adminJob);
  const update = (job, event='update') => { hub.emitJob(job.id,event,customerJob(job)); hub.emitShop(job.shopId,'queue',snapshot(job.shopId)); };
  const owner = async (req,res,next) => { try { const shop=await shops.get(req.params.shopId); if(!shop) return res.status(404).json({error:'Shop not found.'}); req.shop=shop; next(); } catch(e) { next(e); } };

  router.post('/:shopId/jobs', owner, reserveUploadMemory, (req,res,next)=>upload(req,res,e=>e?next(e):next()), async (req,res,next)=>{
    try {
      if(!req.file) return res.status(400).json({error:'Choose a file to upload.'});
      const {mime,pages}=await inspect(req.file.buffer);
      if(pages<1||pages>1000){req.file.buffer.fill(0);return res.status(400).json({error:'The document page count must be between 1 and 1,000.'});}
      const copies=Math.max(1,Math.min(20,parseInt(req.body.copies||'1',10)||1));
      const mode=req.body.mode==='color'?'color':'bw'; const duplex=req.body.duplex==='true';
      const price=Math.round((duplex?Math.ceil(pages/2)*Number(req.shop.rates.duplex):pages*Number(mode==='color'?req.shop.rates.color:req.shop.rates.bw))*copies*100)/100;
      const safeName=(req.file.originalname||'document').replace(/[\r\n"\\]/g,'_').slice(0,160);
      const job=vault.add({shopId:req.shop.shopId,buffer:req.file.buffer,mime,originalName:safeName,pages,copies,mode,duplex,price});
      if(!job){req.file.buffer.fill(0);return res.status(503).json({error:'Queue busy: temporary memory is full. Please try again shortly.'});}
      update(job,'created');
      const upiIntentUrl=buildUpiIntent({upiId:req.shop.upiId,shopName:req.shop.name,amount:price,token:job.ticket});
      const paymentQrData=upiIntentUrl?await QRCode.toDataURL(upiIntentUrl,{width:220,margin:1,errorCorrectionLevel:'M'}):null;
      res.status(201).json({...customerJob(job),cancelToken:job.cancelToken,upiId:req.shop.upiId||null,upiIntentUrl,paymentQrData,qrFallbackData:req.shop.qrFallbackData||null});
    } catch(e){if(req.file?.buffer&&![...vault.jobs.values()].some(job=>job.buffer===req.file.buffer))req.file.buffer.fill(0);next(e);}
  });

  router.get('/:shopId/jobs/admin/queue', owner, (req,res)=>{if(!auth(req,req.shop.shopId))return res.status(401).json({error:'Shopkeeper login required.'});res.json(snapshot(req.shop.shopId));});
  router.get('/:shopId/jobs/admin/stats', owner, (req,res)=>{if(!auth(req,req.shop.shopId))return res.status(401).json({error:'Shopkeeper login required.'});const own=jobsFor(req.shop.shopId).reduce((sum,j)=>sum+j.buffer.length,0);res.json({usedBytes:own,limitBytes:vault.limitBytes,jobs:jobsFor(req.shop.shopId).length,globalUsedBytes:vault.bytes});});
  router.get('/:shopId/jobs/:id', owner, (req,res)=>{const j=vault.jobs.get(req.params.id);if(!j||j.shopId!==req.shop.shopId)return res.status(404).json({error:'This file has expired or was wiped.'});res.json(customerJob(j));});
  router.delete('/:shopId/jobs/:id', owner, (req,res)=>{const j=vault.jobs.get(req.params.id);if(!j||j.shopId!==req.shop.shopId)return res.status(404).json({error:'This file has expired or was wiped.'});const token=String(req.get('x-cancel-token')||'');if(token.length!==j.cancelToken.length||!crypto.timingSafeEqual(Buffer.from(token),Buffer.from(j.cancelToken)))return res.status(403).json({error:'Cancellation permission is missing or invalid.'});hub.emitJob(j.id,'wiped',{id:j.id,reason:'cancelled'});vault.wipe(j.id);hub.emitShop(j.shopId,'queue',snapshot(j.shopId));res.json({ok:true});});
  router.post('/:shopId/jobs/:id/mark-paid', owner, (req,res)=>{const job=vault.jobs.get(req.params.id);if(!job||job.shopId!==req.shop.shopId||job.expiresAt<=Date.now())return res.status(410).json({error:'Job expired or wiped.'});if(!job.paymentClaimed){job.paymentClaimed=true;job.paidAt=Date.now();update(job);}res.json({ok:true,paymentClaimed:true});});
  router.post('/:shopId/jobs/:id/print-token', owner, (req,res)=>{if(!auth(req,req.shop.shopId))return res.status(401).json({error:'Shopkeeper login required.'});const j=vault.jobs.get(req.params.id);if(!j||j.shopId!==req.shop.shopId)return res.status(410).json({error:'File expired or wiped.'});j.fileToken=crypto.randomBytes(24).toString('hex');j.fileUsed=false;res.json({token:j.fileToken});});
  router.get('/:shopId/jobs/:id/file', owner, (req,res)=>{if(!auth(req,req.shop.shopId))return res.status(401).json({error:'Shopkeeper login required.'});const j=vault.jobs.get(req.params.id);if(!j||j.shopId!==req.shop.shopId||j.expiresAt<=Date.now())return res.status(410).json({error:'File expired or wiped.'});const token=String(req.query.token||'');if(!token||token.length!==j.fileToken.length||!crypto.timingSafeEqual(Buffer.from(token),Buffer.from(j.fileToken))||j.fileUsed)return res.status(410).json({error:'This one-time print link has expired.'});j.fileUsed=true;j.state='printing';update(j);res.set({'Content-Type':j.mime,'Content-Disposition':`inline; filename="${encodeURIComponent(j.originalName)}"`,'Cache-Control':'no-store, no-cache, must-revalidate, private',Pragma:'no-cache','X-Content-Type-Options':'nosniff'});res.end(j.buffer);});
  router.post('/:shopId/jobs/:id/done', owner, (req,res)=>{if(!auth(req,req.shop.shopId))return res.status(401).json({error:'Shopkeeper login required.'});const j=vault.jobs.get(req.params.id);if(!j||j.shopId!==req.shop.shopId)return res.status(410).json({error:'File expired or wiped.'});hub.emitJob(j.id,'wiped',{id:j.id,reason:'done'});vault.wipe(j.id);hub.emitShop(j.shopId,'queue',snapshot(j.shopId));res.json({ok:true,wiped:true});});
  return router;
};
