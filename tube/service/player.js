'use strict'

const clients=[
 {clientName:'IOS_PRODUCER',clientVersion:'0.147.945',deviceMake:'Apple',deviceModel:'iPhone16,2',osName:'iPhone',osVersion:'18.3.2.22D82'},
 {clientName:'IOS',clientVersion:'20.10.4',deviceModel:'iPhone16,2'},
 {clientName:'ANDROID_VR',clientVersion:'1.65.10',deviceModel:'Quest 3'}
]
function parsePage(page){
 const m=page.match(/ytInitialPlayerResponse\s*=\s*(\{[\s\S]*?\});\s*(?:<\/script>|var |window\.)/)
 return m?JSON.parse(m[1]):{}
}
function status(d){
 const st=(d.playabilityStatus||{}).status||'UNKNOWN'
 return ['OK','LOGIN_REQUIRED','UNPLAYABLE','ERROR','LIVE_STREAM_OFFLINE','AGE_CHECK_REQUIRED','CONTENT_CHECK_REQUIRED'].indexOf(st)>=0?st:'OTHER'
}
function checkMedia(stream){
 return new Promise((ok,no)=>{
  const timer=setTimeout(fail,5200)
  function fail(){clearTimeout(timer);no(Error('Нет данных видео'));stream.destroy()}
  stream.once('aborted',fail);stream.once('error',fail);stream.once('end',fail)
  stream.once('data',chunk=>{
   clearTimeout(timer)
   if(chunk.length&&/^video\/mp4/i.test(stream.headers['content-type']||''))ok()
   else no(Error('Нет данных MP4'))
   stream.destroy()
  })
 })
}
function track(f){
 return {url:f.url,mime:f.mimeType,start:Number(f.indexRange.start),end:Number(f.indexRange.end),size:Number(f.contentLength),height:f.height||0,width:f.width||0,fps:f.fps||0,bitrate:f.bitrate||0}
}
async function checkEnd(get,target,size){
 if(!size||size<4096)return
 const start=size-2048,s=await get(target,{range:'bytes='+start+'-'+(size-1),stream:true})
 const valid=s.statusCode===206&&String(s.headers['content-range']).indexOf('bytes '+start+'-')===0
 s.destroy()
 if(!valid)throw Error('RANGE'+s.statusCode)
}
async function inspectTrack(get,t){
 await checkEnd(get,t.url,t.size)
 const s=await get(t.url,{range:'bytes=0-'+t.end,stream:true})
 const valid=s.statusCode===206&&/^bytes 0-/.test(s.headers['content-range']||'')&&/^(video|audio)\/mp4/.test(s.headers['content-type']||'')
 s.destroy()
 if(!valid)throw Error('RANGE'+s.statusCode)
}
async function dash(adaptive,get,via,outcomes,quality){
 const available=adaptive.filter(f=>f.url&&f.indexRange&&f.initRange&&Number(f.contentLength)>0&&Number(f.indexRange.end)<2000000)
 const videos=available.filter(f=>/^video\/mp4;.*avc1/.test(f.mimeType)&&f.height<=1080&&f.width<=1920&&f.fps<=60).sort((a,b)=>b.width-a.width||b.height-a.height||b.fps-a.fps||b.bitrate-a.bitrate)
 const audio=available.filter(f=>/^audio\/mp4;.*mp4a/.test(f.mimeType)).sort((a,b)=>b.bitrate-a.bitrate)
 if(!videos.length||!audio.length){outcomes.push('V'+videos.length+'A'+audio.length);return}
 const bestAudio=audio.find(f=>f.audioTrack&&f.audioTrack.audioIsDefault)||audio.find(f=>!f.audioTrack)||audio[0]
 const cap=quality===480?854:quality===720?1280:1920
 const video=videos.find(f=>f.width<=cap&&f.height<=quality)||videos[videos.length-1]
 const tracks=[track(video),track(bestAudio)]
 await Promise.all(tracks.map(t=>inspectTrack(get,t)))
 return {kind:'dash',tracks,via,outcomes}
}
module.exports=async function resolveVideo(request,via,id,fast,quality){
 if(![480,720,1080].includes(quality))quality=1080
 if(!/^[\w-]{11}$/.test(id))throw Error('Неверный ID')
 const end=Date.now()+(fast?31000:49000)
 const get=(target,options)=>{
  if(Date.now()>end)throw Error('TIMEOUT')
  return request(target,Object.assign({via,timeout:Math.min(end-Date.now()+1,fast?6000:10000)},options),2)
 }
 const outcomes=[]
 for(const client of (fast?clients.slice(0,2):clients.concat([null]))){
  try{
   const data=client?JSON.parse(await get('https://www.youtube.com/youtubei/v1/player?prettyPrint=false',{body:JSON.stringify({context:{client},videoId:id})})):parsePage(await get('https://www.youtube.com/watch?v='+id))
   const state=status(data)
   outcomes.push(state)
   if(state!=='OK'||data.videoDetails&&data.videoDetails.videoId!==id)continue
   const media=data.streamingData||{}
   const formats=media.formats||[],adaptive=media.adaptiveFormats||[]
   if(!formats.some(f=>f.url)&&!media.hlsManifestUrl){
    if(formats.some(f=>f.signatureCipher||f.cipher))outcomes.push('SIGNED')
    if(adaptive.some(f=>f.url))outcomes.push('ADAPTIVE')
    if(media.serverAbrStreamingUrl)outcomes.push('ABR')
    if(!formats.length&&!adaptive.length&&!media.serverAbrStreamingUrl)outcomes.push('EMPTY')
   }
   function record(e){outcomes.push(/^(HTTP |RANGE)\d{3}$/.test(e.message)?e.message:'NETWORK')}
   const muxed=formats.filter(f=>f.url&&/^video\/mp4/.test(f.mimeType)&&f.audioChannels!==0).sort((a,b)=>b.height-a.height)
   for(const mp4 of muxed.slice(0,2)){
    try{
     const part=await get(mp4.url,{range:'bytes=0-2047',stream:true})
     const length=Number(mp4.contentLength)||Number((part.headers['content-range']||'').split('/')[1])
     await checkMedia(part)
     await checkEnd(get,mp4.url,length)
     return {kind:'media',target:mp4.url,via,outcomes}
    }catch(e){record(e)}
   }
   if(adaptive.some(f=>f.url)){
    try{
     const pair=await dash(adaptive,get,via,outcomes,quality)
     if(pair)return pair
    }catch(e){record(e)}
   }
   if(media.hlsManifestUrl){
    outcomes.push('HLS');const playlist=await get(media.hlsManifestUrl)
    if(playlist.startsWith('#EXTM3U'))return {kind:'list',target:media.hlsManifestUrl,via,outcomes}
   }
  }catch(e){outcomes.push(/^(HTTP |RANGE)\d{3}$/.test(e.message)?e.message:'NETWORK')}
 }
 const error=Error(outcomes.includes('HTTP 403')?'YouTube ограничил доступ к потоку':outcomes.includes('OK')?'Нет совместимого потока':outcomes.includes('LOGIN_REQUIRED')?'YouTube требует вход для этого подключения':'Не удалось получить видео')
 error.outcomes=outcomes
 throw error
}
