import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT = 'C:\\Users\\ASUS\\Desktop\\快递中转网络系统\\_scratch\\shots';
const BASE = 'http://127.0.0.1:4580';
mkdirSync(OUT, { recursive: true });
const widths = [1280, 820];
const routes = ['overview', 'map', 'parcels', 'simulate', 'analytics', 'about'];
const child = spawn(EDGE, ['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run','--remote-debugging-port=9223','--user-data-dir=C:\\Users\\ASUS\\Desktop\\快递中转网络系统\\_scratch\\edge-responsive','--window-size=1280,900','about:blank'], { stdio: 'ignore' });
async function target(){ for(let i=0;i<40;i++){ try{ const l=await(await fetch('http://127.0.0.1:9223/json/list')).json(); const p=l.find(t=>t.type==='page'); if(p) return p; }catch{} await sleep(250);} throw new Error('no target'); }
const page = await target();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
let seq=0; const pending=new Map(); const errors=[];
ws.onmessage=(e)=>{ const m=JSON.parse(e.data); if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);return;} if(m.method==='Runtime.exceptionThrown') errors.push('EX '+m.params.exceptionDetails.text); };
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
await send('Page.enable'); await send('Runtime.enable');
const report={};
for(const width of widths){
  for(const route of routes){
    errors.length=0;
    await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:BASE+'/#'+'/'+route});
    await sleep(900);
    for(let i=0;i<30;i++){ const r=await send('Runtime.evaluate',{expression:"document.querySelectorAll('#view .skeleton').length",returnByValue:true}); if(r.result.value===0) break; await sleep(300); }
    await sleep(500);
    await send('Runtime.evaluate',{expression:"document.querySelectorAll('.view,.main,.app,body,html').forEach(el=>{el.style.setProperty('height','auto','important');el.style.setProperty('overflow','visible','important');}); true"});
    await sleep(400);
    const m=await send('Runtime.evaluate',{expression:'JSON.stringify({h:document.documentElement.scrollHeight,w:document.documentElement.scrollWidth})',returnByValue:true});
    const {h,w}=JSON.parse(m.result.value);
    const full=Math.min(Math.max(h+20,900),5200);
    await send('Emulation.setDeviceMetricsOverride',{width,height:full,deviceScaleFactor:1,mobile:false});
    await sleep(400);
    const shot=await send('Page.captureScreenshot',{format:'png'});
    writeFileSync(OUT+'\\r-'+width+'-'+route+'.png',Buffer.from(shot.data,'base64'));
    report[width+'-'+route]={h:full,scrollWidth:w,overflow:w>width,errors:[...new Set(errors)]};
    console.log(width,route,'w='+w,'h='+full,report[width+'-'+route].errors.join(';'));
  }
}
writeFileSync(OUT+'\\responsive.json',JSON.stringify(report,null,2));
ws.close(); child.kill();
