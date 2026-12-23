const core=require('./tube/service/core'),list=require('./tube/service/choices'),assert=require('assert')
const link='vless://11111111-2222-4333-8444-555555555555@example.org:443?security=reality&type=tcp&pbk=AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAE&sni=example.org&flow=xtls-rprx-vision'
let c=core.config(link,38166,'foo','bar'),box=c.outbounds[0],x=box.settings
assert.equal(x.address,'example.org')
box.settings={vnext:[{address:x.address,port:x.port,users:[{id:x.id,flow:x.flow}]}]}
let items=list(JSON.stringify(['Paris','Tokyo','London'].map(remarks=>({remarks,outbounds:[{protocol:'freedom'},box]}))))
assert.deepStrictEqual(items.map(x=>x.name),['Paris','Tokyo','London'])
assert.equal(list(link+'#A\n'+link+'#B').length,2)
assert.equal(core.config(items[1].raw,38166,'foo','bar').outbounds[0].settings.id,x.id)
console.log('OK')
