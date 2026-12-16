const test=require('node:test');
const assert=require('node:assert/strict');
const {ordered,priority,position}=require('../server/store/scheduler');

test('shortest job wins initially; aging moves a long waiter to the top',()=>{
  const now=1_000_000;
  const jobs=[{id:'long',pages:60,createdAt:now-1_000,state:'queued'},{id:'short',pages:2,createdAt:now,state:'queued'}];
  assert.deepEqual(ordered(jobs,now).map(j=>j.id),['short','long']);
  const agedAt=now+15*60_000;
  assert.equal(priority(jobs[0],agedAt),0);
  assert.deepEqual(ordered(jobs,agedAt).map(j=>j.id),['long','short']);
  assert.equal(position(jobs,'long',agedAt),1);
});
