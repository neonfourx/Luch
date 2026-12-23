const assert=require('assert'),vm=require('vm'),fs=require('fs')
const api={}
vm.runInNewContext(fs.readFileSync(__dirname+'/tube/app/dash.js','utf8'),api)
const buffer=new ArrayBuffer(56),view=new DataView(buffer)
;[56,0x73696478,0,1,1000,0,0,2,100,5000,0,150,3000,0].forEach((value,i)=>view.setUint32(i*4,value))
const t={start:0,end:55,size:306}
assert.deepEqual(JSON.parse(JSON.stringify(api.segments(buffer,t))),[{start:56,end:155,from:0,to:5},{start:156,end:305,from:5,to:8}])
assert.throws(()=>api.segments(buffer,{...t,size:300}))
view.setUint32(4,0)
assert.throws(()=>api.segments(buffer,t))
console.log('DASH index OK')
