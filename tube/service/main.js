'use strict'
const Service=require('webos-service'),svc=new Service('tv.local.luch.link',null,{idleTimer:90})
const http=require('http'),https=require('https'),url=require('url'),fs=require('fs'),ProxyAgent=require('https-proxy-agent'),core=require('./core')
const random=()=>require('crypto').randomBytes(18).toString('hex')
const ca=fs.readFileSync(__dirname+'/cacert.pem'),key=random(),routes=new Map()
let proxy,child,reason,active=Date.now(),base
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
function stop(){mediaCache.clear();if(child)child.kill();child=null;pool=null;proxy=null;for(const [id,item] of routes)if(!/ytimg\.com|ggpht\.com|googleusercontent\.com/.test(url.parse(item.target).hostname))routes.delete(id)}
process.on('exit',stop)
process.on('SIGTERM',()=>process.exit())
setInterval(()=>{if(Date.now()-active>60000)stop()},10000)
function listen(server){return new Promise((ok,no)=>{server.once('error',no);server.listen(0,'127.0.0.1',()=>ok(server.address().port))})}
let pool=null,starting=null
async function openPool(entries){
 stop()
 const state=await require('./pool')(entries,random)
 if(entries!==choices)throw Error('Список обновился')
 const c=child=require('child_process').spawn(__dirname+'/xray',['run','-c','stdin:'],{env:Object.assign({},process.env,{SSL_CERT_FILE:__dirname+'/cacert.pem'}),stdio:['pipe','ignore','ignore']})
 reason='Xray не запустился'
 c.stdin.on('error',()=>{})
 function lost(){if(child===c){reason='Xray остановлен';child=null;proxy=null;pool=null}}
 c.on('error',lost);c.on('exit',lost)
 c.stdin.end(JSON.stringify(state.config))
 const port=state.config.inbounds[0].port
 for(let n=0;n<50&&child===c;n++){
  await sleep(120)
  const ready=await new Promise(ok=>{
   const s=require('net').connect(port,'127.0.0.1')
   s.on('error',()=>ok(false));s.once('connect',()=>{s.destroy();ok(true)})
  })
  if(ready&&child===c){pool={entries,endpoints:state.endpoints};return}
 }
 if(c===child)stop()
 throw Error(reason)
}
async function endpoint(index){
 const entries=choices
 if(!child||!pool||pool.entries!==entries){
  if(!starting)starting=openPool(entries)
  const job=starting
  try{await job}finally{if(starting===job)starting=null}
 }
 if(!child||!pool||pool.entries!==choices||entries!==choices)throw Error('Откройте список серверов заново')
 return pool.endpoints[index]
}
async function choose(p){
 if(!ticket||p.ticket!==ticket||!Array.isArray(p.indices)||!p.indices.length||p.indices.length>3||p.indices.some(i=>!Number.isInteger(i)||!choices[i]))throw Error('Обновите список')
 return new Promise((ok,no)=>{
  let waiting=p.indices.length,done=false
  p.indices.forEach(async index=>{
   try{
    const via=await endpoint(index)
    await request('https://www.youtube.com/generate_204',{via,timeout:8500},1)
    if(done||ticket!==p.ticket||!pool||pool.endpoints[index]!==via)return
    done=true;proxy=via;ok({index})
   }catch(e){}finally{
    if(!--waiting&&!done)no(Error('Нет связи'))
   }
  })
 })
}
async function start(index){
 const via=await endpoint(index)
 await request('https://www.youtube.com/generate_204',{via,timeout:8500},2)
 if(!pool||pool.endpoints[index]!==via)throw Error('Сессия изменена')
 proxy=via
}
function request(target,opts,redirects){
 return new Promise((ok,no)=>{
  const via=opts.via||proxy
  if(!via)return no(Error(reason||'Подключите профиль'))
  let a=url.parse(target)
  const google=a.hostname==='oauth2.googleapis.com'||a.hostname==='www.googleapis.com'
  if((opts.form||opts.bearer)&&!google)return no(Error('Недопустимый адрес'))
  if(a.protocol!=='https:'||!google&&!/(^|\.)(youtube\.com|googlevideo\.com|ytimg\.com|ggpht\.com|googleusercontent\.com)$/.test(a.hostname)||a.auth||a.port)return no(Error('Недопустимый адрес видео'))
  let headers={'User-Agent':'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36','Accept-Language':'ru,en;q=0.8'}
  if(opts.body){headers['Content-Type']='application/json';headers['Content-Length']=Buffer.byteLength(opts.body)}
  if(opts.form){headers['Content-Type']='application/x-www-form-urlencoded';headers['Content-Length']=Buffer.byteLength(opts.form)}
  if(opts.bearer)headers.Authorization='Bearer '+opts.bearer
  if(opts.range)headers.Range=opts.range
  let deadline=setTimeout(()=>{no(Error('Время ожидания истекло'));req.destroy()},opts.timeout||19000)
  let req=https.request({hostname:a.hostname,path:a.path,headers,ca,method:opts.body||opts.form?'POST':'GET',agent:new ProxyAgent(via)},res=>{
   clearTimeout(deadline)
   if(res.statusCode>=300&&res.statusCode<400&&res.headers.location&&redirects>0){res.resume();return ok(request(url.resolve(target,res.headers.location),opts,redirects-1))}
   if(res.statusCode>=300&&!(opts.form&&[400,403,428].includes(res.statusCode))){res.resume();return no(Error('HTTP '+res.statusCode))}
   if(opts.check){res.resume();return res.statusCode===204?ok(true):no(Error('Нет связи с YouTube'))}
   if(opts.stream){res.on('error',()=>{});return ok(res)}
   let data='';res.setEncoding('utf8');res.on('data',x=>{data+=x;if(data.length>8000000){res.destroy();no(Error('Большой ответ'))}})
   res.on('aborted',()=>no(Error('Обрыв соединения')));res.on('end',()=>ok(data));res.on('error',()=>no(Error('Обрыв соединения')))
  })
  req.setTimeout(opts.timeout||18000,()=>req.destroy());req.on('error',e=>{clearTimeout(deadline);no(Error('Соединение: '+(e.code||'ошибка TLS')))});req.end(opts.form||opts.body)
 })
}
function local(target,kind){
 let id=random();routes.set(id,{target,kind,via:kind==='media'&& !/googlevideo\.com$/.test(url.parse(target).hostname)?null:proxy});if(routes.size>3000)routes.delete(routes.keys().next().value)
 return base+id+(kind==='list'?'.m3u8':'')
}
const server=http.createServer(async(req,res)=>{
 let path=req.url.split('?')[0],r=routes.get(path.slice(key.length+2).replace(/\.m3u8$/,''))
 if(!path.startsWith('/'+key+'/')||!r){res.writeHead(404);return res.end()}
 active=Date.now();res.setHeader('Access-Control-Allow-Origin','*')
 if(req.method==='OPTIONS'){
  res.setHeader('Access-Control-Allow-Headers','Range')
  res.setHeader('Access-Control-Allow-Methods','GET, OPTIONS')
  res.writeHead(204);return res.end()
 }
 try{
  if(r.kind==='list'){
   let data=await request(r.target,{via:r.via},4)
   if(!data.startsWith('#EXTM3U'))throw Error()
   const rewrite=x=>local(url.resolve(r.target,x),/\.m3u8|\/playlist\//.test(x)?'list':'media')
   res.setHeader('Content-Type','application/vnd.apple.mpegurl')
   return res.end(data.split(/\r?\n/).map(x=>!x||x[0]==='#'?x.replace(/URI="([^"]+)"/g,(m,u)=>'URI="'+rewrite(u)+'"'):rewrite(x)).join('\n'))
  }
  let s
  for(let n=0;n<2;n++){
   try{s=await request(r.target,{via:r.via,stream:true,range:req.headers.range},4);break}
   catch(e){if(n||!r.via||/^HTTP 4/.test(e.message))throw e;await sleep(350)}
  }
  if(res.destroyed){s.destroy();return}
  for(let k of ['content-length','content-type','content-range','accept-ranges'])if(s.headers[k])res.setHeader(k,s.headers[k])
  res.writeHead(s.statusCode);res.on('close',()=>s.destroy());s.on('error',()=>res.destroy());s.pipe(res)
 }catch(e){
  for(const [id,rec] of mediaCache)if(rec.result.target===r.target||(rec.result.tracks||[]).some(t=>t.url===r.target))mediaCache.delete(id)
  if(!res.headersSent)res.writeHead(/^HTTP [45]\d{2}$/.test(e.message)?Number(e.message.slice(5)):502)
  res.end()
 }
})
const ready=listen(server).then(p=>{base='http://127.0.0.1:'+p+'/'+key+'/'})
const mediaCache=new Map()
function remember(id,result){
 if(result.kind==='list')return
 mediaCache.set(id,{result,until:Date.now()+900000})
 if(mediaCache.size>16)mediaCache.delete(mediaCache.keys().next().value)
}
const resolveVideo=require('./player')
function useStream(result){
 const index=pool?pool.endpoints.indexOf(result.via):-1
 if(index<0)throw Error('Сессия изменена')
 proxy=result.via
 if(result.kind==='dash'){
  const tracks=result.tracks.map(t=>({src:local(t.url,'track'),mime:t.mime,start:t.start,end:t.end,size:t.size,height:t.height,width:t.width,fps:t.fps,bitrate:t.bitrate}))
  return {src:tracks[0].src,tracks,index,kind:'DASH',outcomes:result.outcomes}
 }
 return {src:local(result.target,result.kind),kind:result.kind==='list'?'HLS':'MP4',index,outcomes:result.outcomes}
}
async function play(id,fresh,quality){
 const cacheKey=id+":"+(quality||1080)
 if(!proxy)throw Error('Выберите сервер')
 const recent=mediaCache.get(cacheKey)
 if(!fresh&&recent&&recent.until>Date.now()&&recent.result.via===proxy)return useStream(recent.result)
 const resolved=await resolveVideo(request,proxy,id,false,quality)
 if(resolved.via!==proxy)throw Error('Соединение изменено')
 remember(cacheKey,resolved)
 return useStream(resolved)
}
async function sample(p){
 const before=proxy
 if(p.ticket!==ticket||!Array.isArray(p.indices)||!p.indices.length||p.indices.length>3||p.indices.some(i=>!Number.isInteger(i)||!choices[i]))throw Error('Обновите список серверов')
 const entries=choices
 const attempts=await Promise.all(p.indices.map(async index=>{
  try{
   const via=await endpoint(index)
   const result=await resolveVideo(request,via,p.id,p.fast===true,p.quality)
   return {index,result,outcomes:result.outcomes}
  }catch(e){return {index,outcomes:e.outcomes||['OFFLINE']}}
 }))
 if(entries!==choices||p.ticket!==ticket||before!==proxy)throw Error('Список обновился')
 const stats=attempts.map(v=>({index:v.index,outcomes:v.outcomes}))
 const found=attempts.find(a=>a.result)
 if(found)remember(p.id+":"+(p.quality||1080),found.result)
 return found?Object.assign({stats},useStream(found.result)):{stats}
}
// Probe YouTube via each private loopback endpoint. Probing never switches the live route.
let pending=null
async function measure(p){
 if(!ticket||p.ticket!==ticket||!Number.isInteger(p.index)||!choices[p.index])throw Error('Обновите список')
 const via=await endpoint(p.index),start=process.hrtime()
 let ms=null
 try{
  await request('https://www.youtube.com/generate_204',{via,timeout:3900,check:true},0)
  const t=process.hrtime(start)
  ms=Math.max(1,Math.round(t[0]*1000+t[1]/1e6))
 }catch(e){}
 if(ticket!==p.ticket||!pool||pool.endpoints[p.index]!==via)throw Error('Список изменился')
 return {ms}
}
async function preview(p){
 if(!ticket||p.ticket!==ticket||!Number.isInteger(p.index)||!choices[p.index])throw Error('Обновите список')
 const via=await endpoint(p.index)
 const results=core.search(await request('https://www.youtube.com/results?search_query='+encodeURIComponent(p.q),{via,timeout:8500},1))
 if(!results.length||ticket!==p.ticket||!pool||pool.endpoints[p.index]!==via)throw Error('Поиск не отвечает')
 const token=random()
 pending={token,via,results,ticket,index:p.index}
 return {token}
}
function apply(p){
 const x=pending
 if(!ticket||!x||ticket!==p.ticket||ticket!==x.ticket||p.token!==x.token||!pool||pool.endpoints[x.index]!==x.via)throw Error('Список изменился')
 pending=null;proxy=x.via
 x.results.forEach(v=>v.image=local('https://i.ytimg.com/vi/'+v.id+'/mqdefault.jpg','media'))
 return {index:x.index,results:x.results}
}
let authHandler;function account(p){if(!authHandler&&p.action==='logout')return {};if(!authHandler)authHandler=require('./account')(request,local);return authHandler(p)}
let owner=''
let revision=0,choices=[],ticket=''
svc.register('command' ,async m=>{
 try{
  await ready;active=Date.now()
  let p=m.payload,d={}
  if(typeof p.luchId!=='string'||!/^[a-f0-9]{32}$/.test(p.luchId))throw Error('Нет сессии')
  if(p.action==='health')d={ready:true}
  else if(p.action==='list'){
    const serial=++revision
    if(owner!==p.luchId){await account({action:'logout'});stop();routes.clear();choices=[];ticket='';owner=p.luchId}
    const fetch=require('./subscription')
    let next=p.regional?await require('./regions').load(p.raw.trim(),p.hwid,fetch):require('./choices')(await fetch(p.raw.trim(),p.hwid))
    if(p.regional&&choices.full&&!next.full&&choices.length>next.length)throw Error('Полный список временно недоступен')
    if(serial!==revision||owner!==p.luchId)throw Error('Обновление отменено')
    const changed=choices.length!==next.length||next.some((x,i)=>x.raw!==choices[i].raw||x.name!==choices[i].name)
    if(changed)choices=next
    ticket=random();pending=null;d={ticket,names:choices.map(x=>x.name)}
    if(p.regional){
     d.full=!!choices.full;d.keys=choices.map(x=>x.key);d.areas=choices.map(x=>x.area)
     d.changed=!!(pool&&pool.entries!==choices)
    }
  }else if(p.luchId!==owner)throw Error('Откройте список серверов заново')
  else if(p.action==='measure')d=await measure(p)
  else if(p.action==='preview')d=await preview(p)
  else if(p.action==='apply')d=apply(p)
  else if(p.action==='choose')d=await choose(p)
  else if(p.action==='latency'){
    if(p.ticket!==ticket||!Number.isInteger(p.index)||!choices[p.index])throw Error('Обновите список')
    d=await require('./ping')(choices[p.index].raw)
  }else if(['login','poll','logout','likes','channels','channel'].includes(p.action))d=await account(p)
  else if(p.action==='library'){
    d.results=p.items.slice(0,60).filter(v=>/^[\w-]{11}$/.test(v.id)).map(v=>({id:v.id,title:v.title,author:v.author,time:v.time,image:local('https://i.ytimg.com/vi/'+v.id+'/mqdefault.jpg','media')}))
  }else if(p.action==='start'){
    if(p.ticket!==ticket||!Number.isInteger(p.index)||!choices[p.index])throw Error('Загрузите список заново')
    await start(p.index)
  }
  else if(p.action==='stop'){await account({action:"logout"});stop();routes.clear();revision++;choices=[];ticket=''}
  else if(p.action==='search'){
   let results=core.search(await request('https://www.youtube.com/results?search_query='+encodeURIComponent(p.q),{},3))
   results.forEach(v=>v.image=local('https://i.ytimg.com/vi/'+v.id+'/mqdefault.jpg','media'));d.results=results
  }else if(p.action==='probe'){
   const prev=proxy
   try{d=await play('aqz-KE-bpKQ',false,p.quality);d.scope='long'}
   catch(e){
    if(!prev||prev!==proxy)throw e
    d=await play('jNQXAC9IVRw',false,p.quality);d.scope='short'
   }
  }
  else if(p.action==='sample')d=await sample(p)
  else if(p.action==='play')d=await play(p.id,p.fresh===true,p.quality)
  else if(p.action==='ping'){
   d={online:!!proxy,index:pool?pool.endpoints.indexOf(proxy):-1,valid:ticket}
   if(p.verify&&proxy){
    try{await request('https://www.youtube.com/generate_204',{check:true,timeout:4000},0)}
    catch(e){d.online=false}
   }
  }
  else if(!proxy)throw Error('Соединение закрыто')
  m.respond({returnValue:true,data:d})
 }catch(e){m.respond({returnValue:true,outcomes:e.outcomes,problem:/^[А-ЯЁ]|^Google: |^HTTP |^YouTube |^Xray /.test(e.message)?e.message:'Ошибка профиля или ответа сервера'})}
})
