'use strict'
const url=require('url')
function config(raw,port,user,pass){
 const wrap=out=>({log:{loglevel:'none'},inbounds:[{listen:'127.0.0.1',port,protocol:'http',settings:{accounts:[{user,pass}]}}],outbounds:[out]})
 if(/^(hysteria2|hy2):\/\//i.test(raw)){
  const a=url.parse(raw,true),q=a.query
  if(!a.hostname||!a.auth||q.obfs||q.pinSHA256||q.pinSHA256Hash)throw Error('Неподдерживаемый профиль Hysteria')
  return wrap({protocol:'hysteria',settings:{version:2,address:a.hostname,port:Number(a.port||443)},streamSettings:{network:'hysteria',security:'tls',tlsSettings:{serverName:q.sni||a.hostname,alpn:['h3']},hysteriaSettings:{version:2,auth:a.auth}}})
 }
 let box
 if(/^vless:\/\//i.test(raw)){
  const a=url.parse(raw,true),q=a.query
  if(q.security==='none'&&['tcp','raw',undefined].includes(q.type)&&typeof q.encryption==='string'&&q.encryption.length>20&&a.hostname&&a.auth&&a.port){
   return wrap({protocol:'vless',settings:{address:a.hostname,port:+a.port,id:a.auth,encryption:q.encryption,flow:q.flow||''},streamSettings:{network:'tcp',security:'none'}})
  }
  if(q.security!=='reality'||!['raw','tcp',undefined].includes(q.type))throw Error('Нужен VLESS TCP REALITY')
  box={protocol:'vless',settings:{vnext:[{address:a.hostname,port:+a.port,users:[{id:a.auth,flow:q.flow,encryption:q.encryption}]}]},streamSettings:{network:'tcp',security:'reality',realitySettings:{serverName:q.sni,publicKey:q.pbk,fingerprint:q.fp,shortId:q.sid,spiderX:q.spx}}}
 }else{
  let d
  try{d=JSON.parse(raw)}catch(e){throw Error('Вставьте JSON Xray или ссылку vless://')}
  if(!Array.isArray(d)&&d.protocol&&d.settings&&d.streamSettings){
   const s=d.streamSettings,x=d.settings,v=x.vnext?x.vnext[0]:x,u=v.users?v.users[0]:v
   if(!v.address||!Number.isInteger(+v.port)||+v.port<1||+v.port>65535)throw Error('Нет адреса')
   if(d.protocol==='hysteria'&&s.network==='hysteria'&&s.security==='tls'&&s.hysteriaSettings&&s.hysteriaSettings.auth&&s.tlsSettings){
    return wrap({protocol:'hysteria',settings:{version:2,address:v.address,port:+v.port},streamSettings:{
     network:'hysteria',security:'tls',tlsSettings:{serverName:s.tlsSettings.serverName||v.address,alpn:['h3']},
     hysteriaSettings:{version:2,auth:s.hysteriaSettings.auth}}})
   }
   if(d.protocol!=='vless'||!u.id||!['tcp','raw','grpc',undefined].includes(s.network))throw Error('Неподдерживаемый тип')
   const stream={network:s.network==='grpc'?'grpc':'tcp',security:s.security},r=s.realitySettings
   if(s.security==='reality'&&r&&r.serverName&&(r.publicKey||r.password)){
    stream.realitySettings={serverName:r.serverName,password:r.password||r.publicKey,shortId:r.shortId||'',fingerprint:r.fingerprint||'chrome',spiderX:r.spiderX||'/'}
    if(s.network==='grpc'){
     const g=s.grpcSettings||{}
     stream.grpcSettings={serviceName:g.serviceName||'',authority:g.authority||'',multiMode:g.multiMode===true||g.mode===true}
    }
   }else if(!(s.security==='none'&&stream.network==='tcp'&&/^mlkem768x25519plus\./.test(u.encryption)))throw Error('Неподдерживаемое соединение')
   if(s.finalmask&&s.finalmask.tcp){
    const chain=s.finalmask.tcp
    if(!Array.isArray(chain)||chain.length>5||!chain.every(m=>['fragment','header-custom','xmc'].includes(m.type))||JSON.stringify(chain).length>16384)throw Error('Неизвестный формат потока')
    stream.finalmask={tcp:chain.map(m=>({type:m.type,settings:m.settings}))}
   }
   return wrap({protocol:'vless',settings:{address:v.address,port:+v.port,id:u.id,encryption:u.encryption||'none',flow:u.flow||''},streamSettings:stream})
  }
  ;(Array.isArray(d)?d:[d]).some(item=>{
    box=(item.outbounds||[item]).find(o=>o.protocol==='vless' && o.streamSettings && o.streamSettings.security==='reality' && ['tcp','raw',undefined].includes(o.streamSettings.network))
    return box
  })
 }
 if(!box)throw Error('Профиль VLESS TCP REALITY не найден')
 let v=box.settings.vnext?box.settings.vnext[0]:box.settings,u=v.users?v.users[0]:v,r=box.streamSettings.realitySettings
 if(!v.address||!v.port||!u.id||!r.serverName||!(r.publicKey||r.password))throw Error('Профиль неполный')
 return {log:{loglevel:'none'},inbounds:[{listen:'127.0.0.1',port,protocol:'http',settings:{accounts:[{user,pass}]}}],outbounds:[{protocol:'vless',settings:{address:v.address,port:Number(v.port),id:u.id,encryption:u.encryption||'none',flow:u.flow||''},streamSettings:{network:'tcp',security:'reality',realitySettings:{serverName:r.serverName,password:r.password||r.publicKey,shortId:r.shortId||'',fingerprint:r.fingerprint||'chrome',spiderX:r.spiderX||'/'}}}]}
}
function search(html){
 const match=html.match(/(?:var )?ytInitialData\s*=\s*(\{[\s\S]*?\});\s*<\/script>/)
 if(!match)throw Error('YouTube не вернул страницу результатов')
 const out=[],seen={}
 function walk(o){
  if(!o||typeof o!=='object'||out.length>=24)return
  let v=o.videoRenderer
  if(v && /^[\w-]{11}$/.test(v.videoId)&&!seen[v.videoId]){
   const str=x=>x&&(x.simpleText||(x.runs||[]).map(t=>t.text).join(''))||''
   seen[v.videoId]=true;out.push({id:v.videoId,title:str(v.title),author:str(v.ownerText),time:str(v.lengthText)})
  }else Object.keys(o).forEach(k=>walk(o[k]))
 }
 walk(JSON.parse(match[1]));return out
}
module.exports={config,search}
