'use strict'
const fs=require('fs'),vm=require('vm'),assert=require('assert')
const {load,regional}=require('./tube/service/regions')
const core=require('./tube/service/core')
const context={}
vm.runInNewContext(fs.readFileSync(__dirname+'/tube/app/latency.js','utf8'),context)
function preset(remarks,n,net,security){
 const v={address:'s'+n+'.example.org',port:443,users:[{id:'sample',encryption:security==='none'?'mlkem768x25519plus.native.0rtt.example':'none'}]}
 const box={protocol:'vless',settings:{vnext:[v]},streamSettings:{security:security||'reality',network:net||'tcp',realitySettings:{serverName:'www.example.org',publicKey:'test'},grpcSettings:{serviceName:null},finalmask:{tcp:[{type:'fragment',settings:{}}]},sockopt:{dialerProxy:'unused'}}}
 return {remarks,outbounds:[box,box,{protocol:'freedom'}]}
}
const hy={remarks:'🇫🇮 Hysteria',outbounds:[{protocol:'hysteria',settings:{address:'h.example.org',port:443,version:2},streamSettings:{network:'hysteria',security:'tls',hysteriaSettings:{auth:'example'},tlsSettings:{serverName:'example.org',allowInsecure:true}}}]}
const text=JSON.stringify([preset('🇪🇺 Авто',1),preset('Auto',2),preset('🇩🇪 Example',3),preset('🇩🇪 Second',4,'grpc'),preset('🇩🇪 Duplicate',4,'grpc'),hy,preset('🇳🇱 Example',6,'tcp','none'),preset('осталось',7),preset('Поддержка',8)])
const entries=regional(text)
assert.deepEqual(entries.map(e=>e.name),['Германия · 1','Германия · 2','Финляндия','Нидерланды'])
assert.equal(new Set(entries.map(e=>e.key)).size,4)
const streams=entries.map(e=>core.config(e.raw,12345,'test','test').outbounds[0].streamSettings)
assert(!streams.some(s=>s.sockopt))
assert.equal(streams[0].finalmask.tcp[0].type,'fragment')
assert.equal(streams[1].network,'grpc')
assert.equal(streams[2].network,'hysteria')
assert(!streams[2].tlsSettings.allowInsecure)
assert.equal(streams[3].security,'none')
const short='hy2://example@example.org:443?sni=example.org#'+encodeURIComponent('🇫🇮 Example')
assert.equal(regional(short+'\n'+short.split('#')[0]+'#support').length,1)
;(async()=>{
 const src='https://example.org/sublink/abc',ident='a'.repeat(32)
 let calls=0
 const list=await load(src,ident,(s,id)=>{calls++;assert.equal(id,ident);assert.equal(s,src+'/json');return text})
 assert(list.full&&list.length===4&&calls===1)
 calls=0
 const retry=await load(src,ident,(s,id)=>{calls++;assert.equal(id,ident);if(s!==src)throw Error('offline');return short})
 assert.equal(retry.length,1);assert.equal(calls,2)
 calls=0
 await assert.rejects(load(src,ident,()=>{calls++;throw Object.assign(Error('denied'),{denied:true})}),/denied/)
 assert.equal(calls,1)
 let active=0,peak=0,total=0
 const ids=Array.from({length:43},(_,i)=>i)
 const ms=await context.measureAll(ids,async i=>{
  active++;peak=Math.max(peak,active)
  await new Promise(r=>setTimeout(r,3));active--
  if(i===41)throw Error('failed')
  return {ms:i===42?null:60-i}
 },()=>true,n=>{total=n})
 assert.equal(total,43);assert(peak<=6);assert.equal(ms[41],null)
 assert.equal(context.byPing(ids,ms)[0],40)
 let count=0
 await context.measureAll(ids,async()=>({ms:23}),()=>count<2,()=>count++)
 assert.equal(count,2)
 console.log('Regional list, selection, fallback, 43 latency results, cancellation OK')
})().catch(err=>{console.error(err);process.exit(1)})
