'use strict';
(()=>{
 const {api,h,state,toast,roomTitle,openDialog,avatar}=DC,tr=I18N.pick;
 const post=(op,data={})=>api('POST',op==='assistant'&&data.kind==='pdf'?'/api/hub/pdf':'/api/hub',{op,...data});
 const $=s=>document.querySelector(s);
 const safe=fn=>async e=>{try{await fn(e)}catch(err){alert(err.message)}};
 const btn=(name,fn)=>h('button',{class:'hub-action',type:'button',onclick:safe(fn)},name);
 const date=t=>new Date(t).toLocaleString(I18N.lang);
 const field=(placeholder,type='text')=>h('input',{placeholder,type,'aria-label':placeholder,autocomplete:'off'});
 const area=label=>h('textarea',{rows:3,placeholder:label,maxlength:4000});
 const select=(items,value)=>{const s=h('select',{});for(const [key,text] of items)s.add(new Option(text,key,false,key===value));return s};
 const textLabel=()=>tr('Text','Текст','Matn');
 const send=()=>tr('Send','Отправить','Yuborish');
 const available=()=>[...state.rooms.values()].filter(r=>r.id===state.cur||!state.locks.has(r.id));
 const put=text=>{const i=$('#input');i.value=text.slice(0,4000);i.dispatchEvent(new Event('input'));i.focus()};
 function name(n,u){if(!n)return;const d=u.decoration||{};n.style.color=d.color||'';n.dataset.gradient=d.gradient||'';n.textContent=[u.display,u.premium?'★':'',d.status,d.title].filter(Boolean).join(' ')}
 function apply(style={}){
  for(const key of ['font','theme','bubble'])$('#app').setAttribute('data-personal-'+key,style[key]||'');
  setTimeout(()=>{if(state.me)name($('#meName'),{...state.me,display:state.me.display+(state.habits?.best>=7?' 🔥':'')})},0);
 }
 function listen(es){
  es.addEventListener('decoration',e=>{
   const {uid,style}=JSON.parse(e.data);
   if(uid===state.me?.id){state.me.decoration=style;apply(style);$('#meAvatarSlot').replaceChildren(avatar(state.me,true))}
   for(const r of state.rooms.values())if(r.other?.id===uid)r.other.decoration=style;
  });
  es.addEventListener('maintenance',e=>{if(!state.me?.is_admin&&JSON.parse(e.data).on)location.reload()});
  es.addEventListener('loginAlert',()=>toast('🔐 '+tr('New sign-in','Новый вход','Hisobingizga yangi kirish')+' · '+date(Date.now())));
  es.addEventListener('reminder',e=>{const n=JSON.parse(e.data);openDialog('⏰ '+date(n.due),h('p',{},n.body))});
  es.addEventListener('ticket',e=>toast(tr('Support replied','Ответ поддержки','Yordam xizmati javob berdi')+' #'+JSON.parse(e.data).id));
  es.addEventListener('todo',e=>document.dispatchEvent(new CustomEvent('todo',{detail:JSON.parse(e.data)})));
 }
 function more(m){
  const panel=h('section',{class:'hub-pane'}),d=openDialog('@'+m.user.username,panel);
  const mid=m.id,room=m.room;
  const thread=async(body='')=>{
   const rows=await post('thread',{room,mid,body});
   const text=area(textLabel());panel.replaceChildren(h('strong',{},m.body||'📎'));
   for(const x of rows)panel.append(h('p',{},h('b',{},x.user.display+' · '),x.body||x.assets?.[0]?.name||'📎'));
   panel.append(text,btn(send(),()=>text.value.trim()&&thread(text.value)));
  };
  panel.append(btn(tr('Thread','Обсуждение','Muhokama'),()=>thread()),btn(tr('Edit history','Правки','Tahrirlar tarixi'),async()=>{
   const rows=await post('history',{room,mid});panel.replaceChildren(h('strong',{},m.body));
   for(const x of rows)panel.append(h('p',{},date(x.stamp)+' · '+x.body));if(!rows.length)panel.append(' —');
  }),btn(tr('Profile card','Карточка','Profil kartasi'),()=>{panel.replaceChildren(card(m.user))}));
  if(m.user.id!==state.me.id){
   panel.append(btn(tr('Block DM','Заблокировать','Shaxsiy chatni bloklash'),async()=>{if(confirm('@'+m.user.username+'?')){await post('blocks',{username:m.user.username});d.close()}}),
    btn(tr('Report','Жалоба','Shikoyat'),()=>{const body=area(textLabel());panel.replaceChildren(body,btn(send(),async()=>{if(!body.value.trim())return;await post('report',{username:m.user.username,body:'#'+mid+' '+body.value});d.close();toast('✓')}))}));
  }
 }
 function card(user){
  const n=h('strong',{});name(n,user);
  const cardNode=h('article',{class:'public-card'},avatar(user),n,h('span',{},'@'+user.username),btn(tr('Copy username','Копировать','Loginni nusxalash'),async()=>{await navigator.clipboard.writeText('@'+user.username);toast('✓')}));cardNode.style.background=user.decoration?.background||'';return cardNode;
 }
 function rows({group,row,box,home,w,el,action,closeButton}){
  window.hubOpen=async(key,...args)=>{
   if(['assistant','broadcast'].includes(key)&&w.ultraUntil<=Date.now())return window.dcPlans(2);
   return view(key,...args);
  };const titles={
   search:tr('Advanced search · Calendar','Поиск · Календарь','Kengaytirilgan qidiruv · Kalendar'),
   media:tr('Shared media','Общие файлы','Umumiy media va fayllar'),
   broadcast:tr('Broadcast','Рассылка','Bir nechta chatga yuborish'),
   todo:tr('Shared checklists','Общие списки','Umumiy vazifalar ro‘yxati'),
   card:tr('Profile card','Карточка','Profil kartasi'),
   style:tr('Status and titles','Статус и звания','Emoji status va unvonlar'),
   store:tr('Theme store · Stickers · Titles','Магазин тем и стикеров','Dizayn do‘koni · Stikerlar · Unvonlar'),
   rewards:tr('Daily · Weekly · Seasonal · Badges','Задания · Сезоны · Награды','Kunlik · Haftalik · Mavsumiy topshiriqlar · Yutuqlar'),
   blocks:tr('Blocked users','Блокировки','Bloklanganlar'),report:tr('Report','Жалобы','Shikoyatlar'),support:tr('Support tickets','Поддержка','Yordam markazi'),logins:tr('Login alerts','Входы','Kirish ogohlantirishlari'),
   assistant:tr('Grammar · Replies · Tasks · PDF','Грамматика · Ответы · PDF','Grammatika · Javoblar · Vazifalar · PDF'),
   notes:tr('Reminders','Напоминания','Eslatmalar')
  };
  for(const [title,keys] of [[tr('Chat tools','Инструменты','Chat vositalari'),['search','media','broadcast','todo']],[tr('Profile and rewards','Профиль и награды','Profil va mukofotlar'),['card','style','store','rewards']],[tr('Safety and help','Помощь','Himoya va yordam'),['blocks','report','support','logins']],['DarkAI',['assistant','notes']]]){
   group(title);if(keys.includes('search'))row(tr('Message search','Поиск сообщений','Xabar qidirish'),()=>view('basic'));for(const key of keys)row(titles[key],()=>view(key), '›',({broadcast:2,assistant:2,search:1})[key]||0,({broadcast:'forward',assistant:'file',search:'search'})[key]);
  }

  titles.basic=tr('Message search','Поиск сообщений','Xabar qidirish');
  async function view(key,room=state.cur,section=0){
   if(key==='search'&&w.premiumUntil<=Date.now())key='basic';
   if(key==='style')titles.style=[tr('Status and titles','Статус и звания','Emoji status va unvonlar'),tr('Font and bubbles','Шрифт и форма','Shrift va xabar shakli'),tr('Gradient and avatar','Градиент и аватар','Rangli ism va avatar effekti')][section];
   const p=el('section','');p.className='plus-form hub-pane';
   const line=value=>p.append(el('p',value)),add=(label,fn)=>p.append(action(label,fn));
   const back=action('← '+tr('Settings','Настройки','Sozlamalar'),async()=>home(await api('GET','/api/wallet')));
   box.replaceChildren(el('h2',titles[key]),p,back,closeButton());box.scrollTop=0;
   const user=field('@username'),body=area(textLabel());
   const refresh=async(data)=>{await post(key,{room,...data});await view(key,room)};
   if(['basic','search','media','todo'].includes(key)){
    const rooms=select(available().map(r=>[r.id,roomTitle(r)]),room);room=+rooms.value;rooms.onchange=safe(()=>view(key,+rooms.value));p.append(rooms);
   }
   if(key==='card'){p.append(card(state.me));return}
   if(key==='search'||key==='media'||key==='basic'){
    const text=field(textLabel()),when=field(tr('Date','Дата','Sana'),'date');
    const type=select([['',tr('All','Все','Hammasi')],['file',tr('Attachments','Файлы','Fayllar')],['image',tr('Images','Фото','Rasmlar')],['video','Video'],['audio','Audio']],key==='media'?'file':'');
    const results=el('div','');
    async function search(before){
     if(!before)results.replaceChildren();
     const start=when.value?new Date(when.value+'T00:00:00'):null,end=start&&new Date(+start);if(end)end.setDate(end.getDate()+1);
     const list=await post('search',{room,before,body:text.value,username:user.value,type:type.value,start:start?.getTime(),end:end?.getTime()});
     if(!list.length)results.append(el('p',tr('No results','Нет результатов','Natija yo‘q')));
     for(const x of list){
      const result=el('article','');result.append(el('small',x.user.display+' · '+date(x.created)),el('p',x.body.slice(0,140)));
      if(x.assets?.length)result.append(ChatFeatures.filesView(x.assets));
      result.append(btn(tr('Open','Открыть','Ochish'),async()=>{box.close();await DC.openRoom(room);await DC.jumpTo(x.id)}));results.append(result);
     }
     if(list.length===30)results.append(btn('↓',e=>{e.currentTarget.remove();return search(list.at(-1).id)}));
    }
    if(key==='search')p.append(text,user,when);else if(key==='basic')p.append(text);
    p.append(type);add(tr('Find','Найти','Qidirish'),()=>search());p.append(results);if(key==='media')await search();
   }else if(key==='broadcast'){
    p.append(body);line(tr('Select up to 5 chats','До 5 чатов','5 tagacha chatni tanlang'));
    for(const r of available())p.append(h('label',{},roomTitle(r),h('input',{type:'checkbox',value:r.id})));
    add(send(),async()=>{
     const rooms=[...p.querySelectorAll(':checked')].map(e=>+e.value);
     if(!rooms.length||rooms.length>5||!body.value.trim())return;
     if(!confirm(send()+' · '+rooms.length+'?'))return;
     const r=await post(key,{rooms,body:body.value});alert('✓ '+r.sent.length+' / '+rooms.length);box.close();
    });
   }else if(key==='todo'){
    const list=el('div','');p.append(body);add('+',async()=>{if(!body.value.trim())return;await load({body:body.value});body.value=''});p.append(list);
    async function load(data={}){
     const items=await post('todo',{room,...data});list.replaceChildren();
     for(const x of items)list.append(h('article',{},btn((x.done?'☑ ':'☐ ')+x.body,()=>load({id:x.id})),x.uid===state.me.id?btn('×',()=>load({id:x.id,remove:true})):null));
    }
    const watch=e=>{if(!p.isConnected)document.removeEventListener('todo',watch);else if(e.detail.room===room)load().catch(()=>{})};document.addEventListener('todo',watch);await load();
   }else if(key==='blocks'){
    p.append(user);add(tr('Block','Заблокировать','Bloklash'),()=>user.value&&refresh({username:user.value}));
    for(const r of await post(key))add('@'+r.username+' · '+tr('Unblock','Разблокировать','Blokdan olish'),()=>refresh({username:r.username,remove:true}));
   }else if(key==='logins'){
    for(const x of await post(key))p.append(h('article',{},h('b',{},date(x.stamp)),h('p',{},x.agent)));
   }else if(key==='notes'){
    const due=field('Time','datetime-local');p.append(body,due);
    add('+',()=>body.value.trim()&&refresh({body:body.value,due:new Date(due.value).getTime()}));
    for(const n of await post(key))p.append(h('article',{},date(n.due),h('p',{},n.body),btn('×',()=>refresh({id:n.id}))));
   }else if(key==='support'||key==='report'){
    if(key==='report')p.append(user);p.append(body);
    add(send(),()=>body.value.trim()&&refresh({username:user.value,body:body.value}));
    for(const item of await post(key))p.append(h('article',{},'#'+item.id+' · '+date(item.stamp),h('p',{},item.body),h('strong',{},item.reply||'…')));
   }else if(key==='assistant'){
    const mode=select([['grammar',tr('Correct grammar','Исправить','Xatolarni tuzatish')],['reply',tr('Suggest replies','Ответы','Javob takliflari')],['tasks',tr('Create tasks','Задачи','Vazifalar tuzish')],['pdf','PDF · 4 MB']]);
    const file=h('input',{type:'file',accept:'application/pdf',hidden:true});mode.onchange=()=>file.hidden=mode.value!=='pdf';
    const result=el('article','');p.append(mode,body,file);line(tr('Uses your Gemini key','Нужен ключ Gemini','Shaxsiy Gemini kaliti kerak'));
    add('DarkAI → Gemini',async()=>{
     if(!confirm(tr('Send input to Gemini?','Отправить в Gemini?','Kiritilgan ma’lumot Gemini xizmatiga yuborilsinmi?')))return;
     let pdf;
     if(mode.value==='pdf'){
      const f=file.files[0];if(!f||f.size>4194304)throw Error('PDF · 4 MB');
      pdf=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result.split(',')[1]);r.onerror=reject;r.readAsDataURL(f)});
     }
     const {answer}=await post(key,{kind:mode.value,pdf,lang:I18N.lang,body:body.value});
     result.replaceChildren(el('p',answer),btn(tr('Copy','Копировать','Nusxalash'),()=>navigator.clipboard.writeText(answer)));
    });p.append(result);
   }else{
    const data=await post('shop');line(data.points+' '+tr('points','баллов','ball'));
    if(key==='style'){
     const fields={},labels={gradient:tr('Name','Имя','Ism'),status:'Emoji',font:tr('Font','Шрифт','Shrift'),bubble:tr('Bubble','Форма','Xabar shakli'),motion:'Avatar',theme:tr('Theme','Тема','Dizayn'),title:tr('Title','Звание','Unvon')};
     for(const [k,values] of Object.entries(data.options)){
      if((({font:1,bubble:1,gradient:2,motion:2})[k]||0)!==section)continue;
      const s=select(values.filter(v=>!data.prices[v]||data.owned.includes(v)).map(v=>[v,v||'—']),data.style[k]);fields[k]=s;p.append(h('label',{},labels[k],s));
     }
     add(DC.t('save'),async()=>{await post('shop',{style:{...data.style,...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,v.value]))}});location.reload()});
    }else if(key==='store'){
     line(tr('Activate purchases under Profile style','Настройте покупки в профиле','Xariddan keyin Emoji status va unvonlar bo‘limida yoqing'));
     for(const [k,price] of Object.entries(data.prices)){
      const owned=data.owned.includes(k);
      const b=action(k+' · '+(owned?'✓':price+' '+tr('points','баллов','ball')),async()=>{if(confirm(k+' −'+price+'?')){await post('shop',{buy:k});view(key)}});
      b.disabled=owned||data.points<price;b.dataset.product=k;p.append(b);
     }
     if(data.owned.includes('Stickers'))for(const sticker of ['(づ｡◕‿‿◕｡)づ 🌷','ʕ•ᴥ•ʔ ✨','( •̀ᴗ•́ )و ⚡','ᓚᘏᗢ 🐾'])add(sticker,()=>{box.close();put(sticker)});
    }else{
     line(tr('Messages · UTC+5 · season = 3 months','Сообщения · UTC+5 · сезон 3 месяца','Xabarlar · UTC+5 · mavsum 3 oy'));for(const x of data.tasks){
      const name={day:tr('Today','День','Bugun'),week:tr('Week','Неделя','Hafta'),season:tr('Season','Сезон','Mavsum')}[x.kind];
      line(name+' · '+x.count+'/'+x.target);p.append(h('progress',{max:x.target,value:Math.min(x.count,x.target)}));
      const b=action(x.claimed?'✓':'+'+x.points,async()=>{await post('shop',{claim:x.id});await view(key)});b.disabled=x.claimed||x.count<x.target;p.append(b);
     }
     line(tr('Collection','Коллекция','Yutuqlar kolleksiyasi'));
     for(const b of data.badges)line(({streak:'🔥',daily:'🌞',premium:'⭐',quest:'🏆',shop:'🛍️',gift:'🎁'})[b.kind]+' × '+b.n);
    }
   }
  }
 }
 window.Hub={rows,apply,listen,more,name,card};
})();
