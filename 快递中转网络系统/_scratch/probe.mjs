import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const child = spawn(EDGE, ['--headless=new','--disable-gpu','--remote-debugging-port=9223','--user-data-dir=C:\\Users\\ASUS\\Desktop\\快递中转网络系统\\_scratch\\edge-dbg','--window-size=1500,1000','about:blank'], { stdio: 'ignore' });
async function target(){for(let i=0;i<40;i++){try{const l=await (await fetch('http://127.0.0.1:9223/json/list')).json();const p=l.find(t=>t.type==='page');if(p)return p;}catch{}await sleep(250);}throw new Error('no target');}
const page=await target(); const ws=new WebSocket(page.webSocketDebuggerUrl); await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j;});
let seq=0; const pend=new Map(); ws.onmessage=(e)=>{const m=JSON.parse(e.data); if(m.id&&pend.has(m.id)){const p=pend.get(m.id);pend.delete(m.id);m.error?p.reject(new Error(m.error.message)):p.resolve(m.result);}};
const send=(method,params={})=>new Promise((resolve,reject)=>{const id=++seq;pend.set(id,{resolve,reject});ws.send(JSON.stringify({id,method,params}));});
await send('Page.enable'); await send('Runtime.enable');
await send('Page.navigate',{url:'http://127.0.0.1:4580/#/map'}); await sleep(3000);
const expr = process.argv[2] || "1";
const r = await send('Runtime.evaluate',{expression:expr,returnByValue:true,awaitPromise:true});
console.log(JSON.stringify(r.result.value, null, 2));
ws.close(); child.kill();
