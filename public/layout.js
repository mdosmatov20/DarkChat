'use strict';
(()=>{
 const {h,ico,avatar,state,openRoom,roomTitle}=DC,tr=I18N.pick;
 const $=s=>document.querySelector(s);
 const round=h('div',{class:'contacts'}),info=h('aside',{class:'room-detail'});
 $('#side .side-top').after(round);$('#app').append(info);
 function quick(key){
  window.quickPage=()=> (key==='stories'?window.studioOpen:window.hubOpen)(key).catch(e=>alert(e.message));
  $('.wallet-btn').click();
 }
 const shortcut=(label,icon,fn)=>h('button',{type:'button',title:label,onclick:fn},icon,h('span',{},label));
 function contacts(dms,newDm){
  const left=round.scrollLeft;
  const items=[shortcut(tr('Stories','Истории','Hikoyalar'),h('i',{},ico('sparkles')),()=>quick('stories')),shortcut(tr('New','Новый','Yangi'),h('i',{},ico('plus')),newDm)];
  for(const r of dms.filter(r=>r.other).slice(0,12))items.push(shortcut(r.other.display,avatar(r.other,true),()=>openRoom(r.id)));
  if(!dms.length)items.push(shortcut('DarkAI',h('i',{},ico('bot')),()=>DC.openAI()),shortcut(DC.t('profile'),avatar(state.me,true),()=>$('#profileBtn').click()));
  round.replaceChildren(...items);round.scrollLeft=left;
 }
 const designs={iris:'Iris',sage:'Sage',coral:'Coral',nova:'Nova',glass:'Liquid Glass',purple:'Midnight Purple',blue:'Telegram Style',ivory:'Apple Style'};
 function details(r){
  const person=r.other;
  const name=h('strong',{},roomTitle(r));if(person)Hub.name(name,person);
  const profile=h('div',{class:'detail-id'},person?avatar(person):h('i',{},ico(r.kind==='saved'?'bookmark':'hash')),name,h('small',{},person?'@'+person.username:r.topic||DC.t(r.kind==='saved'?'saved.sub':'chan.sub')));
  const heading=text=>h('h4',{},text);
  const actions=h('div',{class:'detail-actions'},
    shortcut(tr('Find','Поиск','Qidirish'),ico('search'),()=>quick('search')),
    shortcut(tr('Files','Файлы','Fayllar'),ico('attach'),()=>quick('media')),
    shortcut(tr('Tasks','Список','Vazifalar'),ico('check'),()=>quick('todo')));
  const dots=h('div',{class:'design-dots'},Object.entries(designs).map(([key,label])=>h('button',{title:label,'aria-label':label,'data-color':key,'aria-pressed':document.documentElement.dataset.look===key,onclick:()=>{pickDesign(key);details(r)}})));
  const more=h('div',{class:'room-links'},
   shortcut(DC.t('wall'),ico('wall'),()=>$('#wallBtn').click()),
   shortcut(tr('Send to chats','Рассылка','Chatlarga yuborish'),ico('send'),()=>quick('broadcast')),
   shortcut(tr('Reminders','Напоминания','Eslatmalar'),ico('bell'),()=>quick('notes')),
   shortcut(tr('Help','Помощь','Yordam markazi'),ico('chat'),()=>quick('support')));
  info.replaceChildren(heading(tr('Details','Детали','Chat haqida')),profile,actions,heading(tr('Design','Оформление','Dizayn')),dots,heading(tr('Tools','Инструменты','Vositalar')),more);
 }
 new MutationObserver(()=>{if(state.me&&DC.cur())details(DC.cur())}).observe(document.documentElement,{attributes:true,attributeFilter:['data-look']});
 document.addEventListener('dc:signout',()=>{round.replaceChildren();info.replaceChildren()});
 const toggle=h('button',{type:'button',class:'icon extra-toggle',onclick:()=>{$('#composerExtras').classList.toggle('expanded');toggle.setAttribute('aria-expanded',$('#composerExtras').classList.contains('expanded'))}},ico('plus'));
 toggle.title=DC.t('attach');$('#composerExtras').prepend(toggle);
 window.Layout={contacts,details};
})();
