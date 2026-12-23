const assert=require('assert')
let stage=0
const api=require('./tube/service/account')(async(url,o)=>{
 if(url.endsWith('/device/code'))return JSON.stringify({user_code:'TEST',device_code:'mock',interval:5,expires_in:900})
 if(url.endsWith('/token'))return JSON.stringify([{error:'authorization_pending'},{error:'slow_down'},{access_token:'test',expires_in:3600}][stage++])
 assert.equal(o.bearer,'test')
 return JSON.stringify({items:[{id:'aqz-KE-bpKQ',snippet:{title:'test'}}]})
},()=>null)
;(async()=>{
 const auth=await api({action:'login',keys:{client_id:'mock',client_secret:'mock'}})
 assert.equal(auth.code,'TEST')
 assert.equal((await api({action:'poll'})).interval,5)
 assert.equal((await api({action:'poll'})).interval,10)
 assert.equal((await api({action:'poll'})).ok,true)
 assert.equal((await api({action:'likes'})).results.length,1)
 await api({action:'logout'})
 await assert.rejects(api({action:'likes'}))
 console.log('OAuth mock OK')
})()
