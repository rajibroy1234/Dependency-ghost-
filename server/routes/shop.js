const express=require('express');
const {issue}=require('../services/shopSession');
const {normalizeUpiId,normalizeQrFallbackData}=require('../services/payment');
const cookieName=shopId=>`printdrop_session_${String(shopId).replace(/[^a-z0-9_-]/gi,'')}`;
module.exports=({shops,auth,sessionTtlMs,sessionSecret})=>{
 const r=express.Router();
 const setSession=(res,shopId)=>res.cookie(cookieName(shopId),issue(shopId,sessionSecret),{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',maxAge:sessionTtlMs,path:'/'});
 r.post('/register',async(req,res,next)=>{try{const shop=await shops.register(req.body.name,req.body.pin,{upiId:req.body.upiId,qrFallbackData:req.body.qrFallbackData});setSession(res,shop.shopId);const origin=`${req.protocol}://${req.get('host')}`;res.status(201).json({shopId:shop.shopId,name:shop.name,rates:shop.rates,customerUrl:`${origin}/s/${encodeURIComponent(shop.shopId)}`,adminUrl:`${origin}/admin/${encodeURIComponent(shop.shopId)}`});}catch(e){next(e);}});
 r.get('/:shopId',async(req,res,next)=>{try{const shop=await shops.get(req.params.shopId);if(!shop)return res.status(404).json({error:'Shop not found.'});res.json({shopId:shop.shopId,name:shop.name,rates:shop.rates,upiId:shop.upiId||null,hasQrFallback:Boolean(shop.qrFallbackData)});}catch(e){next(e);}});
 r.post('/login',async(req,res,next)=>{try{const identifier=String(req.body.shopId||'');if(!identifier)return res.status(400).json({error:'Enter your shop name or shop ID.'});const shop=await shops.authenticate(identifier,req.body.pin);if(!shop)return res.status(401).json({error:'Shop name/ID or PIN did not match. If shop names are duplicated, use your unique Shop ID.'});setSession(res,shop.shopId);res.json({shopId:shop.shopId,name:shop.name});}catch(e){next(e);}});
 r.post('/logout',(req,res)=>{const shopId=String(req.body.shopId||'');res.clearCookie(cookieName(shopId),{httpOnly:true,sameSite:'strict',secure:process.env.NODE_ENV==='production',path:'/'});res.json({ok:true});});
 r.get('/:shopId/payment',async(req,res,next)=>{try{if(!auth(req,req.params.shopId))return res.status(401).json({error:'Shopkeeper login required.'});const shop=await shops.get(req.params.shopId);if(!shop)return res.status(404).json({error:'Shop not found.'});res.json({upiId:shop.upiId||'',qrFallbackData:shop.qrFallbackData||''});}catch(e){next(e);}});
 r.put('/:shopId/payment',async(req,res,next)=>{try{if(!auth(req,req.params.shopId))return res.status(401).json({error:'Shopkeeper login required.'});const payment=await shops.setPayment(req.params.shopId,{upiId:normalizeUpiId(req.body.upiId),qrFallbackData:normalizeQrFallbackData(req.body.qrFallbackData)});if(!payment)return res.status(404).json({error:'Shop not found.'});res.json({ok:true,hasUpiId:Boolean(payment.upiId),hasQrFallback:Boolean(payment.qrFallbackData)});}catch(e){next(e);}});
 r.put('/:shopId/rates',async(req,res,next)=>{try{if(!auth(req,req.params.shopId))return res.status(401).json({error:'Shopkeeper login required.'});const rates=await shops.setRates(req.params.shopId,req.body||{});if(!rates)return res.status(404).json({error:'Shop not found.'});res.json({rates});}catch(e){next(e);}});
 return r;
};
