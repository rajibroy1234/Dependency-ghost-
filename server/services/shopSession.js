const crypto=require('node:crypto');
const SESSION_TTL_MS=30*24*60*60*1000;
function signingKey(secret){return crypto.createHash('sha256').update(`printdrop-shop-session-v1\0${String(secret)}`).digest();}
function issue(shopId,secret,now=Date.now()){
  const payload=Buffer.from(JSON.stringify({shopId,expiresAt:now+SESSION_TTL_MS,nonce:crypto.randomBytes(16).toString('hex')})).toString('base64url');
  const signature=crypto.createHmac('sha256',signingKey(secret)).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}
function verify(token,shopId,secret,now=Date.now()){
  if(typeof token!=='string')return false;
  const parts=token.split('.');if(parts.length!==2)return false;
  const [payload,signature]=parts;
  let payloadBytes;try{payloadBytes=Buffer.from(payload,'base64url');if(payloadBytes.toString('base64url')!==payload)return false;}catch{return false;}
  const expected=crypto.createHmac('sha256',signingKey(secret)).update(payload).digest();
  let supplied;try{supplied=Buffer.from(signature,'base64url');}catch{return false;}
  if(supplied.toString('base64url')!==signature)return false;
  if(supplied.length!==expected.length||!crypto.timingSafeEqual(supplied,expected))return false;
  try{const data=JSON.parse(payloadBytes.toString());return data.shopId===shopId&&Number.isFinite(data.expiresAt)&&data.expiresAt>now&&typeof data.nonce==='string';}catch{return false;}
}
module.exports={issue,verify,SESSION_TTL_MS};
