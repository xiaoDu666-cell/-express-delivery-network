import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const child = spawn(EDGE, ['--headless=new','--disable-gpu','--no-first-run','--remote-debugging-port=9227','--user-data-dir=C:\\Users\\ASUS\\Desktop\\快递中转网络系统\\_scratch\\edge-probe','--window-size=1500,1000','about:blank'], { stdio: 'ignore' });
async function target(){ for(let i=0;i<40;i++){ try{ const l=await (await fetch('http://127.0.0.1:9227/json/list')).json(); const p=l.find(t=>t.type==='page'); if(p) return p; }catch{} await sleep(250);} throw new Error('no target'); }
const page = await target();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});
let seq=0; const pending=new Map();
ws.onmessage=(e)=>{ const m=JSON.parse(e.data); if(m.id&&pending.has(m.id)){ const {resolve,reject}=pending.get(m.id); pending.delete(m.id); if(m.error) reject(new Error(m.error.message)); else resolve(m.result); } };
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pending.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate',{url:'http://127.0.0.1:4580/#/parcels'}); await sleep(1800);
const r = await send('Runtime.evaluate',{expression:`(() => { const b=document.querySelector('[data-create]'); if(!b) return 'none'; const cs=getComputedStyle(b); const icon=b.querySelector('.ico'); return JSON.stringify({color:cs.color,bg:cs.backgroundColor,fontWeight:cs.fontWeight,iconColor:icon?getComputedStyle(icon).color:null,html:b.outerHTML.slice(0,200)}); })()`,returnByValue:true});
console.log(r.result.value);
ws.close(); child.kill();
