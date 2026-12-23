'use strict'
const core=require('./core')
module.exports=function(raw){
 const choices=[]
 function add(item,label){
  try{
   const str=typeof item==='string'?item:JSON.stringify(item)
   core.config(str,10000,'test','test')
   const name=String(label||'Сервер '+(choices.length+1)).replace(/https?:\/\/\S+/g,'').slice(0,72)
   choices.push({name,raw:str})
  }catch(e){}
 }
 if(/^[\[{]/.test(raw)){
  const data=JSON.parse(raw)
  for(const entry of Array.isArray(data)?data:[data]){
   const boxes=(entry.outbounds||[entry]).filter(b=>b.protocol==='vless')
   for(const box of boxes){
    const vs=(box.settings||{}).vnext||[box.settings]
    vs.forEach((v,i)=>{
     const name=[entry.remarks||entry.name,(!entry.remarks||boxes.length>1)?box.tag:'',vs.length>1?'#'+(i+1):''].filter(Boolean).join(' · ')
     add(Object.assign({},box,{settings:v&&v.users?{vnext:[v]}:v}),name)
    })
   }
  }
 }else for(const line of raw.split(/\s+/)){
  if(!/^(vless|hy2|hysteria2):\/\//.test(line))continue
  let label=''
  try{label=decodeURIComponent(line.split('#')[1]||'')}catch(e){}
  add(line,label)
 }
 if(!choices.length)throw Error('Нет совместимых серверов')
 return choices
}
