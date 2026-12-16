const express = require('express');
const crypto = require('node:crypto');
const cookieName = shopId => `printdrop_session_${String(shopId).replace(/[^a-z0-9_-]/gi,'')}`;
module.exports = ({ shops, auth, sessions, sessionTtlMs }) => {
  const r=express.Router();
  r.post('/register',async(req,res,next)=>{
    try{
      const shop=await shops.register(req.body.name,req.body.pin);
      const token=crypto.randomBytes(32).toString('hex');
      sessions.set(token,{shopId:shop.shopId,expiresAt:Date.now()+sessionTtlMs});
      res.cookie(cookieName(shop.shopId),token,{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',maxAge:sessionTtlMs,path:'/'});
      const origin=`${req.protocol}://${req.get('host')}`;
      res.status(201).json({shopId:shop.shopId,name:shop.name,rates:shop.rates,token,customerUrl:`${origin}/s/${encodeURIComponent(shop.shopId)}`,adminUrl:`${origin}/admin/${encodeURIComponent(shop.shopId)}`});
    }catch(e){next(e);}
  });
  r.get('/:shopId',async(req,res,next)=>{
    try{const shop=await shops.get(req.params.shopId);if(!shop)return res.status(404).json({error:'Shop not found.'});res.json({shopId:shop.shopId,name:shop.name,rates:shop.rates});}catch(e){next(e);}
  });
  r.post('/login',async(req,res,next)=>{
    try{
      const shopId=String(req.body.shopId||'');
      if(!shopId)return res.status(400).json({error:'Enter your shop link or shop ID.'});
      const shop=await shops.authenticate(shopId,req.body.pin);
      if(!shop)return res.status(401).json({error:'Shop ID or PIN did not match.'});
      const token=crypto.randomBytes(32).toString('hex');
      for(const [key,session] of sessions)if(session.expiresAt<=Date.now())sessions.delete(key);
      if(sessions.size>=500)sessions.delete(sessions.keys().next().value);
      sessions.set(token,{shopId,expiresAt:Date.now()+sessionTtlMs});
      res.cookie(cookieName(shopId),token,{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',maxAge:sessionTtlMs,path:'/'});
      res.json({token,shopId,name:shop.name});
    }catch(e){next(e);}
  });
  r.post('/logout',(req,res)=>{
    const shopId=String(req.body.shopId||'');
    const token=String((req.get('authorization')||'').replace(/^Bearer\\s+/i,'')||'');
    if(token){const session=sessions.get(token);if(session&&session.shopId===shopId)sessions.delete(token);}
    res.clearCookie(cookieName(shopId),{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/'});
    res.json({ok:true});
  });
  r.put('/:shopId/rates',async(req,res,next)=>{
    try{if(!auth(req,req.params.shopId))return res.status(401).json({error:'Shopkeeper login required.'});const rates=await shops.setRates(req.params.shopId,req.body||{});if(!rates)return res.status(404).json({error:'Shop not found.'});res.json({rates});}catch(e){next(e);}
  });
  return r;
};
