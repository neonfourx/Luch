'use strict'
const http=require('http'),core=require('./core')
function reserve(){
 return new Promise((ok,no)=>{
  const s=http.createServer()
  s.once('error',no)
  s.listen(0,'127.0.0.1',()=>ok(s))
 })
}
module.exports=async function build(entries,random){
 const config={log:{loglevel:'none'},inbounds:[],outbounds:[],routing:{rules:[]}}
 const held=[],endpoints=[]
 try{
  for(const entry of entries){
   const s=await reserve();held.push(s)
   const user=random(),pass=random(),port=s.address().port
   const c=core.config(entry.raw,port,user,pass)
   const tag='route'+held.length
   config.inbounds.push(Object.assign({tag:'in'+tag},c.inbounds[0]))
   config.outbounds.push(Object.assign({tag},c.outbounds[0]))
   config.routing.rules.push({type:'field',inboundTag:['in'+tag],outboundTag:tag})
   endpoints.push('http://'+user+':'+pass+'@127.0.0.1:'+port)
  }
  return {config,endpoints}
 }finally{held.forEach(s=>s.close())}
}
