
const wait = async () => { for (let i=0;i<40;i++){ try { const r = await fetch('http://127.0.0.1:4580/api/health'); if (r.ok) return true; } catch {} await new Promise(r=>setTimeout(r,250)); } return false; };
if (!(await wait())) { console.log('SERVER DOWN'); process.exit(1); }
const t = await (await fetch('http://127.0.0.1:4580/api/tests/run', {method:'POST'})).json();
console.log('tests', t.data.passed + '/' + t.data.total, 'failed:', t.data.cases.filter(c=>!c.passed).map(c=>c.id).join(','));
const b = await (await fetch('http://127.0.0.1:4580/api/benchmark', {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sizes:[{vertices:500,edges:1500},{vertices:1500,edges:4500},{vertices:4000,edges:12000}]})})).json();
console.log('bench', b.ok, b.data && b.data.rows.map(r=>r.vertices+': '+r.heapDijkstraMs+'/'+r.naiveDijkstraMs+' x'+r.speedup).join(' | '), 'total', b.data && b.data.totalMs);
