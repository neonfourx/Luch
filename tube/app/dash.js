'use strict'
function segments(buffer,t){
 var view=new DataView(buffer),pos=t.start
 function word(){var v=view.getUint32(pos);pos+=4;return v}
 function large(){return word()*4294967296+word()}
 var size=word()
 if(word()!==0x73696478||size<32||size+t.start>buffer.byteLength)throw Error('Некорректный индекс видео')
 var version=word()>>>24
 word()
 var scale=word(),time=version?large():word(),offset=t.start+size+(version?large():word())
 var count=word()&65535,result=[]
 if(!count||!scale||count*12>size)throw Error('Пустой индекс видео')
 for(var i=0;i<count;i++){
  var bytes=word(),duration=word();word()
  if(bytes>12000000||!duration||offset+bytes>t.size)throw Error('Повреждён сегмент')
  result.push({start:offset,end:offset+bytes-1,from:time/scale,to:(time+duration)/scale})
  offset+=bytes;time+=duration
 }
 return result
}
function dashPlayer(video,tracks,onError){
 var ms=new MediaSource(),objectUrl=URL.createObjectURL(ms),stopped=false,pipes=[],timer,ready=false
 function stop(){
  stopped=true;clearInterval(timer)
  pipes.forEach(function(p){if(p.xhr)p.xhr.abort()})
  URL.revokeObjectURL(objectUrl)
 }
 function fail(e){if(!stopped){stop();onError(e.message||'Ошибка дорожек')}}
 function read(p,start,end,done,tries){
  var x=p.xhr=new XMLHttpRequest()
  x.open('GET',p.track.src,true);x.responseType='arraybuffer';x.timeout=20000
  x.setRequestHeader('Range','bytes='+start+'-'+end)
  function retry(){
   if(stopped)return
   if(x.status===403)return fail(Error('YouTube закрыл доступ к сегменту'))
   if(!tries)return read(p,start,end,done,1)
   fail(Error('Сегмент недоступен · '+x.status))
  }
  x.ontimeout=x.onerror=retry
  x.onload=function(){
   if(stopped)return
   if(x.status!==206||!x.response||x.response.byteLength!==end-start+1)return retry()
   p.xhr=null
   try{done(x.response)}catch(e){fail(e)}
  }
  x.send()
 }
 function contains(ranges,t){
  for(var i=0;i<ranges.length;i++)if(ranges.start(i)<=t+0.03&&ranges.end(i)>t)return true
  return false
 }
 function pump(p){
  if(stopped||!ready||p.xhr||p.sb.updating||ms.readyState!=='open')return
  var t=video.currentTime,b=p.sb.buffered
  if(b.length&&b.start(0)<t-40){p.sb.remove(0,t-24);return}
  if(b.length&&b.end(b.length-1)>t+90){p.sb.remove(t+60,b.end(b.length-1)+1);return}
  for(var i=0;i<p.parts.length;i++){
   var seg=p.parts[i]
   if(seg.from>t+24)return
   if(seg.to<t+0.001||contains(b,(seg.from+seg.to)/2))continue
   read(p,seg.start,seg.end,function(bytes){p.sb.appendBuffer(bytes)})
   return
  }
 }
 function update(){
  if(stopped)return
  if(ms.readyState==='ended'&&video.seeking&&video.currentTime+30<ms.duration){
   var p=pipes[0]
   if(p&&!p.sb.updating&&p.sb.buffered.length&&!contains(p.sb.buffered,video.currentTime))p.sb.remove(0,p.sb.buffered.end(p.sb.buffered.length-1)+1)
  }
  if(ms.readyState!=='open')return
  try{
   if(!ready&&pipes.length===2&&pipes.every(function(p){return p.parts&&!p.sb.updating})){
    ms.duration=Math.max.apply(null,pipes.map(function(p){return p.parts[p.parts.length-1].to}))
    ready=true
   }
   pipes.forEach(pump)
   if(ready&&pipes.every(function(p){
    var last=p.parts[p.parts.length-1]
    return !p.xhr&&!p.sb.updating&&contains(p.sb.buffered,(last.from+last.to)/2)
   })&&video.currentTime+30>=ms.duration)ms.endOfStream()
  }catch(e){fail(e)}
 }
 ms.addEventListener('sourceopen',function(){
  if(stopped||pipes.length)return
  try{
   tracks.forEach(function(t){
    if(!MediaSource.isTypeSupported(t.mime))throw Error('Кодек не поддерживается')
    var p={track:t,sb:ms.addSourceBuffer(t.mime)};pipes.push(p)
    p.sb.addEventListener('updateend',update);p.sb.addEventListener('error',function(){fail(Error('Ошибка декодирования'))})
    read(p,0,t.end,function(bytes){p.parts=segments(bytes,t);p.sb.appendBuffer(bytes.slice(0,t.start))})
   })
   timer=setInterval(update,500)
  }catch(e){fail(e)}
 })
 video.src=objectUrl
 return stop
}
