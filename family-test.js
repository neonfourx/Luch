'use strict'
const assert=require('assert'),fs=require('fs'),vm=require('vm')
const core=require('./tube/service/core')
const choices=require('./tube/service/choices')
const hy='hysteria2://example@example.org:443?sni=example.org#family'
const v='vless://test@example.org:443?security=none&type=tcp&encryption=mlkem768x25519plus.native.0rtt.example#example'
const out=core.config(hy,10000,'example','example').outbounds[0]
assert.equal(out.protocol,'hysteria')
assert.equal(out.streamSettings.security,'tls')
assert.equal(out.streamSettings.tlsSettings.serverName,'example.org')
assert(!out.streamSettings.tlsSettings.allowInsecure)
assert.equal(choices(v+'\n'+hy).length,2)
assert.throws(()=>core.config('vless://test@example.org:443?security=none&encryption=none',10000,'x','y'))
const app=fs.readFileSync(__dirname+'/tube/app/app.js','utf8')
const ctx={family:true,localStorage:{profile:'old',familyProfile:'new'}}
vm.runInNewContext(app.slice(app.indexOf('function call('),app.indexOf('function run(')),ctx)
let refused=false
ctx.call({action:'list',raw:'old'},e=>refused=e==='Профиль недоступен')
assert(refused)
console.log('Family-only profile and encrypted transports OK')
