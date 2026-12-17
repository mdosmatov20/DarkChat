'use strict';
(()=>{
 const tr=I18N.pick;
 const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
 const button=(text,fn)=>{const b=el('button',text);b.className='btn';b.onclick=async()=>{b.disabled=true;try{await fn()}catch(e){alert(e.message)}finally{b.disabled=false}};return b};
 const d=el('dialog');d.className='modal desk';document.body.append(d);
 async function load(data={}){
  const res=await fetch('/api/hub',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'admin',...data})});
  const r=await res.json();if(!res.ok)throw Error(r.error);
  const close=button('×',()=>d.close());
  const toggle=(key,value,name)=>button(name+' · '+(value?'ON':'OFF'),()=>{if(confirm(name+' → '+(value?'OFF':'ON')+'?'))return load({action:key,on:!value})});
  d.replaceChildren(close,el('h2',tr('Control center','Управление','Boshqaruv')),toggle('maintenance',r.maintenance,tr('Maintenance','Обслуживание','Texnik xizmat')),toggle('autobackup',r.automatic,tr('Daily backup','Резервная копия','Kunlik zaxira')),button(tr('Back up now','Создать копию','Hozir zaxiralash'),()=>load({action:'backup'})),el('p',r.error?'⚠ Backup error':r.busy?'…':r.backup?new Date(r.backup).toLocaleString():'—'),button('↻',()=>load()),el('h3',tr('Support & reports','Поддержка и жалобы','Yordam va shikoyatlar')));
  for(const item of r.items){
   const card=el('article');card.append(el('b','#'+item.id+' · @'+item.username+' · '+item.kind),el('p',item.body));
   if(item.reply)card.append(el('p','✓ '+item.reply));
   const reply=el('textarea');reply.maxLength=4000;card.append(reply,button(tr('Reply','Ответить','Javob berish'),()=>reply.value.trim()&&load({action:'reply',id:item.id,body:reply.value})));d.append(card);
  }
  if(!d.open)d.showModal();
 }
 document.querySelector('#stats').before(button(tr('Support & system','Поддержка и система','Yordam va tizim'),()=>load()));
})();
