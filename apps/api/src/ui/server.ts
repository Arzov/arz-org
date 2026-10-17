import { createServer } from "node:http";

import { SendChatMessage } from "../app/chat/SendChatMessage.js";
import { DiscoverProviderCatalog } from "../app/provider/DiscoverProviderCatalog.js";
import type { ProviderId } from "../core/provider/Provider.js";
import { NodeCommandRunner } from "../infra/process/NodeCommandRunner.js";
import { NodeProcessRunner } from "../infra/process/NodeProcessRunner.js";
import { CliChatProvider } from "../infra/provider/CliChatProvider.js";

const html = `<!doctype html><html><head><meta charset="utf-8"><title>Arzov Local Chat</title><style>body{margin:0;background:#09101f;color:#eef3ff;font:15px system-ui}.app{max-width:900px;margin:auto;min-height:100vh;padding:24px}.bar,.compose{display:flex;gap:10px;align-items:center}.bar{border-bottom:1px solid #293959;padding-bottom:18px}.badge{color:#52ddb5;background:#173e39;padding:5px 8px;border-radius:8px}#messages{min-height:62vh;padding:25px 0}.msg{margin:13px 0;padding:12px;border-radius:10px;background:#172544}.you{background:#293959}textarea,select,button{font:inherit;border-radius:8px;border:1px solid #455681;background:#101a31;color:#fff;padding:10px}textarea{flex:1;min-height:48px}button{background:#806dff;border:0;cursor:pointer}</style></head><body><main class="app"><div class="bar"><b>Arzov Local Chat</b><span id="status" class="badge">Detecting local CLI…</span><select id="provider"></select><select id="model"></select></div><section id="messages"></section><form class="compose" id="chat"><textarea id="message" placeholder="Write a message…" required></textarea><button>Send</button></form></main><script>const p=document.querySelector('#provider'),m=document.querySelector('#model'),s=document.querySelector('#status'),list=document.querySelector('#messages');let catalog=[];function render(){m.innerHTML='';const x=catalog.find(x=>x.id===p.value);(x?.models||[]).forEach(v=>m.add(new Option(v,v)))}function add(text,cls){const e=document.createElement('div');e.className='msg '+cls;e.textContent=text;list.append(e);e.scrollIntoView()}fetch('/api/providers').then(r=>r.json()).then(x=>{catalog=x;p.innerHTML='';x.forEach(v=>p.add(new Option(v.id+' · '+v.version,v.id)));render();s.textContent=x.length?'Local CLI ready':'No supported CLI detected'}).catch(()=>s.textContent='Detection failed');p.onchange=render;document.querySelector('#chat').onsubmit=async e=>{e.preventDefault();const text=document.querySelector('#message').value.trim();if(!text)return;add(text,'you');document.querySelector('#message').value='';s.textContent='Running local CLI…';try{const r=await fetch('/api/chat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({providerId:p.value,model:m.value,message:text})});const x=await r.json();if(!r.ok)throw Error(x.error);add(x.message,'');}catch(err){add('Error: '+err.message,'')}finally{s.textContent='Local CLI ready'}};</script></body></html>`;

const catalog = await new DiscoverProviderCatalog(new NodeProcessRunner()).execute();
const chat = new SendChatMessage(catalog.map(({ id, models }) => new CliChatProvider(id, models, new NodeCommandRunner())));

createServer(async (request, response) => {
  if (request.method === "GET" && request.url === "/api/providers") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(catalog));
    return;
  }
  if (request.method === "POST" && request.url === "/api/chat") {
    let body = "";
    for await (const chunk of request) body += chunk;
    try {
      const input = JSON.parse(body) as { providerId: ProviderId; model: string; message: string };
      const result = await chat.execute(input);
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify(result));
    } catch (error) {
      response.writeHead(400, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: error instanceof Error ? error.message : "Chat request failed" }));
    }
    return;
  }
  response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
  response.end(html);
}).listen(4318, "127.0.0.1", () => console.log("Arzov Local Chat: http://127.0.0.1:4318"));
