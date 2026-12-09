import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
const EDGE='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const OUT='C:\\Users\\ASUS\\Desktop\\快递中转网络系统\\_scratch\\shots';
const BASE='http://127.0.0.1:4580';
mkdirSync(OUT,{recursive:true});
const routes=['analytics','about'];
const child=spawn(EDGE,['--headless=new','--disable-gpu','--hide-scrollbars','--no-first-run','--remote-debugging-port=9227','--user-data-dir=C:\\Users\\ASUS\\Desktop\\快递中转网络系统\\_scratch\\edge-m820','--window-size=820,900','about:blank'],{stdio:'ignore'});
async function target(){for(let i=0;i<40;i++){try{const l=await(await fetch('http://127.0.0.1:9227/json/list')).json();const p=l.find(t=>t.type==='page');if(p)return p;}catch{}await sleep(250);}throw new Error('no target');}
const page=await target();
const ws=new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
let seq=0;const pending=new Map();const errors=[];
ws.onmessage=(e)=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){const p=pending.get(m.id);pending.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);return;}if(m.method==='Runtime.exceptionThrown')errors.push('EX '+(m.params.exceptionDetails.exception?.description||m.params.exceptionDetails.text));};
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
await send('Page.enable');await send('Runtime.enable');
const report={};
for(const route of routes){
  errors.length=0;
  await send('Emulation.setDeviceMetricsOverride',{width:820,height:900,deviceScaleFactor:1,mobile:false});
  await send('Page.navigate',{url:BASE+'/#'+'/'+route});
  await sleep(1200);
  await send('Runtime.evaluate',{expression:"document.querySelectorAll('.view,.main,.app,body,html').forEach(el=>{el.style.setProperty('height','auto','important');el.style.setProperty('overflow','visible','important');});true"});
  await sleep(500);
  const m=await send('Runtime.evaluate',{expression:"JSON.stringify({h:document.documentElement.scrollHeight,w:document.documentElement.scrollWidth,bodyW:document.body.scrollWidth,title:document.getElementById('page-title')?.textContent})",returnByValue:true});
  const info=JSON.parse(m.result.value);
  report[route]={...info,errors:[...new Set(errors)]};
  console.log(route,JSON.stringify(report[route]));
  const full=Math.min(info.h+20,5200);
  try{
    await send('Emulation.setDeviceMetricsOverride',{width:820,height:full,deviceScaleFactor:1,mobile:false});
    await sleep(500);
    const shot=await send('Page.captureScreenshot',{format:'png'});
    writeFileSync(OUT+'\\m820-'+route+'.png',Buffer.from(shot.data,'base64'));
    console.log('shot',route,full);
  }catch(err){console.log('shot-fail',route,String(err));}
}
writeFileSync(OUT+'\\m820.json',JSON.stringify(report,null,2));
ws.close();child.kill();