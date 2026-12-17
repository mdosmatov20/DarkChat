'use strict';
(()=>{
 const key='dc.look.v1',root=document.documentElement;
 const looks={ice:'Ice Glass',black:'AMOLED Black',nebula:'Nebula',sakura:'Sakura',ocean:'Ocean',crimson:'Crimson',snow:'Snow White',iris:'Iris',sage:'Sage',coral:'Coral',nova:'Nova',glass:'Liquid Glass',purple:'Midnight Purple',blue:'Telegram Style',ivory:'Apple Style'};
 function apply(id){
   root.dataset.look=Object.hasOwn(looks,id)?id:'iris';
   document.querySelectorAll('.look-select').forEach(n=>populate(n));
 }
 try{apply(localStorage.getItem(key))}catch{apply('purple')}
 window.addEventListener('storage',e=>{if(e.key===key)apply(e.newValue)});
 function populate(button){
   button.textContent=looks[root.dataset.look];
   button.title=I18N.pick('Appearance','Оформление','Dizayn')+' · '+button.textContent;
 }
 window.pickDesign=id=>{apply(id);try{localStorage.setItem(key,id)}catch{}};
 window.lookPicker=()=>{
   const btn=document.createElement('button');btn.type='button';btn.className='look-select';
   populate(btn);
   btn.onclick=()=>{
    const panel=document.createElement('dialog');panel.className='palette';
    const title=document.createElement('h2');title.textContent=I18N.pick('Choose a design','Выберите тему','Dizaynni tanlang');
    const close=document.createElement('button');close.textContent='×';close.onclick=()=>panel.close();
    close.setAttribute('aria-label',I18N.pick('Close','Закрыть','Yopish'));title.append(close);panel.append(title);
    for(const [label,ids] of [['DarkChat • 01',['iris','sage','coral','nova']],[I18N.pick('Effects','Эффекты','Effektlar'),['glass','purple']],[I18N.pick('Minimal','Минимализм','Sodda'),['blue','ivory']],['DarkChat • 02',['ice','black','nebula','sakura','ocean','crimson','snow']]]){
     const head=document.createElement('h3');head.textContent=label;panel.append(head);
     const grid=document.createElement('div');panel.append(grid);
     for(const id of ids){
       const tile=document.createElement('button');tile.dataset.look=id;tile.setAttribute('aria-pressed',id===root.dataset.look);
       tile.innerHTML='<i><b></b><b></b><b></b></i><span></span>';
       tile.lastChild.textContent=looks[id];grid.append(tile);
       tile.onclick=()=>{apply(id);try{localStorage.setItem(key,id)}catch{}panel.close()};
     }
    }
    panel.onclose=()=>panel.remove();document.body.append(panel);panel.showModal();
   };
   return btn;
 };
 document.querySelector('#auth .auth-top').prepend(lookPicker());
 I18N.onChange(()=>document.querySelectorAll('.look-select').forEach(populate));

 const pass=document.querySelector('#fPass');
 const eye=document.createElement('button');eye.type='button';eye.className='look-eye';
 eye.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3.5"/></svg>';
 const eyeLabel=()=>eye.setAttribute('aria-label',I18N.pick('Show password','Показать пароль','Parolni ko‘rsatish'));eyeLabel();I18N.onChange(eyeLabel);eye.setAttribute('aria-pressed','false');
 eye.onclick=()=>{pass.type=pass.type==='password'?'text':'password';eye.setAttribute('aria-pressed',pass.type==='text')};
 pass.after(eye);
 document.querySelector('#authForm').addEventListener('submit',()=>{pass.type='password';eye.setAttribute('aria-pressed','false')});
})();
{
 const choice=window.lookPicker();
 choice.id='chatLook';
 document.querySelector('#side .search').append(choice);
 const label=()=>choice.setAttribute('aria-label',I18N.lang==='ru'?'Оформление DarkChat':I18N.lang==='uz'?'DarkChat ko‘rinishi':'DarkChat appearance');
 label();I18N.onChange(label);
}
