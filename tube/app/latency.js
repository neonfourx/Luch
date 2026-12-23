'use strict'
// Time the HTTPS path through each location, keeping a bounded number of requests in flight.
async function measureAll(indices,probe,running,progress){
 var cursor=0,count=0,values=[]
 async function worker(){
  while(cursor<indices.length&&running()){
   var i=indices[cursor++],v=null
   try{var r=await probe(i);if(r&&Number.isFinite(r.ms)&&r.ms>0)v=r.ms}catch(e){}
   if(!running())return
   values[i]=v
   progress(++count,i,v)
  }
 }
 var tasks=[]
 for(var n=0;n<Math.min(6,indices.length);n++)tasks.push(worker())
 await Promise.all(tasks)
 return values
}
function byPing(indices,ms){
 return indices.slice().sort(function(a,b){
  return (ms[a]||Infinity)-(ms[b]||Infinity)||a-b
 })
}
