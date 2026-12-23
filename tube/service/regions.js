'use strict'
const crypto=require('crypto'), url=require('url'),core=require('./core')
const countries={
 LT:'Литва',DE:'Германия',NL:'Нидерланды',PL:'Польша',AT:'Австрия',FR:'Франция',EE:'Эстония',GB:'Великобритания',
 IT:'Италия',SE:'Швеция',FI:'Финляндия',LV:'Латвия',KZ:'Казахстан',US:'США',CA:'Канада',SG:'Сингапур',HK:'Гонконг',
 JP:'Япония',IN:'Индия',TR:'Турция',RU:'Россия',CH:'Швейцария',NO:'Норвегия',DK:'Дания',ES:'Испания',PT:'Португалия',
 MD:'Молдова',BG:'Болгария',BY:'Беларусь',RO:'Румыния',AU:'Австралия',CZ:'Чехия',SK:'Словакия',BE:'Бельгия',RS:'Сербия',
 AE:'ОАЭ',IS:'Исландия',HU:'Венгрия',AM:'Армения',GE:'Грузия',UZ:'Узбекистан',GR:'Греция',IE:'Ирландия',KR:'Южная Корея',
 IL:'Израиль',BR:'Бразилия',AZ:'Азербайджан',UA:'Украина',MX:'Мексика',TW:'Тайвань',VN:'Вьетнам',TH:'Таиланд',CN:'Китай'
}
function country(name){
 const flag=String(name).match(/[\u{1F1E6}-\u{1F1FF}]{2}/u)
 if(!flag)return ''
 return Array.from(flag[0]).map(c=>String.fromCharCode(c.codePointAt(0)-0x1f1e6+65)).join('')
}
function digest(s){return crypto.createHash('sha256').update(s).digest('hex').slice(0,20)}
function regional(body){
 const entries=[],counts={},used=new Set()
 function add(label,raw){
  const cc=country(label)
  if(!cc||cc==='EU'||/авто|поддержк|осталось|трафик/i.test(label))return
  try{
   const b=core.config(raw,12345,'test','test').outbounds[0],s=b.streamSettings,v=b.settings
   const key=digest([cc,b.protocol,s.network,s.security,v.address,v.port,(s.realitySettings||s.tlsSettings||{}).serverName].join('|'))
   if(used.has(key))return
   used.add(key)
   const area=countries[cc]||cc
   counts[cc]=(counts[cc]||0)+1
   entries.push({name:area,area,cc,key,num:counts[cc],raw})
  }catch(e){}
 }
 if(/^[\[{]/.test(body)){
  const data=JSON.parse(body)
  for(const p of Array.isArray(data)?data:[data]){
   // A regional preset starts with its location. Subsequent outbounds serve shared routing rules.
   const b=(p.outbounds||[p]).find(x=>x.protocol==='vless'||x.protocol==='hysteria')
   if(b)add(p.remarks||p.name||b.tag||'',JSON.stringify({protocol:b.protocol,settings:b.settings,streamSettings:b.streamSettings}))
  }
 }else{
  for(const line of body.trim().split(/\r?\n/)){
   if(!/^(vless|hy2|hysteria2):\/\//i.test(line))continue
   try{add(decodeURIComponent(line.split('#')[1]||''),line)}catch(e){}
  }
 }
 if(!entries.length)throw Error('Нет подходящих локаций')
 entries.forEach(e=>{if(counts[e.cc]>1)e.name+=' · '+e.num})
 return entries
}
async function load(raw,id,fetch){
 const a=url.parse(raw)
 if(a.protocol==='https:'&&/^\/sublink\/[\w-]+\/?$/.test(a.pathname)){
  try{
   const link='https://'+a.host+a.pathname.replace(/\/$/,'')+'/json'+(a.search||'')
   const entries=regional(await fetch(link,id,9300))
   entries.full=true
   return entries
  }catch(e){if(e.denied)throw e}
 }
 return regional(await fetch(raw,id,8600))
}
module.exports={regional,load}
