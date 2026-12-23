'use strict'
module.exports=function(raw){
 const s=require('./core').config(raw,10000,'x','y').outbounds[0].settings
 return new Promise(resolve=>{
  const begin=process.hrtime(),sock=require('net').connect(s.port,s.address)
  function finish(ok){const t=process.hrtime(begin);sock.destroy();resolve({ms:ok?Math.max(1,Math.round(t[0]*1000+t[1]/1e6)):null})}
  sock.setTimeout(4000)
  sock.once('connect',()=>finish(true));sock.once('timeout',()=>finish(false));sock.once('error',()=>finish(false))
 })
}
