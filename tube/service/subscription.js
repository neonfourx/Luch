'use strict'
const https=require('https'),fs=require('fs'),ca=fs.readFileSync(__dirname+'/cacert.pem')
module.exports=function(raw,id,timeout){
 if(!/^https:\/\//.test(raw))return Promise.resolve(raw)
 if(!/^https:\/\/[a-z0-9.-]+\/[a-zA-Z0-9_?&=.%+\/-]+$/i.test(raw)||!/^\w{32}$/.test(id))throw Error('Проверьте ссылку подписки')
 return new Promise((resolve,reject)=>{
 let timer=setTimeout(()=>{fail();req.destroy()},timeout||16000)
 function ok(x){clearTimeout(timer);resolve(x)}
 function no(x){clearTimeout(timer);reject(x)}
 const fail=()=>no(Error('Не удалось загрузить подписку по HTTPS'))
 const a=require('url').parse(raw)
 const req=https.get({hostname:a.hostname,path:a.path,ca,headers:{'User-Agent':'Luch/0.1.2','X-Hwid':id,'X-Device-OS':'webOS','X-Ver-OS':'5.6.2','X-Device-Model':'LG TV','Accept':'application/json, text/plain'}},r=>{
 let body=''
 r.setEncoding('utf8');r.on('aborted',fail);r.on('error',fail);r.on('data',s=>{body+=s;if(body.length>3000000){r.destroy();fail()}})
 r.on('end',()=>{
 if(r.headers['x-hwid-limit-exceeded']==='true'||r.headers['x-hwid-max-devices-reached']==='true')return no(Object.assign(Error('Достигнут лимит устройств подписки'),{denied:true}))
 if([401,403].includes(r.statusCode))return no(Object.assign(Error('Доступ к подписке закрыт'),{denied:true}))
 if(r.statusCode!==200)return no(Error('Подписка: HTTP '+r.statusCode))
 if(r.headers['x-hwid-not-supported']==='true'||body.includes('App not supported'))return no(Error('Провайдер не поддерживает этот клиент. Нужен JSON из Happ.'))
 body=body.trim()
 if(!/^[\[{]/.test(body)){
 if(!body.includes('://'))body=Buffer.from(body,'base64').toString()
 }
 ok(body)
 })
 });req.on('error',fail);req.setTimeout(15000,()=>{req.destroy();fail()})
 })
}
