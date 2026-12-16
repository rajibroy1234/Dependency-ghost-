function priority(job, now = Date.now()) { const ageMinutes = Math.max(0, (now - job.createdAt) / 60000); return Math.max(0, job.pages - ageMinutes * 4); }
function ordered(jobs, now = Date.now()) { const printing=[...jobs].filter(j=>j.state==='printing').sort((a,b)=>a.createdAt-b.createdAt);const queued=[...jobs].filter(j=>j.state==='queued').sort((a,b)=>priority(a,now)-priority(b,now)||a.createdAt-b.createdAt);return [...printing,...queued]; }
function position(jobs, id, now = Date.now()) { const i = ordered(jobs, now).findIndex(j => j.id === id); return i < 0 ? null : i + 1; }
module.exports = { priority, ordered, position };
