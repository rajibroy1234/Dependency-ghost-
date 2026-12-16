const test=require('node:test');
const assert=require('node:assert/strict');
const {issue,verify,SESSION_TTL_MS}=require('../server/services/shopSession');

test('signed shop session remains valid across process restarts when the stable key is unchanged',()=>{
  const secret='stable-render-secret',now=1_800_000_000_000,token=issue('alpha-shop',secret,now);
  assert.equal(verify(token,'alpha-shop',secret,now+1000),true);
  assert.equal(verify(token,'alpha-shop',secret,now+SESSION_TTL_MS-1),true);
  assert.equal(verify(token,'alpha-shop',secret,now+SESSION_TTL_MS),false);
});

test('signed session cannot be reused for another shop or altered',()=>{
  const token=issue('alpha-shop','stable-render-secret',10_000);
  assert.equal(verify(token,'beta-shop','stable-render-secret',11_000),false);
  const altered=token.slice(0,-1)+(token.endsWith('a')?'b':'a');
  assert.equal(verify(altered,'alpha-shop','stable-render-secret',11_000),false);
  assert.equal(verify(token,'alpha-shop','different-secret',11_000),false);
});
