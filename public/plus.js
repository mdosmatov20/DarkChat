'use strict';
(()=>{
 const {state,api,toast,roomTitle,openRoom,t}=window.DC;
 const tr=I18N.pick;
 const post=(op,data={})=>api('POST','/api/plus',{op,...data});
 const node=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
 const input=(type,placeholder='')=>Object.assign(node('input'),{type,placeholder,autocomplete:'off'});
 function pinField(label){
  const field=input('password',label);
  field.inputMode='numeric';field.maxLength=12;field.setAttribute('aria-label',label);
  return field;
 }
 window.checkRoomPin=room=>new Promise(resolve=>{
  const d=node('dialog'),form=node('form'),pin=pinField('PIN'),ok=node('button',tr('Unlock','Открыть','Ochish')),cancel=node('button',tr('Cancel','Отмена','Bekor qilish')),err=node('p');
  d.className='wallet premium';cancel.type='button';cancel.onclick=()=>d.close();
  form.append(node('h2','🔒 '+roomTitle(state.rooms.get(room))),pin,err,ok,cancel);d.append(form);
  let allowed=false;
  form.onsubmit=async e=>{
    e.preventDefault();ok.disabled=true;
    try{await post('unlock',{room,pin:pin.value});allowed=true;d.close()}
    catch(e){err.textContent=e.message;pin.select()}finally{ok.disabled=false}
  };
  d.onclose=()=>{d.remove();resolve(allowed)};
  document.body.append(d);d.showModal();pin.focus();
 });
 function ink(color){
  const [r,g,b]=color.slice(1).match(/../g).map(h=>{const c=parseInt(h,16)/255;return c<=0.04045?c/12.92:((c+0.055)/1.055)**2.4});
  return .2126*r+.7152*g+.0722*b>.179?'#000':'#fff';
 }
 const themeKey=()=> 'dc.colors.'+state.me?.id;
 window.applyCustomTheme=()=>{
  const app=document.querySelector('#app');
  let colors=[];
  try{colors=JSON.parse(localStorage.getItem(themeKey())||'[]')}catch{}
  for(const [i,key] of ['--personal','--other','--curve'].entries()){
   const v=colors?.[i];
   if(i<2?/^#[a-f0-9]{6}$/i.test(v):/^([4-9]|1\d|2[0-8])px$/.test(v))app.style.setProperty(key,v);
   else app.style.removeProperty(key);
  }
  for(const key of ['--personal','--other']){
   const color=app.style.getPropertyValue(key);
   if(color)app.style.setProperty(key+'Text',ink(color));
  }
  app.classList.toggle('custom-theme',!!app.style.getPropertyValue('--personal'));
 };
 window.plusRows=({group,row,w,box,home,action,el,closeButton})=>{
  const names={
   theme:tr('Theme builder','Редактор темы','Shaxsiy dizayn'),
   schedule:tr('Scheduled messages','По расписанию','Rejalashtirilgan xabarlar'),
   timer:tr('Auto-delete','Автоудаление','Avtomatik o‘chirish'),
   pin:tr('Chat lock','Блокировка чата','Chatni PIN bilan qulflash'),
   ghost:tr('Ghost mode','Невидимка','Ko‘rinmas rejim'),
   devices:tr('Devices','Устройства','Qurilmalar'),
   awards:tr('Achievements & streak','Награды и серия','Yutuqlar va kunlik kirish')
  };
  names.queue=tr('Outgoing queue','Очередь отправки','Yuborish navbati');
  const add=key=>row(names[key],()=>show(key),'›',key==='schedule'?1:0,key==='schedule'?'send':'');
  add('theme');
  group(tr('Messages','Сообщения','Xabarlar'));
  row(t('saved'),()=>{box.close();openRoom([...state.rooms.values()].find(r=>r.kind==='saved').id)});
  add('schedule');add('queue');add('timer');
  group(tr('Privacy','Приватность','Maxfiylik'));
  add('pin');add('ghost');add('devices');
  group(tr('Activity','Активность','Faollik'));add('awards');
  async function show(key,selected=state.cur){
   const data=await post('view');
   if(!box.open)return;
   const body=el('section','');body.className='plus-form';
   const line=s=>body.append(el('p',s));
   const button=(text,fn)=>body.append(action(text,fn));
   const save=tr('Save','Сохранить','Saqlash');
   const refresh=async(op,fields)=>{await post(op,fields);await show(key,selected);toast(tr('Done','Готово','Bajarildi'))};
   const fmt=stamp=>new Date(stamp).toLocaleString(I18N.lang,{dateStyle:'medium',timeStyle:'short'});
   box.replaceChildren(el('h2',names[key]),body,action('← '+tr('Settings','Настройки','Sozlamalar'),()=>home(w)),closeButton());box.scrollTop=0;
   if(['pin','schedule','timer'].includes(key)){
    const list=node('select');list.setAttribute('aria-label',tr('Chat','Чат','Chat'));
    for(const r of state.rooms.values())list.add(new Option(roomTitle(r),r.id,false,r.id===selected));
    list.onchange=()=>show(key,+list.value);body.append(list);
    selected=+list.value;
   }
   const room=selected;
   if(key==='pin'){
    const locked=data.locks.includes(room);
    line(tr('Screen lock when reopening a chat. This does not encrypt messages.','Блокировка экрана при входе в чат. Без шифрования.','Chatni qayta ochganda PIN so‘raladi. Xabarlar shifrlanmaydi.'));
    const pin=pinField('PIN'),next=pinField(tr('New PIN (4–12 digits)','Новый PIN (4–12 цифр)','Yangi PIN (4–12 raqam)'));
    if(locked)body.append(pin);
    body.append(next);
    button(save,async()=>{
     if(!/^[0-9]{4,12}$/.test(next.value))return next.focus();
     await post('pin',{room,pin:pin.value,next:next.value});location.reload();
    });
    if(locked)button(tr('Remove PIN','Убрать PIN','PIN ni olib tashlash'),()=>refresh('pin',{room,pin:pin.value,next:''}));
   }else if(key==='timer'){
    line(tr('Applies to your new messages for everyone in this chat.','Ваши новые сообщения удалятся у всех.','Bu chatda siz yuboradigan yangi xabarlar barcha uchun o‘chiriladi.'));
    const ttl=node('select');
    for(const [n,title] of [[0,tr('Off','Выкл','O‘chiq')],[60,'1 min'],[3600,tr('1 hour','1 час','1 soat')],[86400,tr('1 day','1 день','1 kun')],[604800,tr('7 days','7 дней','7 kun')]])ttl.add(new Option(title,n,false,data.timers.find(x=>x.room===room)?.ttl===n));
    body.append(ttl);button(save,()=>refresh('timer',{room,ttl:+ttl.value}));
   }else if(key==='schedule'||key==='queue'){
    if(key==='schedule'){
    const text=node('textarea'),date=input('datetime-local');text.placeholder=t('composer.ph');text.maxLength=4000;text.rows=3;
    line(tr('Local time','Местное время','Qurilma vaqti')+' · '+Intl.DateTimeFormat().resolvedOptions().timeZone);
    body.append(text,date);
    button(tr('Schedule','Запланировать','Rejalashtirish'),()=>refresh('schedule',{room,text:text.value,due:new Date(date.value).getTime()}));
    }else if(!data.jobs.length)line(tr('Queue is empty','Очередь пуста','Navbatda xabar yo‘q'));
    for(const job of data.jobs){
     line((state.rooms.has(job.room)?roomTitle(state.rooms.get(job.room)):'…')+' · '+fmt(job.due));
     button(tr('Cancel','Отменить','Bekor qilish'),()=>refresh('cancel',{id:job.id}));
    }
   }else if(key==='devices'){
    for(const dev of data.devices){
     const ua=dev.agent||'';
     const os=ua.match(/Android|iPhone|iPad|Windows|Macintosh|Linux/)?.[0]||'DarkChat';
     const browser=ua.match(/Edg|Firefox|Chrome|Safari/)?.[0]||'';
     line(os+' '+browser+(dev.current?' • '+tr('This device','Это устройство','Shu qurilma'):''));
     line(fmt(dev.created||dev.expires-2592000000));
     if(!dev.current)button(tr('Sign out','Завершить','Seansni tugatish'),()=>refresh('revoke',{id:dev.id}));
    }
   }else if(key==='ghost'){
    line(tr('Hide online and typing indicators. Read receipts remain visible.','Скрывает статус и набор текста. Прочтение видно.','Onlayn holat va yozayotganingiz yashiriladi. O‘qilganlik belgisi qoladi.'));
    button(data.habits.ghost?tr('Disable','Выключить','O‘chirish'):tr('Enable','Включить','Yoqish'),()=>refresh('ghost',{on:!data.habits.ghost}));
   }else if(key==='awards'){
    const {streak,best}=data.habits;
    line('🔥 '+streak+' '+tr('days','дн.','kun')+' · '+tr('Best','Рекорд','Rekord')+' '+best);
    line(tr('Daily +2 points, every 7th day +10 instead.','Ежедневно +2, каждый 7-й день +10.','Har kuni 2 ball, har 7-kuni 10 ball.')+' UTC+5');
    for(const [done,name] of [[w.total>0,tr('First message','Первое сообщение','Birinchi xabar')],[w.total>=25,tr('25 messages','25 сообщений','25 ta xabar')],[best>=7,tr('7 days · 🔥 profile badge','7 дней · 🔥 в профиле','7 kun · profilda 🔥 belgisi')],[best>=30,tr('30 days','30 дней','30 kun')]])line((done?'🏅 ':'○ ')+name);
   }else{
    const app=document.querySelector('#app'),a=input('color'),b=input('color'),radius=input('range'),preview=node('div',tr('Your message','Ваше сообщение','Sizning xabaringiz'));
    a.value=app.style.getPropertyValue('--personal')||'#2455ae';b.value=app.style.getPropertyValue('--other')||'#383d55';
    radius.min=4;radius.max=28;radius.value=parseInt(app.style.getPropertyValue('--curve'))||18;
    const paint=()=>{preview.style.background=a.value;preview.style.color=ink(a.value);preview.style.borderRadius=radius.value+'px';preview.style.border='5px solid '+b.value};
    preview.className='plus-sample';
    for(const [field,label] of [[a,tr('My bubbles','Мои сообщения','Mening xabarlarim')],[b,tr('Other bubbles','Входящие','Kiruvchi xabarlar')],[radius,tr('Corners','Скругление','Burchaklar')]]){
     const l=node('label',label);l.append(field);body.append(l);field.oninput=paint;
    }
    paint();body.append(preview);
    button(save,()=>{localStorage.setItem(themeKey(),JSON.stringify([a.value,b.value,radius.value+'px']));applyCustomTheme();box.close()});
    button(tr('Reset','Сброс','Asliga qaytarish'),()=>{localStorage.removeItem(themeKey());applyCustomTheme();box.close()});
   }
  }
 };
})();
