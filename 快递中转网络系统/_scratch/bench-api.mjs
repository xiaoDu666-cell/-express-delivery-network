
const wait = async () => { for (let i=0;i<40;i++){ try { const r = await fetch('http://127.0.0.1:4580/api/health'); if (r.ok) return true; } catch {} await new Promise(r=>setTimeout(r,250)); } return false; };
if (!(await wait())) { console.log('SERVER DOWN'); process.exit(1); }
for (let i=0;i<3;i++) {
  const b = await (await fetch('http://127.0.0.1:4580/api/benchmark', {method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sizes:[{vertices:1000,edges:3000},{vertices:2000,edges:6000},{vertices:4000,edges:12000}]})})).json();
  console.log(b.data.rows.map(r=>r.vertices+': '+r.heapDijkstraMs+'/'+r.naiveDijkstraMs+' x'+r.speedup).join(' | '));
}
