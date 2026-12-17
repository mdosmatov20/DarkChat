'use strict';
(()=>{
 const {h,api,state,toast,openDialog,roomTitle}=DC,tr=I18N.pick;
 const post=(op,fields={})=>api('POST','/api/ultra',{op,...fields});
 const $=s=>document.querySelector(s),root=document.documentElement;
 const title=()=>tr('Appearance','Оформление','Ko‘rinish');
 const theme=h('button',{type:'button',class:'mode-switch',onclick:()=>$('#themeBtn').click()});
 $('#auth .auth-top').append(theme);
 function paint(){
  const dark=root.dataset.theme==='dark';
  theme.textContent=dark?'☀':'☾';theme.title=title();theme.setAttribute('aria-label',title());
  $('meta[name=theme-color]').content=dark?'#10283f':'#e4f4ff';
 }
 new MutationObserver(paint).observe(root,{attributes:true,attributeFilter:['data-theme']});paint();I18N.onChange(paint);
 let installer;
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installer=e});
 if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
 const login=h('button',{type:'button',id:'passLogin'},'Passkey');
 $('#qrStart').after(login);
 login.onclick=async()=>{
  login.disabled=true;
  try{
   const optionsJSON=await post('keyLogin');
   const response=await SimpleWebAuthnBrowser.startAuthentication({optionsJSON});
   await post('keyLoginFinish',{response,challenge:optionsJSON.challenge,code:$('#otp').value.trim()});
   location.reload();
  }catch(e){$('#authErr').textContent=e.message}finally{login.disabled=false}
 };
 const focusKey=()=> 'focus.'+state.me?.id;
 const focused=()=>Number(localStorage.getItem(focusKey()))>Date.now();
 const bar=h('button',{type:'button',class:'pin-line',hidden:true});
 $('#list').before(bar);
 let current=[];
 async function pins(room){
  bar.hidden=true;
  try{const list=await post('pins',{room});if(state.cur===room)draw(list)}catch{}
 }
 function draw(list){
  current=list;bar.hidden=!list.length;
  if(list.length)bar.textContent='📌 '+(list[0].body||'#'+list[0].id)+' · '+list.length;
 }
 bar.onclick=()=>{
  const d=openDialog('📌',...current.map(m=>h('button',{class:'pin-choice',onclick:()=>{d.close();DC.jumpTo(m.id)}},m.body||'#'+m.id)));
 };
 async function pin(m){
  try{const list=await post('pin',{room:m.room,mid:m.id});if(state.cur===m.room)draw(list);document.body.click()}catch(e){toast(e.message)}
 }
 async function entry(){
  const u=new URL(location.href),token=u.searchParams.get('invite');
  if(!token)return;
  u.searchParams.delete('invite');history.replaceState(null,'',u);
  try{const info=await post('joinInfo',{token});
   if(confirm(tr('Join channel','Вступить в канал','Kanalga qo‘shilasizmi')+' #'+info.name+'?')){
    await post('join',{token});sessionStorage.setItem('dc-invite',info.id);location.reload();
   }
  }catch(e){toast(e.message)}
 }
 async function record(video){
  const room=state.cur;
  if(!room||!navigator.mediaDevices||!window.MediaRecorder)return toast('HTTPS · MediaRecorder');
  let stream,rec,url,timer;
  const player=h(video?'video':'audio',{class:video?'round-video':'rec-play',playsinline:true,muted:true,autoplay:true});
  const label=h('p',{},tr('Permission…','Разрешение…','Ruxsat kutilmoqda…'));
  const stop=h('button',{class:'primary',disabled:true},'■ '+tr('Stop','Стоп','To‘xtatish'));
  const send=h('button',{class:'primary',hidden:true},DC.t('send'));
  const d=openDialog(video?tr('Video message','Видео','Video xabar'):tr('Voice message','Голосовое','Ovozli xabar'),player,label,stop,send);
  const release=()=>{clearInterval(timer);stream?.getTracks().forEach(t=>t.stop())};
  d.addEventListener('close',()=>{if(rec?.state==='recording')rec.stop();release();if(url)URL.revokeObjectURL(url)});
  try{
   stream=await navigator.mediaDevices.getUserMedia({audio:true,video:video?{width:480,height:480,facingMode:'user'}:false});
   if(!d.open)return release();
   if(video){player.muted=true;player.srcObject=stream}
   rec=new MediaRecorder(stream);const chunks=[];
   rec.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
   rec.onstop=()=>{
    release();if(!d.open)return;
    const type=rec.mimeType||chunks[0]?.type||'audio/webm';
    const file=new File(chunks, (video?'round-':'voice-')+Date.now()+(type.includes('mp4')?'.mp4':type.includes('ogg')?'.ogg':'.webm'),{type});
    if(!file.size){label.textContent='0 KB';return}
    player.srcObject=null;player.autoplay=false;player.controls=true;player.muted=false;
    player.src=url=URL.createObjectURL(file);label.textContent=roomTitle(state.rooms.get(room));
    stop.hidden=true;send.hidden=false;
    send.onclick=async()=>{
     send.disabled=true;
     try{const msg=await ChatFeatures.withUploads([file],false,assets=>api('POST','/api/rooms/'+room+'/messages',{assets}));DC.addMessage(msg);d.close()}
     catch(e){label.textContent=e.message;send.disabled=false}
    };
   };
   stop.onclick=()=>{if(rec.state==='recording')rec.stop()};
   rec.start();stop.disabled=false;let n=0;label.textContent='● 0 / 60 s';
   timer=setInterval(()=>{label.textContent='● '+(++n)+' / 60 s';if(n>=60)stop.click()},1000);
  }catch(e){release();label.textContent=e.message}
 }
 for(const [video,icon] of [[false,'🎙'],[true,'◉']]){
  const b=h('button',{type:'button',class:'icon recorder',onclick:()=>record(video)},icon);
  const name=()=>{b.title=video?tr('Video','Видео','Video xabar'):tr('Record','Запись','Ovoz yozish');b.setAttribute('aria-label',b.title)};
  name();I18N.onChange(name);$('#composerExtras').append(b);
 }
 function rows({row,group,box,home,w,el,action,closeButton}){
  const names={mode:title(),focus:tr('Focus mode','Фокус','Diqqat rejimi'),invite:tr('Invite link','Ссылка','Taklif havolasi'),keys:'Passkey',bin:tr('Recycle bin · 24 h','Корзина · 24 ч','Savat · 24 soat'),leaders:tr('Leaderboard · 7 days','Рейтинг · 7 дней','Reyting · 7 kun'),install:tr('Install DarkChat','Установить','Ilovani o‘rnatish')};
  group(tr('App and tools','Приложение','Ilova va vositalar'));
  for(const key in names)row(names[key],()=>view(key));
  row(DC.t('profile.cover'),()=>{box.close();$('#profileBtn').click()});
  async function view(key){
   const content=el('section','');content.className='plus-form';
   const line=text=>content.append(el('p',text)),add=(label,fn)=>content.append(action(label,fn));
   box.replaceChildren(el('h2',names[key]),content,action('← '+tr('Settings','Настройки','Sozlamalar'),()=>home(w)),closeButton());box.scrollTop=0;
   if(key==='mode'){
    for(const [id,text] of [['dark',tr('Dark','Тёмный','Qorong‘u')],['light',tr('Light','Светлый','Yorug‘')]])add((id===root.dataset.theme?'✓ ':'')+text,()=>{if(id!==root.dataset.theme)$('#themeBtn').click();view(key)});
    content.append(lookPicker());
   }else if(key==='focus'){
    if(focused())line('☾ '+new Date(+localStorage.getItem(focusKey())).toLocaleTimeString());
    for(const n of [15,60,120,0])add(n?n+' min':tr('Off','Выкл','O‘chirish'),()=>{localStorage.setItem(focusKey(),Date.now()+n*60000);view(key)});
   }else if(key==='invite'){
    const sel=el('select','');for(const r of state.rooms.values())if(r.kind==='channel')sel.add(new Option(roomTitle(r),r.id,false,r.id===state.cur));
    content.append(sel);const field=h('input',{readonly:true,hidden:true});content.append(field);
    add(tr('Create · 24 h','Создать · 24 ч','Yaratish · 24 soat'),async()=>{
     const {token}=await post('invite',{room:+sel.value});field.value=location.origin+'/?invite='+token;field.hidden=false;field.select();
     try{await navigator.clipboard.writeText(field.value);toast(tr('Copied','Скопировано','Nusxalandi'))}catch{}
    });
   }else if(key==='keys'){
    const pw=h('input',{type:'password',autocomplete:'current-password',placeholder:tr('Password','Пароль','Parol')});content.append(pw);
    add(tr('Add passkey','Добавить ключ','Passkey yaratish'),async()=>{
     const optionsJSON=await post('keyAdd',{password:pw.value});pw.value='';
     const response=await SimpleWebAuthnBrowser.startRegistration({optionsJSON});
     await post('keyAddFinish',{challenge:optionsJSON.challenge,response});await view(key);
    });
    for(const k of await post('keyList')){
     line(new Date(k.created).toLocaleString());add(DC.t('delete'),async()=>{if(confirm('Passkey · '+DC.t('delete')+'?')){await post('keyRemove',{id:k.id});view(key)}});
    }
   }else if(key==='bin'){
    const entries=await post('bin');if(!entries.length)line(tr('Empty','Пусто','Savat bo‘sh'));
    for(const m of entries){
     if(state.locks.has(m.room)&&state.cur!==m.room){line('🔒 PIN');continue}
     line(m.body.slice(0,100)||m.filename||'📎');add(tr('Restore','Восстановить','Tiklash'),async()=>{await post('restore',{mid:m.mid});await view(key)});
     add(DC.t('delete'),async()=>{if(confirm(DC.t('delete')+'?')){await post('erase',{mid:m.mid});await view(key)}});
    }
   }else if(key==='leaders'){
    line(tr('Public channel messages','Сообщения в каналах','Ochiq kanallardagi xabarlar'));
    const rows=await post('leaders');if(!rows.length)line('—');
    rows.forEach((r,i)=>content.append(h('div',{class:'stat-line'},(i+1)+'. '+r.display,h('b',{},r.n))));
   }else if(installer)add(names.install,async()=>{await installer.prompt();installer=null});
   else line(tr('Browser menu → Install app or Share → Add to Home Screen','Меню → Установить или Поделиться → На экран домой','Brauzer menyusi → Ilovani o‘rnatish yoki Ulashish → Bosh ekranga qo‘shish'));
  }
 }
 window.Ultra={entry,rows,pins,pin,focused};
})();
