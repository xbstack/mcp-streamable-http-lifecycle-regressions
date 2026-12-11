import {Client} from '@modelcontextprotocol/client';
import {StdioClientTransport} from '@modelcontextprotocol/client/stdio';
import {createInterface} from 'node:readline';
import {writeFile,readFile} from 'node:fs/promises';
import {performance} from 'node:perf_hooks';
import {fileURLToPath} from 'node:url';
const role=process.argv[2];
if(['bad','stubborn','good'].includes(role)){
  if(role==='stubborn'){process.on('SIGTERM',()=>{});setInterval(()=>{},1000);}
  const rl=createInterface({input:process.stdin});
  rl.on('line',l=>{let m;try{m=JSON.parse(l)}catch{return}
    if(m.id===undefined)return;
    let result=m.method==='initialize'?{protocolVersion:role==='good'?m.params.protocolVersion:'1999-01-01',capabilities:{tools:{}},serverInfo:{name:role,version:'0'}}:m.method==='tools/list'?{tools:[]}:{}; 
    process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:m.id,result})+'\n');
  });
}else{
 const out={at:new Date().toISOString(),node:process.version,label:process.argv[2]||'unknown',cases:[]};
 const spawn=role=>new StdioClientTransport({command:process.execPath,args:[fileURLToPath(import.meta.url),role]});
 for(const role of ['bad','stubborn']){
  const c=new Client({name:'xbstack-regression',version:'0'});
  const old=spawn(role),good=spawn('good');let firstError=null;
  const t=performance.now();try{await c.connect(old)}catch(e){firstError=String(e.message)}
  const record={role,firstError,firstMs:Math.round(performance.now()-t),oldTransportStillSet:c.transport===old};
  try{await c.connect(good);record.retry='resolved';record.tools=await c.listTools()}catch(e){record.retry='rejected';record.retryError=String(e.message)}
  if(record.retry==='resolved'){
   await new Promise(r=>setTimeout(r,300));
   try{record.afterLateClose=await c.listTools()}catch(e){record.afterLateCloseError=String(e.message)}
   // Synthetic late callback injection into actual SDK-installed old transport wrapper.
   try{old.onclose?.();record.injectedLateCloseTools=await c.listTools()}catch(e){record.injectedLateCloseError=String(e.message)}
  }
  await c.close().catch(()=>{});await old.close().catch(()=>{});await good.close().catch(()=>{});out.cases.push(record);
 }
 const lock=JSON.parse(await readFile(new URL('./package-lock.json',import.meta.url),'utf8'));
 out.packages=Object.fromEntries(Object.entries(lock.packages).filter(([k])=>k.startsWith('node_modules/@modelcontextprotocol/')).map(([k,v])=>[k,{version:v.version,resolved:v.resolved,integrity:v.integrity}]));
 await writeFile(new URL('./regression-'+out.label+'.json',import.meta.url),JSON.stringify(out,null,2)+'\n');console.log(JSON.stringify(out));process.exit(0);
}
