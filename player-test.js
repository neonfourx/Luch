const assert=require('assert'),stream=require('stream'),resolve=require('./tube/service/player')
const id='aqz-KE-bpKQ'
async function test(){
 let first=true
 const data=await resolve(async(url,opts)=>{
  assert.strictEqual(opts.via,'proxy')
  if(first){first=false;return JSON.stringify({playabilityStatus:{status:'OK'},streamingData:{formats:[{url:'https://test.googlevideo.com/video',mimeType:'video/mp4'}]}})}
  assert.equal(opts.range,'bytes=0-2047')
  const s=new stream.PassThrough()
  s.headers={'content-type':'video/mp4'}
  s.end('mock-test')
  return s
 },'proxy',id,true)
 assert.equal(data.kind,'media')
 await assert.rejects(resolve(async()=>JSON.stringify({playabilityStatus:{status:'LOGIN_REQUIRED'}}),'proxy',id,true),/вход/)
 await assert.rejects(resolve(async()=>JSON.stringify({playabilityStatus:{status:'OK'},streamingData:{formats:[{signatureCipher:'mock'}]}}),'proxy',id,true),/совместимого потока/)
 const candidate=await resolve(async(url,opts)=>{
  if(opts.body)return JSON.stringify({playabilityStatus:{status:'OK'},streamingData:{formats:[{url:'https://test.googlevideo.com/video',mimeType:'video/mp4',contentLength:'1000000'}],hlsManifestUrl:'https://test.googlevideo.com/list'}})
  if(url.endsWith('/list'))return '#EXTM3U\n'
  if(opts.range!=='bytes=0-2047')throw Error('HTTP 403')
  const s=new stream.PassThrough()
  s.headers={'content-type':'video/mp4'}
  s.end('mock-test')
  return s
 },'proxy',id,true)
 assert.equal(candidate.kind,'list')
 assert(candidate.outcomes.includes('HTTP 403'))
 const build=require('./tube/service/pool')
 const items=Array(85).fill({raw:'vless://test@example.org:443?security=reality&type=tcp&pbk=x&sni=example.org'})
 const pool=await build(items,()=>require('crypto').randomBytes(8).toString('hex'))
 assert.equal(new Set(pool.config.inbounds.map(x=>x.port)).size,85)
 pool.config.routing.rules.forEach((rule,i)=>{
  assert.deepEqual(rule.inboundTag,[pool.config.inbounds[i].tag])
  assert.equal(rule.outboundTag,pool.config.outbounds[i].tag)
  assert.equal(pool.config.inbounds[i].listen,'127.0.0.1')
 })
 console.log('Pool, MP4, errors OK')
}
test().catch(e=>{console.error(e);process.exit(1)})
