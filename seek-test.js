'use strict'
const fs=require('fs'),vm=require('vm'),assert=require('assert')
const script=fs.readFileSync(__dirname+'/tube/app/app.js','utf8')
const box={},ctx={vid:{currentTime:42,duration:634},$:()=>box,setTimeout:()=>0,clearTimeout:()=>{}}
vm.runInNewContext(script.slice(script.indexOf('var seekTimer'),script.indexOf('function closeVideo')),ctx)
ctx.jump(60);assert.equal(ctx.vid.currentTime,102)
assert.equal(box.textContent,'1:42  /  10:34')
ctx.jump(-60);ctx.jump(-60);assert.equal(ctx.vid.currentTime,0)
ctx.vid.currentTime=630;ctx.jump(60);assert(ctx.vid.currentTime<634)
assert.equal(ctx.clockLabel(7209),'2:00:09')
console.log('Seek controls OK')
