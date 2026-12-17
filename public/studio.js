'use strict';
(()=>{
 const {state,api,h,toast,roomTitle,openDialog}=DC,tr=I18N.pick;
 const post=(op,data={})=>api('POST','/api/studio',{op,lang:I18N.lang,...data});
 const pref=room=>state.studio.prefs.find(p=>p.room===room)||{};
 const input=document.querySelector('#input'),timers=new Map(),translated=new Map(),auto=new Map();
 const today=()=>new Date().toLocaleDateString('sv-SE').slice(5);
 const birthdays=()=>state.studio.people.filter(p=>p.birthday===today());
 let audio;
 function sound(id){
  if(!id||id==='mute'||!window.AudioContext)return;
  audio??=new AudioContext();
  const wave=audio.createOscillator(),gain=audio.createGain();
  wave.frequency.value={soft:window.Eco?.freq()||420,bell:780,spark:1120}[id]||520;
  gain.gain.value=.08;gain.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.4);
  wave.connect(gain).connect(audio.destination);wave.start();wave.stop(audio.currentTime+.42);
 }
 document.addEventListener('pointerdown',()=>{if(window.AudioContext){audio??=new AudioContext();audio.resume().catch(()=>{})}},{once:true});
 function draft(room,value){
  clearTimeout(timers.get(room));timers.delete(room);state.drafts.set(room,value);
  post('draft',{room,value}).catch(e=>toast(e.message));
 }
 input.addEventListener('input',()=>{
  const room=state.cur,value=input.value;if(!room)return;
  clearTimeout(timers.get(room));timers.set(room,setTimeout(()=>draft(room,value),460));
 });
 document.addEventListener('dc:signout',()=>{auto.clear();translated.clear();timers.forEach(clearTimeout);timers.clear()});
 function sync({op,room,value}){
  let p=pref(room);if(!p.room){p.room=room;state.studio.prefs.push(p)}
  p[op]=value;
  if(op==='draft'){
   state.drafts.set(room,value);
   if(state.cur===room&&document.activeElement!==input&&!timers.has(room))input.value=value;
  }
 }
 async function voice(id){
  if(!confirm(tr('Send this audio to Gemini for transcription?','Отправить аудио в Gemini?','Matnga aylantirish uchun audio Gemini xizmatiga yuborilsinmi?')))return;
  try{const r=await post('voice',{room:state.cur,id});openDialog(tr('Transcript','Текст','Audio matni'),h('p',{},r.text))}catch(e){toast(e.message)}
 }
 async function translate(m,bubble){
  if(!auto.has(m.room)||state.cur!==m.room||m.id<=auto.get(m.room))return;
  const key=m.id+':'+I18N.lang+':'+m.body;
  try{
   if(!translated.has(key))translated.set(key,post('translate',{room:m.room,id:m.id}));
   const r=await translated.get(key);
   if(r.text&&r.text!==m.body&&auto.has(m.room))bubble.append(h('div',{class:'translated'},r.text));
  }catch(e){translated.delete(key);if(auto.delete(m.room))toast(e.message)}
 }
 const em=h('button',{type:'button',class:'icon gems',title:'Premium Emoji',onclick:()=>{
  if(!(state.me.premium_until>Date.now()))return toast(tr('Premium required','Нужен Premium','Premium kerak'));
  const d=openDialog('Premium Emoji',h('div',{class:'em-grid'},['🪐','💎','⚡','🌌','🔥','🦋'].map(v=>h('button',{type:'button',onclick:()=>{input.setRangeText(v,input.selectionStart,input.selectionEnd,'end');input.dispatchEvent(new Event('input'));d.close();input.focus()}},v))));
 }},'💎');
 document.querySelector('#composerExtras').append(em);
 function rows({group,row,box,home,w,el,action,closeButton}){
  const labels={
   stories:tr('Stories · 24h','Истории · 24 ч','Hikoyalar · 24 soat'),
   folder:tr('Chat folders','Папки','Chat papkalari'),
   sound:tr('Chat sounds','Звуки чата','Chat ovozlari'),
   effect:tr('Profile effects','Эффекты профиля','Profil effektlari'),
   birthday:tr('Birthdays','Дни рождения','Tug‘ilgan kunlar'),
   stats:tr('Statistics','Статистика','Statistika'),
   roles:tr('Channel roles','Роли канала','Kanal rollari'),
   translate:tr('Auto translate','Автоперевод','Avtomatik tarjima'),
   summary:tr('Unread summary','Сводка непрочитанных','O‘qilmagan xabarlar xulosasi')
  };
  window.studioOpen=view;group(tr('Chats and profile','Чаты и профиль','Chatlar va profil'));
  for(const key of Object.keys(labels))row(labels[key],()=>view(key),'›',({stats:1,effect:1,translate:2,summary:2})[key]||0,({stats:'poll',effect:'sparkles',translate:'globe',summary:'bot'})[key]);
  async function view(key,room=state.cur){
   const body=el('section','');body.className='plus-form';
   const line=text=>body.append(el('p',text));
   const add=(title,fn)=>body.append(action(title,fn));
   const save=tr('Save','Сохранить','Saqlash');
   const select=(items,value)=>{
    const list=el('select','');for(const [v,title] of items)list.add(new Option(title,v,false,v===value));body.append(list);return list;
   };
   const back=action('← '+tr('Settings','Настройки','Sozlamalar'),()=>home(w));
   box.replaceChildren(el('h2',labels[key]),body,back,closeButton());box.scrollTop=0;
   if(['folder','sound','roles','translate','summary'].includes(key)){
    const options=[...state.rooms.values()].filter(r=>key!=='roles'||r.kind==='channel');
    if(!options.length)return line('—');
    const list=select(options.map(r=>[r.id,roomTitle(r)]),room);list.onchange=()=>view(key,+list.value).catch(e=>toast(e.message));room=+list.value;
   }
   if(key==='stories'){
    line(tr('Visible to direct chat contacts for 24 hours','Видно собеседникам 24 часа','Shaxsiy chatdagi suhbatdoshlaringiz 24 soat ko‘radi'));
    const field=h('textarea',{rows:3,maxlength:300,placeholder:tr('Share a moment','Что нового?','Bugun nima gap?')});body.append(field);
    const media=h('input',{type:'file',accept:'image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm'});body.append(media);
    add(tr('Publish','Опубликовать','Joylash'),async()=>{if(!field.value.trim()&&!media.files.length)return field.focus();if(media.files[0]?.size>52428800)throw Error('50 MB');await ChatFeatures.withUploads([...media.files],false,ids=>post('story',{body:field.value,media:ids[0]}));await view(key)});
    for(const s of await post('stories')){
     body.append(h('article',{class:'story-card'},h('b',{},s.display),h('small',{},new Date(s.created).toLocaleTimeString(I18N.lang)),s.media?h(s.mime.startsWith('video')?'video':'img',{src:ChatFeatures.path(s.media),controls:true,playsinline:true}):null,h('div',{},s.body)));
     if(s.uid===state.me.id)add(DC.t('delete'),async()=>{await post('removeStory',{id:s.id});await view(key)});
    }
   }else if(key==='stats'){
    const stats=await post('stats');
    for(const [n,name] of [[stats.total,tr('Messages','Сообщения','Xabarlar')],[stats.week,tr('Last 7 days','За неделю','Oxirgi 7 kun')],[stats.chats,tr('Active chats','Активные чаты','Faol chatlar')],[stats.replies,tr('Replies','Ответы','Javoblar')]])body.append(h('div',{class:'stat-line'},name,h('b',{},n)));
   }else if(key==='folder'){
    const field=h('input',{maxlength:24,placeholder:tr('Folder name','Название папки','Papka nomi')});field.value=pref(room).folder||'';body.append(field);
    line(tr('Leave empty to remove from folder','Очистите для удаления из папки','Papkadan chiqarish uchun bo‘sh qoldiring'));
    add(save,async()=>{await post(key,{room,value:field.value});box.close()});
   }else if(key==='sound'||key==='effect'){
    const list=select(key==='sound'?[['','—'],['soft','Soft'],['bell','Bell'],['spark','Spark'],['mute',tr('Mute','Без звука','Ovozsiz')]]:[['','—'],['glow','Glow'],['pulse','Pulse'],['wave','Wave']],key==='sound'?pref(room).sound:state.studio.me.effect);
    const demo=DC.avatar(state.me,false);
    if(key==='effect')body.append(demo);
    list.onchange=()=>{if(key==='sound')sound(list.value);else demo.dataset.effect=list.value};
    add(save,async()=>{await post(key,{room,value:list.value});if(key==='effect')location.reload();else box.close()});
   }else if(key==='birthday'){
    line(tr('Month-day · visible to DM contacts','Месяц-день · видно собеседникам','Oy-kun · shaxsiy chatdagi suhbatdoshlaringizga ko‘rinadi'));
    const field=h('input',{placeholder:'MM-DD',maxlength:5});field.value=state.studio.me.birthday||'';body.append(field);
    add(save,async()=>{state.studio=await post(key,{value:field.value});await view(key)});
    for(const p of state.studio.people.filter(x=>x.birthday))line((p.birthday===today()?'🎂 ':'')+p.display+' · '+p.birthday);
   }else if(key==='roles'){
    const r=await post(key,{room});
    line('Owner · '+(r.owner?'@'+r.owner:'—'));
    for(const p of r.staff)line(p.role+' · @'+p.username);
    if(['owner','admin'].includes(r.mine)){
     const name=h('input',{placeholder:'@username'});body.append(name);
     const role=select([['','Member'],['moderator','Moderator'],...(r.mine==='owner'?[['admin','Admin']]:[])],'');
     add(save,async()=>{await post(key,{room,name:name.value,value:role.value});await view(key,room)});
    }
   }else{
    if(state.locks.has(room)&&state.cur!==room)return line(tr('Unlock chat first','Сначала откройте чат','Avval chat qulfini oching'));
    line(tr('Chat text will be sent to Gemini.','Текст чата будет отправлен в Gemini.','Chat matni Gemini xizmatiga yuboriladi.'));
    if(key==='summary')add(tr('Summarize','Создать сводку','Xulosa olish'),async()=>{const result=await post(key,{room});line(result.text||tr('No unread text','Нет непрочитанных','O‘qilmagan matn yo‘q'))});
    else{
     line(tr('New incoming text · this tab only','Входящие · в этой вкладке','Yangi kiruvchi matn · faqat shu oynada'));
     add(auto.has(room)?tr('Disable','Выключить','O‘chirish'):tr('Enable','Включить','Yoqish'),async()=>{
      if(auto.has(room))auto.delete(room);
      else{if(!(await api('GET','/api/mykey')).connected)return toast(I18N.err('Connect Gemini first'));auto.set(room,state.rooms.get(room).lastId||0)}
      box.close();if(state.cur===room)DC.openRoom(room,true);
     });
    }
   }
  }
 }
 window.Studio={rows,voice,draft,sync,translate,ring:room=>!window.Ultra?.focused()&&sound(pref(room).sound),remind:()=>{for(const p of birthdays())toast('🎂 '+p.display)}};
})();
