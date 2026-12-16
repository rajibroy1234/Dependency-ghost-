const test=require('node:test');
const assert=require('node:assert/strict');
const express=require('express');
const RamVault=require('../server/store/ramVault');
const ShopStore=require('../server/store/shopStore');
const jobsRoutes=require('../server/routes/jobs');
const SSEHub=require('../server/services/sseHub');
const config=require('../server/config');

test('PINs are salted scrypt hashes and authenticate only their own shop',async()=>{
  const store=new ShopStore(config),a=ShopStore.hashPin('123456'),b=ShopStore.hashPin('123456');
  assert.notEqual(a.salt,b.salt);assert.notEqual(a.hash,'123456');assert.notEqual(a.hash,b.hash);
  store.memory.set('alpha',{shopId:'alpha',name:'Alpha',...a,rates:{bw:2,color:8,duplex:1}});
  store.memory.set('beta',{shopId:'beta',name:'Beta',...b,rates:{bw:5,color:12,duplex:2}});
  assert.ok(await store.authenticate('alpha','123456'));assert.equal(await store.authenticate('alpha','654321'),null);
  assert.deepEqual(await store.setRates('alpha',{bw:9,color:8,duplex:1}),{bw:9,color:8,duplex:1});
  assert.deepEqual((await store.get('beta')).rates,{bw:5,color:12,duplex:2});
  assert.equal(await store.setRates('missing',{bw:1}),null);
});

test('shopkeepers can sign in with an exact shop name and PIN, including duplicate names',async()=>{
  const store=new ShopStore(config),one=ShopStore.hashPin('123456'),two=ShopStore.hashPin('654321');
  store.memory.set('xerox-a',{shopId:'xerox-a',name:'Xerox',...one,rates:{bw:3,color:10,duplex:1}});
  store.memory.set('xerox-b',{shopId:'xerox-b',name:'Xerox',...two,rates:{bw:3,color:10,duplex:1}});
  assert.equal((await store.authenticate('XEROX','123456')).shopId,'xerox-a');
  assert.equal((await store.authenticate('Xerox','654321')).shopId,'xerox-b');
  assert.equal(await store.authenticate('Xerox','111111'),null);
  assert.equal((await store.authenticate('xerox-a','123456')).shopId,'xerox-a');
});

test('queue listings and print-token access are shop-isolated and done zeroes the buffer',async t=>{
  const vault=new RamVault(10*1024*1024,600000),hub=new SSEHub();
  const shops={get:async id=>['alpha','beta'].includes(id)?{shopId:id,name:id,rates:{bw:1,color:2,duplex:1}}:null};
  const sessions=new Map([['token-a',{shopId:'alpha',expiresAt:Date.now()+60000}],['token-b',{shopId:'beta',expiresAt:Date.now()+60000}]]);
  const auth=(req,id)=>sessions.get((req.get('authorization')||'').replace(/^Bearer /,''))?.shopId===id;
  const app=express();app.use(express.json());app.use((req,res,next)=>{res.sse=()=>res.status(200).set({'Content-Type':'text/event-stream'});next()});
  app.use('/api/shops',jobsRoutes({vault,hub,config:{...config,maxFileBytes:2*1024*1024},shops,auth}));
  const server=app.listen(0);t.after(()=>server.close());const base=`http://127.0.0.1:${server.address().port}`;
  const png=Buffer.from([137,80,78,71,13,10,26,10,1,2,3]);
  async function upload(id){const form=new FormData();form.append('file',new Blob([png],{type:'image/png'}),'x.png');const r=await fetch(`${base}/api/shops/${id}/jobs`,{method:'POST',body:form});assert.equal(r.status,201);return r.json()}
  const [a,b]=await Promise.all([upload('alpha'),upload('beta')]);assert.equal(vault.jobs.get(a.id).shopId,'alpha');assert.equal(vault.jobs.get(b.id).shopId,'beta');
  let r=await fetch(`${base}/api/shops/alpha/jobs/admin/queue`,{headers:{Authorization:'Bearer token-a'}});assert.deepEqual((await r.json()).map(j=>j.id),[a.id]);
  r=await fetch(`${base}/api/shops/alpha/jobs/${b.id}`,{headers:{Authorization:'Bearer token-a'}});assert.equal(r.status,404);
  r=await fetch(`${base}/api/shops/alpha/jobs/${a.id}/print-token`,{method:'POST',headers:{Authorization:'Bearer token-b'}});assert.equal(r.status,401);
  r=await fetch(`${base}/api/shops/alpha/jobs/${a.id}/print-token`,{method:'POST',headers:{Authorization:'Bearer token-a'}});assert.equal(r.status,200);const {token}=await r.json();
  r=await fetch(`${base}/api/shops/alpha/jobs/${a.id}/file?token=${encodeURIComponent(token)}`,{headers:{Authorization:'Bearer token-a'}});assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/^image\/png/);assert.deepEqual(Buffer.from(await r.arrayBuffer()),png);
  r=await fetch(`${base}/api/shops/alpha/jobs/${a.id}/file?token=${encodeURIComponent(token)}`,{headers:{Authorization:'Bearer token-a'}});assert.equal(r.status,410);
  r=await fetch(`${base}/api/shops/alpha/jobs/admin/queue`,{headers:{Authorization:'Bearer token-a'}});const printingQueue=await r.json();assert.deepEqual(printingQueue.map(j=>j.id),[a.id]);assert.equal(printingQueue[0].state,'printing');
  r=await fetch(`${base}/api/shops/alpha/jobs/${a.id}/print-token`,{method:'POST',headers:{Authorization:'Bearer token-a'}});assert.equal(r.status,200);const {token:retryToken}=await r.json();assert.notEqual(retryToken,token);
  r=await fetch(`${base}/api/shops/alpha/jobs/${a.id}/file?token=${encodeURIComponent(retryToken)}`,{headers:{Authorization:'Bearer token-a'}});assert.equal(r.status,200);assert.deepEqual(Buffer.from(await r.arrayBuffer()),png);
  const buffer=vault.jobs.get(a.id).buffer;r=await fetch(`${base}/api/shops/alpha/jobs/${a.id}/done`,{method:'POST',headers:{Authorization:'Bearer token-a'}});assert.equal(r.status,200);assert.ok([...buffer].every(byte=>byte===0));assert.equal(vault.jobs.has(a.id),false);
});
