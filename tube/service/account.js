'use strict'
const qs=require('querystring')
module.exports=function(request,local){
 let auth=null,pending=null
 async function post(path,data){
  const res=JSON.parse(await request('https://oauth2.googleapis.com/'+path,{form:qs.stringify(data)},0))
  if(res.error&&!['authorization_pending','slow_down'].includes(res.error))throw Error('Google: '+String(res.error).replace(/[^a-z_]/gi,'').slice(0,40))
  return res
 }
 async function api(path,params){
  if(!auth)throw Error('Войдите в Google')
  if(Date.now()>auth.until){
   if(!auth.refresh)throw Error('Войдите в Google ещё раз')
   let r=await post('token',Object.assign({},auth.keys,{grant_type:'refresh_token',refresh_token:auth.refresh}))
   auth.token=r.access_token;auth.until=Date.now()+r.expires_in*1000-60000
  }
  const res=JSON.parse(await request('https://www.googleapis.com/youtube/v3/'+path+'?'+qs.stringify(Object.assign({maxResults:24,part:'snippet'},params)),{bearer:auth.token},0))
  return res.items||[]
 }
 return async function(p){
  if(p.action==='logout'){pending=auth=null;return {}}
  if(p.action==='login'){
   let keys=p.keys
   if(!keys||!keys.client_id||!keys.client_secret)throw Error('Для входа нужен OAuth-клиент Google для ТВ')
   keys={client_id:keys.client_id,client_secret:keys.client_secret}
   let r=await post('device/code',{client_id:keys.client_id,scope:'https://www.googleapis.com/auth/youtube.readonly'})
   if(!r.device_code||!r.user_code)throw Error('Google: нет кода устройства')
   pending={keys,code:r.device_code,interval:r.interval||5,until:Date.now()+r.expires_in*1000}
   return {code:r.user_code,uri:r.verification_url||r.verification_uri,interval:pending.interval}
  }
  if(p.action==='poll'){
   if(!pending||Date.now()>pending.until)throw Error('Срок действия кода истёк')
   const saved=pending
   let r=await post('token',Object.assign({},saved.keys,{device_code:saved.code,grant_type:'urn:ietf:params:oauth:grant-type:device_code'}))
   if(pending!==saved)throw Error('Вход отменён')
   if(r.error){if(r.error==='slow_down')pending.interval+=5;return {interval:pending.interval}}
   if(!r.access_token)throw Error('Google: нет токена')
   auth={keys:saved.keys,token:r.access_token,refresh:r.refresh_token,until:Date.now()+r.expires_in*1000-60000}
   pending=null;return {ok:true}
  }
  let items
  if(p.action==='channels')items=await api('subscriptions',{mine:true,order:'alphabetical'})
  else if(p.action==='channel'&&/^UC[\w-]{22}$/.test(p.id))items=await api('playlistItems',{playlistId:'UU'+p.id.slice(2)})
  else items=await api('videos',{myRating:'like'})
  return {results:items.map(x=>{
   let s=x.snippet,id=s.resourceId&&(s.resourceId.videoId||s.resourceId.channelId)||x.id
   return {id,title:s.title,author:s.channelTitle,channel:p.action==='channels',image:local(((s.thumbnails||{}).medium||(s.thumbnails||{}).default||{}).url,'media')}
  })}
 }
}
