'use strict'
const assert=require('assert'), stream=require('stream')
const resolveVideo=require('./tube/service/player')
const source=[{width:1280,height:720,fps:60},{width:854,height:480,fps:30},{width:1920,height:1080,fps:60},{width:3840,height:2160,fps:60},{}]
const adaptiveFormats=source.map((v,i)=>Object.assign({url:'https://test.googlevideo.com/'+i,mimeType:v.width?'video/mp4; codecs="avc1.64002A"':'audio/mp4; codecs="mp4a.40.2"',contentLength:'65536',initRange:{start:'0',end:'99'},indexRange:{start:'100',end:'200'}},v))
async function get(url,opts){
 if(opts.body)return JSON.stringify({playabilityStatus:{status:'OK'},streamingData:{adaptiveFormats}})
 const s=new stream.PassThrough()
 s.statusCode=206
 s.headers={'content-range':opts.range.replace('=',' ')+'/65536','content-type':url.endsWith('4')?'audio/mp4':'video/mp4'}
 return s
}
;(async()=>{
 for(const q of [undefined,1080,720,480]){
  const pair=await resolveVideo(get,'test','aqz-KE-bpKQ',true,q)
  assert.equal(pair.tracks[0].height,q||1080)
  assert.equal(pair.tracks[0].fps,q===480?30:60)
  assert.equal(pair.tracks[1].height,0)
 }
 console.log('Quality and frame rate OK')
})().catch(e=>{console.error(e);process.exit(1)})
