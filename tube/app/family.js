'use strict'
var familyKeys
if(family)(function(){
 document.body.classList.add('family')
 secret=localStorage.familyProfile||''
 raw.value=''
 ;['network','account','off','auto','switch','setup','locations','google'].forEach(function(k){$(k).hidden=true})
 ;['help','places','morePlaces'].forEach(function(k){$(k).hidden=false})
 $('detail').insertBefore($('bookmark'),$('quality'))
 $('detail').insertBefore($('return'),$('quality'))
 $('state').textContent='Стрелки — выбрать   ·   OK — открыть'
 $('connection').textContent=''
 $('feed').textContent='Главная'
 $('history').textContent='Смотрели'
 $('later').textContent='Избранное'
 $('q').placeholder='Поиск на YouTube'
 $('find').textContent='Найти'
 $('detail').querySelector('p').textContent='OK — пауза и продолжение   •   ← → перемотка   •   Назад — к списку'
 $('watch').textContent='Смотреть'
 $('picks').textContent=''
 var query='',page='home',job=0,tries=0,retry,active=-1,tick=false,refreshDue=0,topic=0,top='feed'
 var ms=[],manual=false,returnTo='home',orderShown=[],cells=[],probeAt=0,misses=0,reloading=false,recovering=false,lastRescue=0,suspended=0
 var firstQuery='красивые путешествия по России'
 var side=['fastest','checkAll','reloadPlaces','toVideos']
 function api(action,data){
  return new Promise(function(resolve,reject){
   call(Object.assign({action:action},data||{}),function(e,d){if(e)reject(Error(e));else resolve(d)})
  })
 }
 function signal(up){
  online=up
  var el=$('connection')
  el.className=up?'connected':''
  el.textContent=up?(manual?'Выбрано':'Авто')+'   ·   '+activeName+(ms[active]?'   ·   '+ms[active]+' мс':''):''
 }
 function remember(i,chosen){
  active=i;activeName=list.names[i];manual=!!chosen
  localStorage.familyLastKey=list.keys[i]
  signal(true);misses=0;probeAt=Date.now()+60000
 }
 function indices(){return list.names.map(function(n,i){return i})}
 function order(skip){
  return byPing(indices(),ms).filter(function(i){return i!==skip})
 }
 async function refresh(){
  var d=await api('list',{raw:secret,hwid:hwid,regional:true})
  var old=list,oldMs=ms
  var key=old&&old.keys[active]
  list=d;lastUpdate=Date.now();refreshDue=lastUpdate+(d.full?3600000:120000)
  active=d.keys.indexOf(key)
  ms=d.keys.map(function(k){return old?oldMs[old.keys.indexOf(k)]:undefined})
  if(active<0||d.changed)signal(false)
  else if(online){activeName=d.names[active];signal(true)}
 }
 function setProgress(title,text,done,total){
  if(scene==='regions'){$('regionNote').textContent=text;return}
  if(scene!=='welcome')return
  $('greeting').textContent=title
  $('statusLine').textContent=text
  $('progress').hidden=!total
  $('fill').style.width=(total?Math.round(done*100/total):0)+'%'
 }
 async function scan(id){
  var all=indices(),ticket=list.ticket
  function report(n){setProgress('Ищем быструю связь','Проверяем локации   ·   '+n+' из '+all.length,n,all.length)}
  report(0)
  var values=await measureAll(all,function(i){
   return api('measure',{ticket:ticket,index:i})
  },function(){return id===job},function(n,i,v){
   report(n)
   if(scene==='regions'&&cells[i])cells[i].lastChild.textContent=v?v+' мс':'Нет ответа'
  })
  if(id!==job)return
  ms=values
  if(online)signal(true)
 }
 async function activate(i,id,chosen){
  var ticket=list.ticket
  var d=await api('preview',{index:i,ticket:ticket,q:firstQuery})
  if(id!==job||list.ticket!==ticket)return
  var pageData=await api('apply',{ticket:ticket,token:d.token})
  if(id!==job)return
  remember(pageData.index,chosen)
  return pageData
 }
 async function link(id,skip,quick){
  var others=order(skip)
  if(quick){
   var saved=list.keys.indexOf(localStorage.familyLastKey)
   if(saved!==skip&&saved>=0)others=[saved].concat(others.filter(function(i){return i!==saved}))
  }
  var candidates=others.filter(function(i){return ms[i]!==null})
  if(!candidates.length)candidates=others
  for(var n=0;n<Math.min(candidates.length,4)&&id===job;n++){
   var i=candidates[n]
   setProgress('Открываем YouTube','Подключаемся   ·   '+list.names[i])
   try{return await activate(i,id,false)}catch(e){}
  }
  throw Error('offline')
 }
 async function ensure(id){
  if(online&&list)return
  if(list&&list.ticket){
   try{
    var status=await api('ping')
    if(id!==job)return
    if(status.valid===list.ticket)return await link(id,-1,true)
   }catch(e){if(id!==job)return}
  }
  await refresh()
  if(id===job)return link(id,-1,true)
 }
 function offline(){
  signal(false);busy=false
  show('welcome')
  $('welcome').classList.add('offline')
  setProgress('Пока нет связи','Проверьте интернет. «Луч» попробует подключиться сам.')
  $('chooseOffline').hidden=!list
  $('again').hidden=false;$('again').focus()
  clearTimeout(retry)
  retry=setTimeout(function(){if(scene==='welcome'&&!document.hidden)boot()},Math.min(120000,12000*Math.pow(2,tries++)))
 }
 function render(d,label){
  busy=false;tries=0
  heading=label;results(d)
  ;['feed','history','later'].forEach(function(k){$(k).classList.toggle('here',k===page||k==='feed'&&page==='home')})
  Array.prototype.forEach.call($('picks').children,function(n){n.classList.toggle('here',page==='topic'&&n.textContent===query)})
  if(!grid.firstChild){
   info(page==='later'?'Чтобы сохранить видео, нажмите «В избранное» в его карточке.':page==='history'?'Здесь появятся просмотренные видео.':'Ничего не найдено. Попробуйте другое название.')
   if(page==='later'||page==='history')$('feed').focus()
  }
 }
 async function browse(mode,q){
  if(busy||reloading)return
  var id=++job
  busy=true;page=mode;query=q||''
  var library=mode==='later'||mode==='history'
  var label=mode==='later'?'Избранное':mode==='history'?'Недавно смотрели':mode==='home'?'Что посмотреть':q
  info(library?'Открываем список…':'Ищем видео…')
  function requestPage(){
   return library?api('library',{items:stored(mode)}):api('search',{q:q||firstQuery})
  }
  try{
   var data=await ensure(id)
   if(id!==job)return
   try{if(!data||mode!=='home')data=await requestPage()}
   catch(e){
    if(id!==job)return
    info('Восстанавливаем связь…')
    var previous=active
    try{data=await link(id,previous)}
    catch(err){if(id!==job)return;signal(false);data=await ensure(id)}
    if(id!==job)return
    if(mode!=='home')data=await requestPage()
   }
   if(id===job)render(data,label)
  }catch(e){if(id===job)offline()}
 }
 async function boot(){
  clearTimeout(retry)
  if(busy||reloading)return
  var id=++job
  busy=true;manual=false;signal(false)
  show('welcome')
  $('welcome').classList.remove('offline')
  $('again').hidden=$('chooseOffline').hidden=true
  setProgress('Открываем YouTube','Загружаем локации…')
  try{
   await refresh()
   if(id!==job)return
   await scan(id)
   if(id!==job)return
   var data=await link(id)
   if(id!==job)return
   page='home';query='';$('q').value=''
   render(data,'Что посмотреть')
  }catch(e){if(id===job)offline()}
 }
 function regionInfo(s){$('regionNote').textContent=s}
 function drawRegions(focusIndex){
  $('regionCount').textContent='Стран и регионов — '+new Set(list.areas).size+'　·　Серверов — '+list.names.length
  var host=$('regionGrid')
  host.textContent='';cells=[];orderShown=order()
  orderShown.forEach(function(i){
   var b=cells[i]=button('',function(){selectPlace(i)},host)
   b.className='region'+(online&&i===active?' chosen':'')
   var name=document.createElement('b'),ping=document.createElement('span')
   name.textContent=list.names[i];ping.textContent=ms[i]?ms[i]+' мс':ms[i]===null?'Нет ответа':'Без проверки'
   b.appendChild(name);b.appendChild(ping)
   if(online&&i===active)b.setAttribute('aria-current','true')
  })
  host.scrollTop=0
  if(typeof focusIndex==='number'&&cells[focusIndex])focusCell(focusIndex)
 }
 function focusCell(i){
  var b=cells[i],host=$('regionGrid')
  if(!b)return
  b.focus()
  var r=b.getBoundingClientRect(),box=host.getBoundingClientRect()
  if(r.top<box.top+10)host.scrollTop-=box.top+10-r.top
  if(r.bottom>box.bottom-10)host.scrollTop+=r.bottom-box.bottom+10
 }
 function openRegions(){
  if(!list||busy||reloading)return
  clearTimeout(retry);returnTo=scene
  show('regions','fastest');drawRegions()
  regionInfo(online?'Сейчас   ·   '+activeName+'    —    '+(manual?'ваш выбор':'автовыбор'):'Выберите локацию или нажмите «Автовыбор»')
 }
 function leaveRegions(data){
  if(reloading)return
  if(busy){job++;busy=false}
  if(!online)return offline()
  if(returnTo==='welcome'||page==='home'&&returnTo==='home'&&data){
   if(!data)return boot()
   page='home';query='';$('q').value='';render(data,'Что посмотреть')
  }else if(returnTo==='detail')show('detail','watch')
  else show('home','places')
  if(data){
   var msg='Подключено   ·   '+activeName
   info(msg)
   setTimeout(function(){if($('msg').textContent===msg)info('')},2800)
  }
 }
 async function selectPlace(i){
  if(busy||reloading)return
  var id=++job
  busy=true
  var pick=typeof i==='number'
  try{
   var data
   if(pick){
    regionInfo('Проверяем YouTube   ·   '+list.names[i]+'…')
    data=await activate(i,id,true)
   }else{
    await scan(id)
    if(id!==job)return
    drawRegions()
    data=await link(id)
   }
   if(id!==job)return
   busy=false
   leaveRegions(data)
  }catch(e){
   if(id!==job)return
   busy=false
   regionInfo('Не удалось подключиться. '+(online?'Оставили прежнюю локацию.':'Попробуйте другую локацию.'))
  }
 }
 async function testAll(update){
  if(busy||reloading)return
  var id=++job
  busy=true
  try{
   if(update){
    reloading=true;regionInfo('Обновляем список…')
    try{await refresh()}finally{reloading=false}
    drawRegions()
   }
   await scan(id)
   if(id!==job)return
   drawRegions()
   var count=ms.filter(Boolean).length
   regionInfo(count?'Ответили '+count+' из '+ms.length+'   ·   Самые быстрые вверху':'Нет ответа. Проверьте интернет или обновите список.')
   if(!online&&count){
    try{await link(id);if(id!==job)return;drawRegions();regionInfo('Подключено   ·   '+activeName)}
    catch(e){if(id===job)regionInfo('Выберите другую локацию')}
   }
  }catch(e){if(id===job)regionInfo('Не удалось обновить список. Попробуйте позже.')}
  if(id===job)busy=false
 }
 on('places',openRegions);on('morePlaces',openRegions);on('chooseOffline',openRegions)
 on('toVideos',function(){leaveRegions()})
 on('checkAll',function(){testAll(false)})
 on('reloadPlaces',function(){testAll(true)})
 on('fastest',function(){selectPlace()})
 function regionKeys(e,k,f){
  if(k===461||k===27){e.preventDefault();leaveRegions();return true}
  if(k<37||k>40)return false
  e.preventDefault()
  if(busy)return true
  var s=side.indexOf(f.id),n=orderShown.indexOf(cells.indexOf(f))
  if(s>=0){
   if(k===39)focusCell(orderShown[0])
   else if(k===38&&s>0)$(side[s-1]).focus()
   else if(k===40&&s<side.length-1)$(side[s+1]).focus()
  }else if(n>=0){
   if(k===37&&n%3===0){$('fastest').focus();return true}
   if(k===39&&n%3===2)return true
   var next=n+({37:-1,38:-3,39:1,40:3})[k]
   if(next>=0&&next<orderShown.length)focusCell(orderShown[next])
   else if(k===40)focusCell(orderShown[orderShown.length-1])
  }else $('fastest').focus()
  return true
 }
 on('again',boot)
 on('feed',function(){$('q').value='';browse('home')})
 on('find',function(){
  var q=$('q').value.trim()
  if(q)browse('search',q)
  else $('q').focus()
 })
 ;['Музыка','Фильмы','Путешествия','Кулинария','Сад и огород','Природа'].forEach(function(q){
  button(q,function(){if(busy)return;$('q').value=q;browse('topic',q)},$('picks'))
 })
 ;['history','later'].forEach(function(k){on(k,function(){browse(k)})})
 on('help',function(){if(!busy)show('guide','guideBack')})
 on('guideBack',function(){show('home','help')})
 on('return',function(){
  if(busy){job++;busy=false}
  if(page==='later'&&current&&!marked())return browse(page)
  show('home',prev&&grid.contains(prev)?prev:'feed')
 })
 on('quality',function(){
  if(busy)return
  quality=quality===1080?720:quality===720?480:1080
  localStorage.videoQuality=quality;qualityLabel()
  info('Качество до '+quality+'p. Нажмите «Смотреть».')
 })
 familyRecover=function(){
  if(busy||vid.hidden||scene!=='detail'||!current||Date.now()-lastRescue<60000||document.hidden||vid.paused&&!vid.error)return false
  var position=Math.max(0,vid.currentTime-1)
  lastRescue=Date.now()
  closeVideo()
  watch(position)
  return true
 }
 async function watch(position){
  if(busy||reloading||!current)return
  recovering=typeof position==='number'
  if(!recovering)lastRescue=0
  var id=++job
  busy=true;info(recovering?'Восстанавливаем просмотр…':'Открываем видео…')
  try{
   await ensure(id)
   if(id!==job)return
   var d
   try{
    if(recovering){
     var checkRoute=await api('ping',{verify:true})
     if(id!==job)return
     if(!checkRoute.online)throw Error('offline')
    }
    d=await api('play',{id:current.id,fresh:recovering})
   }
   catch(e){
    if(id!==job)return
    info('Ещё немного, подбираем подключение…')
    var previous=active
    try{
     var state=await api('ping')
     if(!state.online)throw Error('offline')
    }catch(lost){
     signal(false)
     await ensure(id)
     if(id!==job)return
     previous=-1
    }
    var others=order(previous).filter(function(i){return ms[i]!==null}).slice(0,6)
    while(others.length&&id===job){
     var s=await api('sample',{ticket:list.ticket,indices:others.splice(0,3),id:current.id,fast:true})
     if(s.src){d=s;break}
    }
   }
   if(id!==job)return
   if(!d||!d.src)throw Error('video')
   remember(d.index,manual&&active===d.index);busy=false;info('')
   resumeAt=recovering?position:0
   displayVideo(d)
  }catch(e){
   if(id!==job)return
   busy=false
   if(!online)return offline()
   info('Видео не открылось. Повторите попытку или выберите другое.')
   $('watch').focus()
  }
 }
 on('watch',watch)
 familyKeys=function(e,k,f){
  if(scene==='regions')return regionKeys(e,k,f)
  if(k===461||k===27){
   e.preventDefault()
   if(scene==='guide')$('guideBack').click()
   else if(scene==='detail')$('return').click()
   else if(scene==='home'&&busy){job++;busy=false;info('');$('feed').focus()}
   else if(scene==='home'&&page!=='home')$('feed').click()
   else if(scene==='home'&&f!==$('feed')){window.scrollTo(0,0);$('feed').focus();info('Нажмите «Назад» ещё раз, чтобы выйти.')}
   else window.close()
   return true
  }
  if(scene==='detail'&&k>=37&&k<=40){
   var controls=['watch','bookmark','return','quality','morePlaces'],pos=controls.indexOf(f.id)
   e.preventDefault()
   if(pos>=0)$(controls[Math.max(0,Math.min(controls.length-1,pos+(k===38||k===37?-1:1)))]).focus()
   return true
  }
  if(scene==='home'&&k>=37&&k<=40){
   if(!busy)info('')
   var pick=Array.prototype.indexOf.call($('picks').children,f)
   var inTop=f&&f.parentNode&&f.parentNode.tagName==='NAV'
   function focus(n){
    e.preventDefault();window.scrollTo(0,0);n.focus();return true
   }
   if(inTop){
    top=f.id
    if(k===40)return focus(f===$('help')?$('find'):$('q'))
    var nav=['feed','history','later','places','help']
    if(k===37||k===39)return focus($(nav[nav.indexOf(top)+(k===37?-1:1)]||top))
    e.preventDefault();return true
   }
   if(f===$('q')||f===$('find')){
    if(k===38)return focus($(f===$('find')?'help':top))
    if(k===40)return focus($('picks').children[f===$('find')?5:topic])
    if(k===37&&f===$('find'))return focus($('q'))
    if(k===39&&f===$('q')&&f.selectionEnd===f.value.length)return focus($('find'))
   }
   if(pick>=0){
    if(k===37||k===39)return focus($('picks').children[Math.max(0,Math.min(5,pick+(k===37?-1:1)))])
    topic=pick
    if(k===38)return focus(pick===5?$('find'):$('q'))
    if(k===40&&grid.firstChild)return focus(grid.children[Math.min(grid.children.length-1,Math.floor(pick/2))])
   }
   var tile=Array.prototype.indexOf.call(grid.children,f)
   if(tile>=0){
    var i=tile+(k===37?-1:k===39?1:k===38?-3:3)
    e.preventDefault()
    if(i<0&&k===38){topic=Math.min(5,tile*2);window.scrollTo(0,0);$('picks').children[topic].focus()}
    else if(i>=0&&i<grid.children.length){var b=grid.children[i];b.focus();var rect=b.getBoundingClientRect();if(rect.top<64||rect.bottom>innerHeight-60)b.scrollIntoView({block:'center'})}
    return true
   }
  }
  return false
 }
 async function check(){
  if(tick||busy||reloading||document.hidden||scene==='welcome'||!list)return
  tick=true
  var id=job,verify=vid.hidden&&Date.now()>probeAt
  try{
   var d=await api('ping',{verify:verify})
   if(id!==job||busy)return
   if(!d.online){
    if(verify&&d.index>=0&&++misses<2){probeAt=Date.now()+6000;return}
    signal(false)
   }else{
    misses=0
    if(verify)probeAt=Date.now()+60000
    if(d.index>=0&&d.index!==active&&list.names[d.index])remember(d.index)
   }
  }catch(e){if(id===job&&!busy)signal(false)}
  finally{tick=false}
  if(id!==job||busy)return
  if(!vid.hidden){if(!online)familyRecover();return}
  if(scene==='regions'&&online)return
  if(online&&Date.now()>refreshDue){
   reloading=true
   try{await refresh()}catch(e){refreshDue=Date.now()+300000}
   finally{reloading=false}
  }
  if(id!==job||busy||!vid.hidden||online)return
  busy=true;info('Восстанавливаем связь…')
  try{
   var data=await ensure(id)
   if(id!==job)return
   busy=false;info('')
   if(scene==='regions'){
    var pos=cells.indexOf(document.activeElement)
    drawRegions(pos>=0?pos:undefined);regionInfo('Связь восстановлена   ·   '+activeName)
   }else if(scene==='home'){
    if(page==='home')render(data,'Что посмотреть')
    else browse(page,query)
   }
  }catch(e){if(id===job)offline()}
 }
 setInterval(check,6000)
 document.addEventListener('visibilitychange',function(){
  if(document.hidden){suspended=Date.now();return}
  var away=suspended?Date.now()-suspended:0
  suspended=0
  if(!busy&&(scene==='welcome'||scene==='home'&&away>60000))boot()
  else check()
 })
 boot()
})()
