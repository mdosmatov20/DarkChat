'use strict';
(()=>{
 const {state,h,api,toast,openDialog,roomTitle}=DC,$=s=>document.querySelector(s);
 const post=(op,args={})=>api('POST','/api/eco',{op,...args});
 const key=k=>'dc2.'+state.me.id+'.'+k;
 function get(k,d=null){try{return JSON.parse(localStorage.getItem(key(k)))??d}catch{return d}}
 function put(k,v){localStorage.setItem(key(k),JSON.stringify(v))}
 const rank=n=>['Beginner','Bronze','Silver','Gold','Diamond','Legend','Dark Master'][[100,500,1000,5000,10000,50000].filter(x=>n>=x).length];
 let level=0,me,stop=()=>{},flushing=false;
 function paint(){
  const a=$('#app'),r=state.cur;
  a.style.setProperty('--eco-tone',level?get('tone'+r,''):'');
  a.dataset.colored=level&&get('tone'+r)?'yes':'';
  a.dataset.fx=level?get('fx'+r,''):'';
  a.dataset.wall=level===2?get('wall'+r,''):'';
 }
 async function init(){
  if(!state.me)return;
  me=state.me.id;
  const id=me;
  try{
   const data=await post('home');if(state.me?.id!==id)return;
   level=data.level;if(get('icon'))icon(get('icon'));paint();flush();
   if(data.brand){$('#side .wordmark').textContent=data.brand.name;$('#side .wordmark').style.webkitTextFillColor=data.brand.color;if(data.brand.logo)$('.ice-mark').src=data.brand.logo}
   if(data.news&&data.news!==get('news')){toast(data.news);put('news',data.news)}
  }catch(e){toast(e.message)}
 }
 const send=(room,body,extra={})=>api('POST','/api/rooms/'+room+'/messages',{body,formatted:true,...extra});
 async function flush(){
  if(flushing||!navigator.onLine||!state.me)return;
  const id=state.me.id;flushing=true;
  try{while(state.me?.id===id){
   const list=get('out',[]);if(!list.length)break;
   const x=list[0];await send(x.room,x.body,{replyTo:x.replyTo,clientKey:x.uuid});
   if(state.me?.id===id)put('out',get('out',[]).filter(a=>a.uuid!==x.uuid));
  }}catch(e){toast(e.message)}finally{flushing=false}
 }
 window.addEventListener('online',flush);
 window.addEventListener('perks',e=>{level=e.detail.ultraUntil>Date.now()?2:e.detail.premiumUntil>Date.now()?1:0;paint()});
 document.addEventListener('dc:signout',()=>{stop();$('#eco-icon')?.remove();level=0;me=null;document.querySelectorAll('.eco').forEach(x=>x.closest('dialog')?.close())});
 const read=f=>new Promise((resolve,reject)=>{if(!f||f.size>2097152)return reject(Error('2 MB gacha fayl tanlang'));const fr=new FileReader();fr.onload=()=>resolve(fr.result);fr.onerror=reject;fr.readAsDataURL(f)});
 function download(file,name){const a=h('a',{download:name,href:URL.createObjectURL(file)});a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000)}
 function blob(data){const [type,raw]=data.split(',');return new Blob([Uint8Array.from(atob(raw),c=>c.charCodeAt(0))],{type:type.slice(5).split(';')[0]})}
 const fmt=n=>new Date(n).toLocaleString();
 const groups=[
 ['Hisob va hamjamiyat',0,{home:'Ball darajasi · Promokod · E’lonlar',space:'DarkChat Space · Postlar va obunalar',tools:'Chatlarni mahkamlash va arxiv',offline:'Oflayn navbat · Qo‘ng‘iroqlar tarixi',silent:'Ovozsiz xabar · Spoyler',once:'Bir martalik rasm yoki video',capsule:'Vaqt kapsulasi',note:'Birgalikdagi qaydlar',export:'Chatni TXT yoki PDF saqlash',location:'Jonli joylashuv · 1 daqiqa',watch:'Birga video ko‘rish',game:'DarkChat Games · X va O',chess:'Shaxmat',checkers:'Shashka',voice:'Ovozli xona',mini:'Mini Apps · Kalkulyator va viktorina',bots:'DarkChat Bots · Tezkor javoblar'}],
 ['Ijod va shaxsiylashtirish',1,{style:'Chat rangi · Xabar animatsiyasi',draw:'DarkChat Studio · Rasm va stiker',card:'Profil musiqasi · Belgi · Profillar',greet:'Tabriknoma yaratish',scheduleStory:'Hikoyani rejalashtirish',sound:'Bildirishnoma studiyasi',icon:'Shaxsiy sayt ikonkasi'}],
 ['DarkChat Ultra',2,{wall:'Jonli fonlar',ai:'AI yordamchi · Xotira · Javoblar',study:'DarkChat Learn · AI test',theme:'AI dizayn generatori',image:'AI rasm generatori',web:'AI internet qidiruvi',speech:'Ovozli o‘qish · Jonli subtitr',files:'DarkChat Cloud · Shaxsiy fayllar',meet:'DarkChat Meet · Ekran ulashish',code:'Code Playground · Hisoblash'}]
 ];
 const icons={space:'globe',tools:'bookmark',note:'edit',game:'hash',voice:'mic',style:'wall',draw:'pen',card:'user',greet:'smile',scheduleStory:'send',sound:'bell',icon:'image',ai:'bot',study:'file',image:'image',web:'search',files:'attach',meet:'video',code:'code',speech:'mic',wall:'wall'};
 function rows({w,row,group,box,home,action,el,closeButton}){
  level=w.ultraUntil>Date.now()?2:w.premiumUntil>Date.now()?1:0;
  const r=state.cur,uid=state.me.id;
  const room=()=>{if(!state.rooms.has(r)||state.cur!==r)throw Error('Avval chatni oching');return r};
  for(const [title,tier,labels] of groups){
   group(title,tier);
   for(const [k,name] of Object.entries(labels))row(name,()=>view(k,name),'›',tier,icons[k]||'sparkles');
  }
  async function view(k,name){
   stop();const p=h('section',{class:'eco'}),err=h('p',{role:'status'}),out=h('div',{class:'eco-out'});
   const cleanup=[];let closed=false;
   stop=()=>{if(closed)return;closed=true;for(const f of cleanup)f()};
   const leave=stop;box.addEventListener('close',leave,{once:true});
   const back=action('← Sozlamalar',async()=>{leave();home(await api('GET','/api/wallet'))});
   box.replaceChildren(back,h('h2',{class:'eco-title'},name),p,err,out,closeButton());box.scrollTop=0;
   const add=(...items)=>p.append(...items),line=s=>add(h('p',{},s)),show=s=>out.replaceChildren(h('p',{},s));
   const btn=(s,f)=>action(s,async()=>{if(state.me?.id!==uid||closed)return;err.textContent='';try{await f()}catch(e){err.textContent=e.message||'Xatolik'}});
   const go=(s,f)=>add(btn(s,f)),field=(title,type='text')=>{const x=type==='area'?h('textarea',{rows:4}):h('input',{type});x.placeholder=title;x.setAttribute('aria-label',title);add(x);return x};
   const list=values=>{const x=h('select',{});for(const [v,label] of values)x.add(new Option(label,v));add(x);return x};
   const refresh=()=>view(k,name),run=(op,args)=>post(op,{room:room(),...args});
   const every=(fn,ms=3000)=>{let busy=false;const timer=setInterval(async()=>{if(!p.isConnected||!box.open)return leave();if(busy)return;busy=true;try{await fn()}catch(e){err.textContent=e.message;clearInterval(timer)}finally{busy=false}},ms);cleanup.push(()=>clearInterval(timer))};
   const downloadText=(s,n)=>download(new Blob([s],{type:'text/plain;charset=utf-8'}),n);
   const chat=['tools','silent','once','capsule','note','export','location','watch','game','chess','checkers','voice','style','wall','meet'];
   if(chat.includes(k)){if(!state.rooms.has(r)){line('Avval chatni oching');return}line('Chat · '+roomTitle(state.rooms.get(r)))}
   if(k==='home'){
    const x=await post('home');line(rank(x.points)+' · '+x.points+' ball');
    line('Bronze 100 · Silver 500 · Gold 1 000 · Diamond 5 000 · Legend 10 000 · Dark Master 50 000');
    for(const item of x.history||[])line(fmt(item.t)+' · '+item.body);
    for(const [v,n] of Object.entries({news:'E’lon',event:'Tadbir',update:'Yangilik'}))if(x[v])line(n+' · '+x[v]);
    const c=field('Promokod');go('Faollashtirish',async()=>{await post('code',{code:c.value});const z=await api('GET','/api/wallet');window.dispatchEvent(new CustomEvent('perks',{detail:z}));home(z);toast('Obuna faollashdi')});
    go('Hikoyalar navbati',async()=>{out.replaceChildren();for(const a of await post('scheduleStory.list'))out.append(btn(fmt(a.due)+' · Bekor qilish',async()=>{await post('scheduleStory.delete',{id:a.id});refresh()}));if(!out.children.length)show('Navbat bo‘sh')})
   }else if(k==='space'){
    line('Postlarni DarkChat foydalanuvchilari ko‘radi.');const text=field('Yangi post','area');
    const update=async(op='space',data={})=>{
     const posts=await post(op,data);out.replaceChildren();let following=false;
     const feed=h('div',{});out.append(btn('Barcha postlar / Obunalar',()=>{following=!following;draw()}),feed);
     function draw(){feed.replaceChildren();for(const a of posts.filter(a=>!following||a.follows)){
      const id=a.id,card=h('article',{},h('b',{},'@'+a.username+'  '+(a.card.badge?'· '+a.card.badge:'')),h('small',{},fmt(a.stamp)),h('p',{},a.body));
      if(a.card.ultra)card.classList.add('eco-vip');
      if(a.card.music)card.append(h('a',{href:a.card.music,target:'_blank',rel:'noopener noreferrer'},'♫ Musiqa ↗'));
      card.append(btn((a.liked?'♥ ':'♡ ')+a.likes,()=>update('space.like',{id,on:!a.liked})),a.uid===uid?btn('O‘chirish',()=>confirm('Post o‘chirilsinmi?')&&update('space.delete',{id})):btn(a.follows?'Obunani bekor qilish':'Obuna',()=>update('space.follow',{username:a.username,on:!a.follows})));
      for(const c of a.comments)card.append(h('p',{},'@'+c.username+' · '+c.body));
      const reply=h('input',{placeholder:'Izoh',maxlength:400});card.append(reply,btn('Izoh yozish',()=>update('space.comment',{id,body:reply.value})));feed.append(card)
     }if(!feed.children.length)feed.append('Hozircha post yo‘q')}
     draw()
    };
    go('Joylash',async()=>{await update('space.post',{body:text.value});text.value=''});await update()
   }else if(k==='tools'){
    for(const [a,b,c] of [['pin','Mahkamlash','Mahkamlashni olib tashlash'],['arc','Arxivga olish','Arxivdan chiqarish']])go(get(a+r)?c:b,()=>{put(a+r,!get(a+r));DC.renderSidebar();refresh()});
    for(const x of state.rooms.values())if(get('arc'+x.id))go('↩ '+roomTitle(x),()=>{put('arc'+x.id,false);DC.renderSidebar();refresh()})
   }else if(k==='offline'){
    line('Oflayn matnlar shu brauzerda saqlanadi. Internet qaytgach avtomatik yuboriladi.');
    for(const x of get('out',[]))go('Bekor qilish · '+x.body.slice(0,50),()=>{put('out',get('out',[]).filter(a=>a.uuid!==x.uuid));refresh()});
    go('Yuborishni qayta sinash',async()=>{await flush();refresh()});
    for(const x of get('calls',[]))line(fmt(x.t)+' · '+x.name+' · '+x.kind+(x.incoming?' ↙':' ↗'));
    go('Tarixni tozalash',()=>{put('calls',[]);refresh()})
   }else if(k==='silent'){
    const text=field('Matn','area');
    const image=field('Spoyler uchun rasm','file');image.accept='image/png,image/jpeg,image/webp';
    go('Rasmni spoyler bilan yuborish',async()=>{const f=image.files[0];if(!f||!['image/png','image/jpeg','image/webp'].includes(f.type))throw Error('Rasm tanlang');const rid=room();await ChatFeatures.withUploads([new File([f],'spoiler-'+f.name,{type:f.type})],false,assets=>send(rid,'',{assets}));box.close()});
    for(const [label,silent] of [['Ovozsiz yuborish',true],['Spoyler yuborish',false]])go(label,async()=>{if(!text.value.trim())return;await send(room(),silent?text.value:'||'+text.value.replace(/[|\n]/g,' ')+'||',{silent});box.close()})
   }else if(k==='note'){
    const cur=await run('note'),x=field('Umumiy qayd','area');x.maxLength=6000;x.value=cur.body;
    go('Saqlash',async()=>{const next=await run('note.save',{body:x.value,version:cur.version});cur.version=next.version;show('Saqlandi')});
    go('Yangilash',refresh)
   }else if(k==='export'){
    line('Joriy chatning matnli xabarlari.');const collect=async()=>{let after=0,lines=[];for(;;){const page=await run('export',{after});for(const x of page)lines.push(fmt(x.created)+' · '+x.display+'\n'+x.body);if(page.length<500)break;after=page.at(-1).id}return lines.join('\n\n')};
    go('TXT yuklash',async()=>downloadText(await collect(),'DarkChat.txt'));
    go('Chop etish / PDF',async()=>{const data=await collect(),d=h('pre',{class:'dc-print'},data);document.body.append(d);try{window.print()}finally{d.remove()}})
   }else if(k==='once'||k==='capsule'||k==='scheduleStory'){
    const once=k==='once',story=k==='scheduleStory';
    if(once&&state.rooms.get(r).kind!=='dm'){line('Shaxsiy chatni tanlang');return}
    if(once)line('2 MB gacha. Bir marta ochiladi. Ekran yozuvi yoki nusxa olishdan himoya qilmaydi.');
    if(!story)line('Shu bo‘limda ochiladi. Ochilish vaqtidan 24 soat o‘tib o‘chadi.');
    const x=field(once?'Rasm yoki video':'Matn',once?'file':'area');if(once)x.accept='image/png,image/jpeg,image/webp,video/mp4,video/webm';
    const due=!once&&field('Qurilma vaqti','datetime-local');
    go(story?'Rejalashtirish':'Yuborish',async()=>{const a={body:once?await read(x.files[0]):x.value,due:due?new Date(due.value).getTime():0};if(story)await post(k,a);else await run(k+'.add',a);toast('Saqlandi');await refresh()});
    go('Yangilash',refresh);
    for(const item of story?await post(k+'.list'):await run(k)){
     const id=item.id;
     if(story)go(fmt(item.due)+' · Bekor qilish',async()=>{await post(k+'.delete',{id});refresh()});
     else if(once&&item.uid===uid)line('Yuborildi · '+fmt(item.due));
     else go('Ochish · '+fmt(item.due),async()=>{const x=await run(k+'.open',{id});if(!once)return show(x.body);
      const v=x.body.startsWith('data:video'),url=v?URL.createObjectURL(blob(x.body)):x.body;
      const dialog=openDialog('Bir marta',h(v?'video':'img',{src:url,controls:v,class:'dc-once'}));dialog.addEventListener('close',()=>{if(v)URL.revokeObjectURL(url);if(box.open)refresh()})
     })
    }
   }else if(k==='location'){
    if(state.rooms.get(r).kind!=='dm'){line('Faqat shaxsiy chatda ishlaydi');return}
    line('Rozilik bersangiz, shu oynada 1 daqiqa davomida koordinatalar yangilanadi. Oxirgi nuqta 60 soniyada o‘chadi.');
    let watch,timer,last=0;
    const end=()=>{if(watch!=null){navigator.geolocation.clearWatch(watch);watch=null;clearTimeout(timer);if(state.me?.id===uid)post('location.stop',{room:r}).catch(()=>{});err.textContent='Ulashish tugadi'}};
    cleanup.push(end);
    go('1 daqiqa ulashish',()=>{if(watch!=null||!confirm('Shu suhbatdosh bilan joylashuv ulashilsinmi?'))return;
     watch=navigator.geolocation.watchPosition(pos=>{if(watch==null||Date.now()-last<5000)return;last=Date.now();run('location.put',{lat:pos.coords.latitude,lon:pos.coords.longitude}).catch(end)},e=>{end();err.textContent=e.message});timer=setTimeout(end,60000)});
    go('To‘xtatish',end);
    const sync=async()=>{const a=await run('location');out.replaceChildren(...a.map(x=>h('a',{target:'_blank',rel:'noreferrer',href:'https://www.openstreetmap.org/?mlat='+x.lat+'&mlon='+x.lon},x.name+' · Xaritada ko‘rish ↗')))};await sync();every(sync,6000)
   }else if(k==='chess'||k==='checkers'){
    line('Ikki hisobdan shu chatda o‘ynang. Birinchi o‘yinchi oq. '+(k==='chess'?'Piyoda avtomatik farzinga aylanadi.':'Ingliz shashkasi. Urish majburiy.'));
    const grid=h('div',{class:'eco-board'});add(grid);let from,version;
    const draw=g=>{
     const v=JSON.stringify(g);if(v===version)return;version=v;from=null;
     const side=x=>x==='w'?'Oq':x==='b'?'Qora':x;
     show(g.result?'Natija · '+side(g.result):'Navbat · '+side(g.turn));
     grid.replaceChildren(...g.cells.map((c,i)=>{
      const n=btn(k==='chess'?c:({w:'○',b:'●',W:'♔',B:'♚'})[c]||'',async()=>{
       if(from==null){if(!c)return;from=i;n.classList.add('chosen');return}
       const start=from;from=null;grid.children[start].classList.remove('chosen');
       if(start!==i)draw(await run(k+'.move',{from:start,to:i}))
      });n.dataset.dark=(i%8+Math.floor(i/8))%2;n.setAttribute('aria-label','abcdefgh'[i%8]+(8-Math.floor(i/8)));return n
     }))
    };
    go('Yangi o‘yin',async()=>{if(confirm('O‘yinni yangidan boshlaysizmi?'))draw(await run(k+'.reset'))});
    const sync=async()=>draw(await run(k));await sync();every(sync)
   }else if(k==='game'){
    const grid=h('div',{class:'eco-grid'});add(grid);
    const draw=g=>{grid.replaceChildren(...g.cells.map((c,id)=>btn(c||'·',async()=>draw(await run('game.move',{id})))));show(g.winner?'Natija · '+g.winner:'Navbat · '+g.turn)};
    go('Yangi o‘yin',async()=>draw(await run('game.reset')));const sync=async()=>draw(await run('game'));await sync();every(sync)
   }else if(k==='watch'){
    line('Chatda yuklangan videoni tanlang. Ikkala tomon ham shu oynani ochishi kerak.');
    const videos=(state.msgs.get(r)||[]).flatMap(m=>m.assets||[]).filter(a=>a.mime.startsWith('video/'));
    const choice=list(videos.map(x=>[x.id,x.name])),v=h('video',{controls:true,playsinline:true});add(v);
    let current='';
    const sync=async()=>{const a=await run('watch');if(!a.video)return;if(current!==a.video){current=a.video;v.src=ChatFeatures.path(current)}
     const pos=a.time+(a.playing?(a.now-a.stamp)/1000:0);if(Math.abs(v.currentTime-pos)>1)v.currentTime=pos;
     if(a.playing&&v.paused&&!v.ended)v.play().catch(()=>show('Videoni qo‘lda ishga tushiring'));if(!a.playing)v.pause()};
    go('Tanlangan videoni ulashish',async()=>{await run('watch.set',{video:choice.value,time:0,playing:false});await sync()});
    for(const on of [true,false])go(on?'Birga boshlash':'Pauza',async()=>{await run('watch.set',{video:current,time:v.currentTime,playing:on});await sync()});
    await sync();every(sync);cleanup.push(()=>v.pause())
   }else await more({k,r,run,post,p,out,line,add,field,list,go,btn,show,box,cleanup,refresh,err,room})
  }
 }
 async function more({k,r,run,post,p,out,line,add,field,list,go,btn,show,box,cleanup,refresh,err,room}){
  if(k==='voice'){
   line('Ovozli xona · 10 soniyagacha gapiring. Audio shu xonani ochganlarga uzatiladi, bazaga yozilmaydi.');
   const es=state.es;
   const listen=e=>{const x=JSON.parse(e.data);if(x.room!==r)return;
    const url=URL.createObjectURL(blob(x.audio)),a=h('audio',{src:url,controls:true});
    cleanup.push(()=>{a.pause();URL.revokeObjectURL(url)});out.prepend(h('article',{},x.name,a));a.play().catch(()=>{})};
   if(!es)throw Error('Qayta kiring');
   es.addEventListener('eco-voice',listen);let rec,stream,closed=false;
   cleanup.push(()=>{closed=true;es.removeEventListener('eco-voice',listen);stream?.getTracks().forEach(t=>t.stop())});
   go('Yozishni boshlash',async()=>{if(rec?.state==='recording')return;
    stream=await navigator.mediaDevices.getUserMedia({audio:true});if(closed){stream.getTracks().forEach(t=>t.stop());return}
    const parts=[];const session=rec=new MediaRecorder(stream,{audioBitsPerSecond:32000});session.ondataavailable=e=>parts.push(e.data);
    session.onstop=async()=>{session.stream.getTracks().forEach(t=>t.stop());if(closed)return;try{const audio=await read(new Blob(parts,{type:session.mimeType.split(';')[0]}));await run('voice',{audio});err.textContent='Yuborildi'}catch(e){err.textContent=e.message}};
    session.start();err.textContent='Yozilmoqda…';setTimeout(()=>{if(session.state==='recording')session.stop()},10000)});
   go('Tugatish va yuborish',()=>{if(rec?.state==='recording')rec.stop()})
  }else if(k==='style'||k==='wall'){
   if(k==='style'){
    const color=field('Xabar rangi','color');color.value=get('tone'+r,'#4545b8');
    const fx=list([['','Oddiy'],['rise','Ko‘tarilish'],['glow','Yorqinlik']]);fx.value=get('fx'+r,'');
    go('Saqlash',()=>{put('tone'+r,color.value);put('fx'+r,fx.value);paint();box.close()});
    go('Tiklash',()=>{put('tone'+r,'');put('fx'+r,'');paint();box.close()})
   }else for(const [v,n] of [['ice','Muz okeani'],['sky','Tungi osmon'],['','O‘chirish']])go(n,()=>{put('wall'+r,v);paint();box.close()})
  }else if(k==='draw'||k==='greet'||k==='image'){
   const canvas=h('canvas',{width:640,height:480}),c=canvas.getContext('2d');
   const color=field('Rang','color');color.value='#5342db';
   const text=field(k==='image'?'Manzara ta’rifi':'Yozuv');add(canvas);
   if(k==='image'){
    line('Gemini ranglar va manzara elementlarini tanlaydi. Brauzer ularni chizadi.');
    go('Gemini bilan chizish',async()=>{
     const {text:spec}=await post('ai',{mode:'art',body:text.value});
     const palette=spec.match(/#[\da-f]{6}/gi);if(!palette||palette.length<4)throw Error('Ranglarni qayta yarating');
     const g=c.createLinearGradient(0,0,0,480);g.addColorStop(0,palette[0]);g.addColorStop(1,palette[1]);c.fillStyle=g;c.fillRect(0,0,640,480);
     c.fillStyle=palette[2];c.beginPath();c.arc(430,158,77,0,7);c.fill();
     for(let i=0;i<4;i++){c.fillStyle=palette[3+i%Math.max(1,palette.length-3)];c.beginPath();c.moveTo(0,480);for(let x=0;x<=650;x+=10)c.lineTo(x,240+i*58+54*Math.sin(x/92+i*5)+16*Math.cos(x/37));c.lineTo(640,480);c.fill()}
    })
   }else{
    const file=field('Rasm','file');file.accept='image/png,image/jpeg,image/webp';
    file.onchange=async()=>{try{const im=await createImageBitmap(file.files[0]);const scale=Math.min(640/im.width,480/im.height);c.drawImage(im,(640-im.width*scale)/2,(480-im.height*scale)/2,im.width*scale,im.height*scale);im.close()}catch{show('Rasmni ochib bo‘lmadi')}};
    if(k==='greet'){c.fillStyle='#262050';c.fillRect(0,0,640,480);c.fillStyle='#ffd591';c.font='76px serif';c.fillText('✦  ✧  ✦',140,140);color.value='#ffffff'}
    const xy=e=>{const b=canvas.getBoundingClientRect();return [(e.clientX-b.x)*640/b.width,(e.clientY-b.y)*480/b.height]};
    canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);c.beginPath();c.moveTo(...xy(e))};
    canvas.onpointermove=e=>{if(!canvas.hasPointerCapture(e.pointerId))return;c.strokeStyle=color.value;c.lineWidth=8;c.lineCap='round';c.lineTo(...xy(e));c.stroke()};
    go('Yozuv qo‘shish',()=>{c.font='bold 40px sans-serif';c.fillStyle=color.value;c.textAlign='center';c.fillText(text.value,320,265,600)});
    go('Tozalash',()=>c.clearRect(0,0,640,480))
   }
   const png=()=>new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
   go('PNG yuklash',async()=>download(await png(),'DarkChat.png'));
   go('Chatga rasm yuborish',async()=>{const id=room();await ChatFeatures.withUploads([new File([await png()],'sticker.png',{type:'image/png'})],false,assets=>send(id,'',{assets}));box.close()})
  }else if(k==='card'){
   line('Space postlari uchun belgi va musiqa havolasi. Saqlangan ko‘rinishlarni shu qurilmadan tanlaysiz.');
   const badge=field('Belgi'),music=field('Musiqa · https://','url');
   go('Saqlash va faollashtirish',async()=>{const data={badge:badge.value,music:music.value};await post('card',data);put('cards',[data,...get('cards',[])].slice(0,8));refresh()});
   for(const c of get('cards',[]))go(c.badge||'Oddiy',async()=>{await post('card',c);show('Faollashtirildi')})
  }else if(k==='icon'){
   const f=field('PNG ikonka','file');f.accept='image/png';
   line('Brauzer yorlig‘i uchun. O‘rnatilgan APK ikonkasi o‘zgarmaydi.');
   go('Qo‘llash',async()=>{const v=await read(f.files[0]);if(!v.startsWith('data:image/png')||v.length>250000)throw Error('180 KB gacha PNG');put('icon',v);icon(v)})
  }else if(k==='sound'){
   const x=field('Chastota','range');x.min=240;x.max=1300;x.value=get('freq',600);
   go('Eshitish',()=>{const a=new AudioContext(),o=a.createOscillator(),gain=a.createGain();o.frequency.value=+x.value;gain.gain.value=.05;o.connect(gain).connect(a.destination);o.start();o.stop(a.currentTime+.3);o.onended=()=>a.close()});
   go('Chat uchun saqlash',async()=>{await api('POST','/api/studio',{op:'sound',room:room(),value:'soft'});put('freq',+x.value);show('Soft ovozi yangilandi')})
  }else if(k==='files'){
   line('Har fayl 2 MB gacha. Hisob uchun taxminan 20 MB. Serverda saqlanadi.');
   const f=field('Fayl','file');go('Yuklash',async()=>{const body=await read(f.files[0]);await post('files.add',{name:f.files[0].name,body});refresh()});
   for(const a of await post('files')){go('↓ '+a.name,async()=>download(blob((await post('files.get',{id:a.id})).body),a.name));go('O‘chirish · '+a.name,async()=>{if(confirm('Fayl o‘chirilsinmi?')){await post('files.delete',{id:a.id});refresh()}})}
  }else if(k==='meet'){
   if(state.rooms.get(r).kind!=='dm'){line('Shaxsiy chatni oching');return}
   for(const [mode,name] of [['screen','Ekran ulashish'],['video','Videoqo‘ng‘iroq'],['voice','Audioqo‘ng‘iroq']])go(name,()=>{box.close();return DarkCalls.start(state.rooms.get(r),mode)})
  }else if(k==='speech'){
   const x=field('O‘qiladigan matn','area');
   go('Ovozli o‘qish',()=>{const u=new SpeechSynthesisUtterance(x.value);u.lang='uz-UZ';speechSynthesis.speak(u)});
   const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
   if(Speech){let rec;line('Subtitr qurilma mikrofonidan olinadi. Brauzer audio xizmatidan foydalanishi mumkin.');
    go('Subtitr boshlash',()=>{rec?.abort();rec=new Speech();rec.lang='uz-UZ';rec.continuous=true;rec.onresult=e=>{x.value+=' '+e.results[e.resultIndex][0].transcript};rec.onerror=e=>show(e.error);rec.start()});go('To‘xtatish',()=>rec?.stop());cleanup.push(()=>rec?.abort())}else line('Bu brauzer subtitrni qo‘llamaydi.');
   cleanup.push(()=>window.speechSynthesis?.cancel())
  }else if(k==='mini'||k==='code'){
   line('Hisoblash · + − * / va qavslar. Masalan, (5+3)*2');
   const v=field('Ifoda');go('Hisoblash',()=>show(String(calc(v.value))));
   if(k==='mini'){const next=()=>{const a=1+Math.floor(Math.random()*12),b=1+Math.floor(Math.random()*12);out.replaceChildren(h('p',{},a+' × '+b+' = ?'),...[0,1,2].sort(()=>Math.random()-.5).map(n=>btn(String(a*b+n),()=>n===0?(toast('To‘g‘ri'),next()):toast('Yana urinib ko‘ring'))))};next()}
  }else if(k==='bots'){
   line('Kalit so‘zga mos javobni tayyorlaydi. Yuborishdan avval tekshiring.');
   go(get('autoBot',false)?'Avtomatik qoralamani o‘chirish':'Ochiq chatda avtomatik qoralama yaratish',()=>{put('autoBot',!get('autoBot',false));refresh()});
   const word=field('Kalit so‘z'),reply=field('Javob','area');
   go('Qoida qo‘shish',()=>{if(!word.value.trim()||!reply.value.trim())return;put('bots',[...get('bots',[]),[word.value.trim(),reply.value]].slice(-40));refresh()});
   const msg=field('Xabar');go('Tekshirish',()=>show(get('bots',[]).find(([s])=>msg.value.toLowerCase().includes(s.toLowerCase()))?.[1]||'Mos javob yo‘q'));
   get('bots',[]).forEach(([a,b],i)=>{go(a+' → '+b,()=>draft(b,box));go('Qoidani o‘chirish',()=>{put('bots',get('bots',[]).filter((_,j)=>i!==j));refresh()})})
  }else{
   line('So‘rov Gemini xizmatiga yuboriladi. Maxfiy ma’lumot kiritmang.');
   const x=field('Savol yoki matn','area'),memory=k==='ai'?field('Ixtiyoriy xotira','area'):null;
   if(memory){memory.value=get('memory','');go('Shu qurilmaga saqlash',()=>{put('memory',memory.value.slice(0,500));show('Saqlandi')});go('Xotirani o‘chirish',()=>{put('memory','');memory.value=''})}
   for(const mode of k==='ai'?['ask','reply']:[k])go(mode==='reply'?'Javob tayyorlash':'Gemini’ga yuborish',async()=>{
    const a=await post('ai',{mode,body:[memory?.value,x.value].filter(Boolean).join('\n')});show(a.text);
    if(mode==='reply')out.append(btn('Qoralamaga olish',()=>draft(a.text,box)));
    if(mode==='theme'){const color=a.text.match(/#[\da-f]{6}/i)?.[0];if(color)out.append(btn('Chat rangini qo‘llash',()=>{put('tone'+room(),color);paint();box.close()}))}
    for(const link of a.links||[])if(/^https:\/\//.test(link.uri))out.append(h('a',{href:link.uri,target:'_blank',rel:'noreferrer'},link.title))
   })
  }
 }
 function draft(text,box){const x=$('#input');if(x.value&&!confirm('Qoralama almashtirilsinmi?'))return;x.value=text;x.dispatchEvent(new Event('input'));box.close();x.focus()}
 function calc(s){
  s=s.replace(/\s/g,'');let i=0;
  function atom(){if(s[i]==='-'){i++;return -atom()}if(s[i]==='('){i++;const v=sum();if(s[i++]!==')')throw Error('Qavs');return v}const n=s.slice(i).match(/^\d+(?:\.\d+)?/);if(!n)throw Error('Son kerak');i+=n[0].length;return +n[0]}
  function mul(){let n=atom();while(['*','/'].includes(s[i]))n=s[i++]==='*'?n*atom():n/atom();return n}
  function sum(){let n=mul();while(['+','-'].includes(s[i]))n=s[i++]==='+'?n+mul():n-mul();return n}
  if(s.length>200)throw Error('200 belgi');const v=sum();if(i!==s.length||!Number.isFinite(v))throw Error('Ifodani tekshiring');return v
 }
 function suggest(m){
  if(m.room!==state.cur||!m.body||!state.me||m.deleted||!get('autoBot',false))return;
  const rule=get('bots',[]).find(([s])=>m.body.toLowerCase().includes(s.toLowerCase()));
  if(!rule)return;
  const input=$('#input');if(input.value)return;
  input.value=rule[1];input.dispatchEvent(new Event('input'));toast('Bot qoralama tayyorladi. Yuborishdan oldin tekshiring.')
 }
 function icon(src){let n=$('#eco-icon');if(!n){n=h('link',{id:'eco-icon',rel:'icon'});document.head.append(n)}n.href=src}
 function swipe(row,m){if(m.deleted)return;let x,y;row.addEventListener('touchstart',e=>{x=e.touches[0].clientX;y=e.touches[0].clientY},{passive:true});row.addEventListener('touchend',e=>{const t=e.changedTouches[0];if(t.clientX-x>76&&Math.abs(t.clientY-y)<32)DC.startReply(m)},{passive:true})}
 async function reads(m){try{const a=await post('reads',{room:m.room,id:m.id});openDialog('O‘qilgan · oxirgi belgi',...a.map(x=>h('p',{},x.display+' · '+(x.stamp?fmt(x.stamp):'✓'))),a.length?'':'Hali o‘qilmagan')}catch(e){toast(e.message)}}
 window.Eco={suggest,init,rows,paint,swipe,reads,archived:id=>get('arc'+id,false),pin:id=>Number(get('pin'+id,false)),freq:()=>level?get('freq',420):420,
 queue(room,body,replyTo){const a=get('out',[]);if(a.length>=50||!confirm('Internet yo‘q. Matn shu qurilmada saqlanib, internet qaytganda yuborilsinmi?'))return false;put('out',[...a,{room,body,replyTo,uuid:crypto.randomUUID()}]);toast('Navbatga qo‘shildi');return true},
 call(x){put('calls',[{name:x.name,kind:x.kind,incoming:x.incoming,t:Date.now()},...get('calls',[])].slice(0,50))}};
 if(state.me)init()
})();
