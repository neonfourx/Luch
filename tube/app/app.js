'use strict'
var $=function(id){return document.getElementById(id)},raw=$('raw'),grid=$('grid'),vid=$('player')
var live=[],busy=false,online=false,list=null,current=null,prev=null,secret='',signed=false,pollId=0,scene='setup'
function uid(){return Array.from(crypto.getRandomValues(new Uint8Array(16))).map(function(b){return ('0'+b.toString(16)).slice(-2)}).join('')}
var family=!!localStorage.familyProfile||localStorage.familyMode==='1'
if(family)localStorage.familyMode='1'
var session=uid(),hwid=localStorage.hwid||uid()
localStorage.hwid=hwid
function info(s){$('msg').textContent=s||''}
function on(id,f){$(id).onclick=f}
function show(id,f){
 scene=id
 if(family)$('state').hidden=id!=='home'
 ;['setup','locations','home','detail','google','welcome','guide','regions'].forEach(function(n){$(n).hidden=n!==id})
 info('');window.scrollTo(0,0);if(f){var el=typeof f==='string'?$(f):f;el.focus();if(el.getBoundingClientRect().top<205&&id==='locations')el.scrollIntoView({block:'center'})}
}
function call(data,cb){
 if(family&&data.action==='list'&&(!localStorage.familyProfile||data.raw!==localStorage.familyProfile))return cb('Профиль недоступен')
 if(!window.WebOSServiceBridge)return cb('Нужен телевизор webOS')
 if(data.action==='play'||data.action==='sample'||data.action==='probe')data.quality=quality
 data.luchId=session
 var b=new WebOSServiceBridge(),done=false
 live.push(b)
 function finish(e,d){if(done)return;done=true;clearTimeout(t);live.splice(live.indexOf(b),1);cb(e,d)}
 var t=setTimeout(function(){finish('Нет ответа от сервиса. Повторите попытку.');try{b.cancel()}catch(e){}},({health:6500,latency:6000,list:22000,ping:6500,measure:12500,preview:21000,apply:5000,start:26000,sample:38000,probe:110000,play:60000})[data.action]||26000)
 b.onservicecallback=function(s){var r;try{r=JSON.parse(s)}catch(e){return finish('Ошибка ответа webOS')}finish(r.problem||(!r.returnValue&&(r.errorText||'Сервис недоступен')),r.data)}
 try{b.call('luna://tv.local.luch.link/command',JSON.stringify(data))}catch(e){finish('Ошибка запуска сервиса')}
}
function run(d,msg,ok,fail){
 if(busy)return;busy=true;info(msg)
 call(d,function(e,r){busy=false;info(e||'');if(!e)ok(r);else if(fail)fail(e);else if(family)info('Не удалось открыть список. Попробуйте ещё раз.')})
}
function note(){
 $('note').textContent=localStorage.profile?'Подписка сохранена на телевизоре. При открытии списка данные обновятся.':'Вставьте ссылку подписки, JSON из Happ или vless://'
}
function button(label,fn,el){var b=document.createElement('button');b.textContent=label;b.onclick=fn;el.appendChild(b);return b}
var selected=0,activeName='',retryVideo=false,heading=''
function startServer(index,test){
 var name=list.names[index]
 run({action:'start',ticket:list.ticket,index:index},'Подключение · '+name,function(){
   online=true;activeName=name;$('connection').textContent='●  '+name;$('resume').hidden=false
   if(test)return run({action:'probe'},'Проверяем доступ к видео…',function(d){
    if(d.scope==='long'&&d.kind!=='HLS')localStorage.longServer=name
    localStorage.goodServer=name;locations();info('Сервер '+(index+1)+' · '+d.kind+' · '+(d.kind==='HLS'?'Доступен плейлист':d.scope==='long'?'Проверены начало и конец длинного ролика':'Доступен короткий ролик. Длинный не прошёл проверку.'))
   })
   if(retryVideo){retryVideo=false;show('detail','watch');$('watch').click();return}
   show('home','feed');$('feed').click()
 },function(){call({action:'ping'},function(e,d){online=!!(!e&&d.online);$('resume').hidden=!online;if(!online)$('connection').textContent='Нет подключения'})})
}
on('test',function(){startServer(selected,true)})
on('switch',function(){retryVideo=true;locations()})
function locations(){
 var rows=$('servers');rows.innerHTML='';$('resume').hidden=!online
 list.names.forEach(function(name,index){
  var div=document.createElement('div');div.className='row';rows.appendChild(div)
  function select(){
   selected=index;$('test').textContent='Проверить видео · '+(index+1)
  }
  var entry=button((name===localStorage.goodServer?'★  ':'')+(index+1)+'   '+name,function(){startServer(index,false)},div)
  entry.onfocus=select
  var ping=button('Проверить пинг',function(){
   if(ping.disabled)return
   ping.textContent='Измеряем…';ping.disabled=true
   call({action:'latency',ticket:list.ticket,index:index},function(e,d){
    ping.textContent=e?'Повторить':d.ms===null?'Нет ответа':d.ms+' мс  ·  ещё раз';ping.disabled=false
    if(document.activeElement===document.body&&scene==='locations')ping.focus()
   })
  },div);ping.onfocus=select
 })
 selected=Math.max(0,list.names.indexOf(activeName||localStorage.goodServer))
 show('locations',rows.children[selected].firstChild)
 $('stamp').textContent='Серверов: '+list.names.length+'    •    '+list.updated
}
function connect(save){
 if(busy||family)return
 var value=scene==='setup'?raw.value.trim():secret
 if(!value)return info('Добавьте профиль сервера')
 run({action:'list',raw:value,hwid:hwid},'Обновляем список…',function(d){
  lastUpdate=Date.now();secret=value;list=d;list.updated=new Date().toTimeString().slice(0,8)
  if(save){localStorage.setItem('profile',value);note()}
  locations();info((save?'Сохранено. ':'')+'Список обновлён · '+list.names.length+' серверов')
 })
}
on('go',function(){connect(false)});on('save',function(){connect(true)});on('refresh',function(){connect(false)})
on('network',function(){if(list)locations();else connect(false)})
on('back',function(){raw.value=secret;note();show('setup','go')})
on('resume',function(){if(retryVideo){retryVideo=false;show('detail','watch')}else show('home','network')})
function disconnect(forget){
 if(busy||family)return
 retryVideo=false;activeName='';if(forget){localStorage.removeItem('profile');localStorage.removeItem('goodServer');localStorage.removeItem('longServer')}
 call({action:'stop'},function(){});online=false;list=null;signed=false;secret='';raw.value=localStorage.profile||'';grid.innerHTML='';$('servers').innerHTML='';$('connection').textContent='Нет подключения';note();show('setup',raw.value?'go':'raw');if(forget)info('Подписка удалена с телевизора')
}
on('off',function(){disconnect(false)});on('forget',function(){if(confirm('Удалить сохранённую подписку?'))disconnect(true)})
function stored(k){try{return JSON.parse(localStorage[family?'family_'+k:k]||'[]')}catch(e){return []}}
function put(k,v,remove){
 var a=stored(k).filter(function(x){return x.id!==v.id})
 if(!remove)a.unshift({id:v.id,title:v.title,author:v.author,time:v.time})
 localStorage[family?'family_'+k:k]=JSON.stringify(a.slice(0,60))
}
function marked(){return stored('later').some(function(x){return x.id===current.id})}
function markLabel(){$('bookmark').textContent=marked()?(family?'Убрать из избранного':'Убрать из списка'):(family?'В избранное':'Смотреть позже')}
on('bookmark',function(){put('later',current,marked());markLabel()})
on('feed',function(){
 var h=stored('history').concat(stored('later')).filter(function(x){return x.author})
 var seed=h.length?h[Math.floor(Math.random()*Math.min(5,h.length))].author:'Наука путешествия документальные фильмы'
 heading=h.length?'По вашим интересам · '+seed:'Открытия дня'
 run({action:'search',q:seed},'Подбираем видео…',results)
})
function results(d){
 $('heading').textContent=heading||'Библиотека';heading=''
 show('home');grid.innerHTML=''
 d.results.forEach(function(v){
  var b=button('',function(){
   if(family&&busy)return
   if(v.channel)return run({action:'channel',id:v.id},'Загружаем канал…',results)
   prev=b;current=v;$('cover').src=v.image||'';$('author').textContent=v.author||'YouTube';$('title').textContent=v.title;markLabel();show('detail','watch')
  },grid)
  b.className='tile';b.innerHTML='<img><b></b><span></span>';if(v.image)b.children[0].src=v.image;b.children[1].textContent=v.title;b.children[2].textContent=family?v.author:[v.time,v.author].filter(Boolean).join('  ·  ')
  if(family&&v.time){var badge=document.createElement('i');badge.textContent=v.time;b.appendChild(badge)}
 })
 if(grid.firstChild)grid.firstChild.focus();else{info('Список пуст');$('q').focus()}
}
on('find',function(){var q=$('q').value.trim();if(q)heading='Результаты · '+q;if(q)run({action:'search',q:q},'Ищем видео…',results)})
;['Музыка','Наука','Путешествия','Кино','Игры','Спорт','Природа'].forEach(function(q){button(q,function(){$('q').value=q;$('find').click()},$('picks'))})
;['history','later'].forEach(function(k){on(k,function(){heading=k==='history'?'История на этом телевизоре':'Смотреть позже';run({action:'library',items:stored(k)},'Открываем список…',results)})})
on('return',function(){show('home',prev||$('q'))})
var quality=Number(localStorage.videoQuality)||1080
if([480,720,1080].indexOf(quality)<0)quality=1080
function qualityLabel(){$('quality').textContent='До '+quality+'p'}
qualityLabel()
on('quality',function(){
 if(busy)return
 quality=quality===1080?720:quality===720?480:1080
 localStorage.videoQuality=quality;qualityLabel()
 info('Максимальное качество DASH · '+quality+'p. Нажмите «Смотреть».')
})
var resolutionTimer,videoFps=0,badgeShown=false
function badge(){
 if(!vid.videoWidth||vid.hidden||badgeShown)return
 badgeShown=true
 $('resolution').textContent=vid.videoWidth+' × '+vid.videoHeight+(videoFps?'  ·  '+videoFps+' кадр/с':'')
 $('resolution').hidden=false
 clearTimeout(resolutionTimer)
 resolutionTimer=setTimeout(function(){$('resolution').hidden=true},3500)
}
var stopDash=null, familyRecover=null, resumeAt=0
var seekTimer
function clockLabel(t){
 t=Math.max(0,Math.floor(t))
 var h=Math.floor(t/3600),m=Math.floor(t/60)%60
 return (h?h+':'+('0'+m).slice(-2):m)+':'+('0'+(t%60)).slice(-2)
}
function jump(seconds){
 if(!isFinite(vid.duration)||vid.duration<=0)return
 var target=Math.max(0,Math.min(vid.duration-0.2,vid.currentTime+seconds))
 vid.currentTime=target
 $('seekTime').textContent=clockLabel(target)+'  /  '+clockLabel(vid.duration)
 $('seekTime').hidden=false
 clearTimeout(seekTimer)
 seekTimer=setTimeout(function(){$('seekTime').hidden=true},1800)
}
function closeVideo(){resumeAt=0;clearTimeout(resolutionTimer);$('resolution').hidden=true;clearTimeout(seekTimer);$('seekTime').hidden=true;attempt++;if(stopDash){stopDash();stopDash=null}clearTimeout(videoTimer);vid.pause();vid.hidden=true;vid.removeAttribute('src');vid.load();$('watch').focus()}
vid.onplaying=function(){
 if(vid.hidden)return
 if(resumeAt>0){
  var at=resumeAt;resumeAt=0
  if(isFinite(vid.duration)&&at<vid.duration-1)jump(at-vid.currentTime)
 }
 badge()
 if(vid.audioTracks&&vid.audioTracks.length&&!Array.prototype.some.call(vid.audioTracks,function(t){return t.enabled}))vid.audioTracks[0].enabled=true
 clearTimeout(videoTimer);put('history',current);if(!family)localStorage.goodServer=activeName;info('')}
vid.ontimeupdate=function(){if(!family&&online&&!vid.hidden&&vid.currentTime>=90&&activeName&&localStorage.longServer!==activeName)localStorage.longServer=activeName}
function streamProblem(message){
 if(vid.hidden)return
 if(familyRecover&&familyRecover())return
 closeVideo()
 info(family?'Просмотр прервался. Нажмите «Смотреть» или выберите другую локацию.':message)
}
vid.onended=closeVideo;vid.onerror=function(){streamProblem('Не удалось воспроизвести поток')} 
var picking=false,videoTimer,attempt=0,selectionCursor=0
function displayVideo(d){
 var token=++attempt
 badgeShown=false;videoFps=d.tracks&&d.tracks[0].fps||0
 vid.hidden=false
 vid.loop=false
 if(d.tracks){
  try{stopDash=dashPlayer(vid,d.tracks,function(msg){if(token===attempt)streamProblem(msg)})}
  catch(e){closeVideo();info('Не удалось запустить MediaSource');return}
 }else vid.src=d.src
 clearTimeout(videoTimer)
 videoTimer=setTimeout(function(){if(token===attempt&&!vid.hidden&&vid.readyState<2)streamProblem('Видео не отвечает. Попробуйте подобрать сервер.')},24000)
 vid.play().catch(function(){if(token===attempt&&!vid.hidden){closeVideo();info(family?'Нажмите «Смотреть» ещё раз.':'Ошибка плеера. Попробуйте другой сервер.')}})
}
function selectVideo(){
 if(busy||!list)return
 var chosen=list.names.indexOf(activeName),indices=[],good=list.names.indexOf(localStorage.goodServer)
 var auth=0,network=0,other=0,limited=0,done=0
 var longIndex=list.names.indexOf(localStorage.longServer)
 if(longIndex>=0&&longIndex!==chosen)indices.push(longIndex)
 if(good>=0&&good!==chosen&&good!==longIndex)indices.push(good)
 for(var j=0;j<list.names.length&&indices.length<12;j++){
  var i=(selectionCursor+j)%list.names.length
  if(i!==chosen&&indices.indexOf(i)<0)indices.push(i)
 }
 selectionCursor=(selectionCursor+j)%list.names.length
 busy=picking=true
 function finish(message){picking=busy=false;info(message);$('auto').focus()}
 function next(){
  if(!picking)return finish('Подбор остановлен')
  if(!indices.length){
   var summary=[]
   if(limited)summary.push('Доступ ограничен · '+limited)
   if(auth)summary.push('Нужен вход · '+auth)
   if(network)summary.push('Нет связи · '+network)
   if(other)summary.push('Нет потока · '+other)
   return finish(summary.join('    ')+'    Повторите подбор для других серверов.')
  }
  var group=indices.splice(0,3)
  info('Проверяем видео · '+(done+group.length)+' из '+(done+group.length+indices.length)+'     Назад — остановить')
  call({action:'sample',ticket:list.ticket,indices:group,id:current.id,fast:true},function(e,d){
   if(e)return finish(e)
   done+=group.length
   if(d.src){
    online=true;activeName=list.names[d.index];$('connection').textContent='●  '+activeName
    if(!picking)return finish('Выбран сервер '+(d.index+1)+'. Нажмите «Смотреть».')
    finish('');displayVideo(d);return
   }
   d.stats.forEach(function(s){
    if(s.outcomes.indexOf('HTTP 403')>=0)limited++
    else if(s.outcomes.indexOf('LOGIN_REQUIRED')>=0)auth++
    else if(s.outcomes.indexOf('NETWORK')>=0||s.outcomes.indexOf('OFFLINE')>=0)network++
    else other++
   })
   next()
  })
 }
 next()
}
on('watch',function(){run({action:'play',id:current.id},'Загружаем видео…',displayVideo,function(e){info(e+' · Попробуйте «Подобрать сервер»');$('auto').focus()})})
on('auto',selectVideo)
function account(){
 $('signedIn').hidden=!signed;$('signedOut').hidden=signed;$('instructions').textContent=signed?'Подключено до выхода из приложения.':'Вход по коду на странице Google. Пароль на телевизоре не нужен.'
 show('google',signed?'channels':'signin')
}
on('account',account)
on('cancel',function(){pollId++;show('home','account')})
on('logout',function(){pollId++;call({action:'logout'},function(){signed=false;account()})})
on('signin',function(){
 if(!window.luchOAuth)return info('Сначала настройте OAuth для ТВ в Google Cloud')
 var id=++pollId
 run({action:'login',keys:window.luchOAuth},'Получаем код…',function(d){
  $('instructions').textContent='Откройте '+d.uri+' на телефоне. Введите код '+d.code
  function poll(n){setTimeout(function(){if(id!==pollId)return;call({action:'poll'},function(e,r){if(id!==pollId)return;if(e)return info(e);if(r.ok){signed=true;account()}else poll(r.interval)})},1000*Math.max(n||5,5))}
  poll(d.interval)
 })
})
;['likes','channels'].forEach(function(k){on(k,function(){run({action:k},'Открываем библиотеку…',results)})})
document.onkeydown=function(e){
 var k=e.keyCode,f=document.activeElement
 if(!vid.hidden){
  var delta={37:-10,39:10,38:60,40:-60,412:-60,417:60}[k]
  if(!delta&&[461,27,413,415,19,13].indexOf(k)<0)return
  e.preventDefault()
  if(k===461||k===27||k===413)closeVideo()
  else if(delta)jump(delta)
  else if(k===19||k===13&&!vid.paused)vid.pause()
  else vid.play().catch(function(){})
  return
 }
 if(family&&familyKeys(e,k,f))return
 if(k===461||k===27){e.preventDefault();if(picking){picking=false;info('Завершаем текущую проверку…');return}if(!busy){if(scene==='setup')window.close();else $(({home:'network',locations:online?'resume':'back',google:'cancel',detail:'return'})[scene]).click()}return}
 if(k===13&&f===$('q'))return $('find').click()
 if(scene==='locations'&&f.parentNode&&f.parentNode.className==='row'&&((k===37&&f===f.parentNode.firstChild)||(k===38&&f.parentNode===$('servers').firstChild))){e.preventDefault();window.scrollTo(0,0);$('test').focus();return}
 if(k===40&&scene==='locations'&&f.parentNode.tagName==='NAV'){e.preventDefault();var cell=$('servers').children[selected].firstChild;cell.focus();cell.scrollIntoView({block:'center'});return}
 if(k<37||k>40||((f===raw||f===$('q'))&&(k===37||k===39)))return
 e.preventDefault()
 var a=Array.prototype.filter.call(document.querySelectorAll('textarea,input,button'),function(n){return n.offsetWidth&&!n.disabled})
 if(a.indexOf(f)<0)return a.length&&a[0].focus()
 var box=f.getBoundingClientRect(),best,score=Infinity
 a.forEach(function(n){
  var r=n.getBoundingClientRect(),dx=(r.left+r.right-box.left-box.right)/2,dy=(r.top+r.bottom-box.top-box.bottom)/2
  if(scene==='locations'&&f.parentNode.className==='row'&&n.parentNode.tagName==='NAV')return
  var x=k===37?-dx:k===39?dx:k===38?-dy:dy,y=Math.abs(k===37||k===39?dy:dx)
  if(x<12||(k===37||k===39)&&y>45)return
  var value=x+y*0.52
  if(value<score){score=value;best=n}
 })
 if(best){best.focus();var rect=best.getBoundingClientRect();if(rect.top<(family?65:210)||rect.bottom>innerHeight-60)best.scrollIntoView({block:'center'})}
}

var lastUpdate=0,checking=false,restoring=false
if(!family){
setInterval(function(){
 if(checking||restoring||!list||document.hidden)return
 var idle=!busy;checking=true;call({action:'ping'},function(e,d){
  checking=false
  if(e&&idle&&!busy&&!restoring&&scene!=='setup'&&secret&&e.indexOf('Откройте список')===0){
   restoring=true;online=signed=false;$('connection').textContent='Нет подключения'
   call({action:'list',raw:secret,hwid:hwid},function(err,data){
    restoring=false
    if(err||!list)return
    list=data;lastUpdate=Date.now();list.updated=new Date().toTimeString().slice(0,8)
    if(scene==='locations')locations()
    info('Список восстановлен. Выберите сервер.')
   })
   return
  }
  if(idle&&!busy&&(e||online&&!d.online)){online=false;$('resume').hidden=true;$('connection').textContent='Нет подключения';info('Связь прервана. Обновите список серверов.')}
 })
},3200)
setInterval(function(){
 if(busy||document.hidden||!list||!/^https:/.test(secret)||Date.now()-lastUpdate<3600000)return
 lastUpdate=Date.now()
 if(scene==='locations')return connect(false)
 var old=list
 call({action:'list',raw:secret,hwid:hwid},function(e,d){
  if(old!==list)return
  if(e)return info('Не удалось обновить подписку. Оставлен предыдущий список.')
  list=d;list.updated=new Date().toTimeString().slice(0,8)
  if(scene==='locations')locations()
 })
},30000)
}
window.addEventListener('pagehide',function(){if(list)call({action:'stop'},function(){})})
if(!family){
note();raw.value=localStorage.profile||''
show('setup',raw.value?'go':'raw')
if(raw.value)connect(false)

}
