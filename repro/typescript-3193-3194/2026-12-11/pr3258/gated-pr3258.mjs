import {Client} from '@modelcontextprotocol/client';
import {writeFile} from 'node:fs/promises';
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve}};
const delayTimeout=(p,ms=2000)=>Promise.race([p,new Promise((_,r)=>setTimeout(()=>r(Error('test timeout')),ms))]);
class Gate {
 constructor(name,{deferClose=false,deferList=false}={}){this.name=name;this.deferClose=deferClose;this.deferList=deferList;this.closeGate=deferred();this.listGate=deferred();this.observed=[];this.onmessage=m=>this.observed.push({kind:'message',id:m.id});this.onerror=e=>this.observed.push({kind:'error',message:e.message});this.onclose=()=>this.observed.push({kind:'close'});}
 async start(){}
 async send(m){if(m.id===undefined)return;
  if(m.method==='initialize')queueMicrotask(()=>this.onmessage?.({jsonrpc:'2.0',id:m.id,result:{protocolVersion:m.params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:this.name,version:'0'}}}));
  if(m.method==='tools/list'){this.listId=m.id;this.listGate.resolve();if(!this.deferList)this.respond('live');}
 }
 respond(tag){this.onmessage?.({jsonrpc:'2.0',id:this.listId,result:{tools:[{name:tag,description:'fixture',inputSchema:{type:'object'}}]}})}
 async close(){if(this.deferClose)await this.closeGate.promise;else this.onclose?.();}
}
const out={node:process.version,at:new Date().toISOString(),fixture:'actual Client SDK with deterministic in-memory gated transport; not a real subprocess',cases:{}};
{
 const a=new Gate('A',{deferClose:true}),b=new Gate('B',{deferList:true}),c=new Client({name:'test',version:'0'});const errors=[];c.onerror=e=>errors.push(e.message);
 await delayTimeout(c.connect(a));
 const close=c.close();await delayTimeout(c.connect(b));
 const stateBefore={server:c.getServerVersion(),capabilities:c.getServerCapabilities(),isB:c.transport===b};
 const request=c.listTools();await delayTimeout(b.listGate.promise);
 a.onmessage?.({jsonrpc:'2.0',id:b.listId,result:{tools:[{name:'stale_A',inputSchema:{type:'object'}}]}});
 a.onerror?.(Error('stale A'));
 a.closeGate.resolve();await delayTimeout(close);
 const stateAfter={server:c.getServerVersion()??null,capabilities:c.getServerCapabilities()??null,isB:c.transport===b};
 b.respond('live_B');
 let result;try{result=await delayTimeout(request)}catch(e){result={error:e.message}}
 out.cases.rebind={stateBefore,stateAfter,requestResult:result,errors,originalCallbacks:a.observed};
 await c.close();
}
{
 const a=new Gate('A'),b=new Gate('B',{deferList:true}),c=new Client({name:'test',version:'0'});const errors=[];c.onerror=e=>errors.push(e.message);
 let rebind; const prev=a.onmessage;let trigger=false;a.onmessage=m=>{prev?.(m);if(trigger&&!rebind)rebind=c.connect(b)};
 await delayTimeout(c.connect(a));trigger=true;a.onmessage?.({jsonrpc:'2.0',method:'notifications/fixture'});
 await delayTimeout(rebind);
 const request=c.listTools();await delayTimeout(b.listGate.promise);b.respond('live_B');
 out.cases.callbackRebind={isB:c.transport===b,server:c.getServerVersion(),requestResult:await delayTimeout(request),errors,originalCallbacks:a.observed};
 await c.close();
}
await writeFile(new URL('./gated-pr3258.json',import.meta.url),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out));process.exit(0);
