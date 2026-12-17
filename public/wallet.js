'use strict';
(() => {
  const card = document.querySelector('.me-card');
  const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'wallet-btn', textContent: '★', title: 'Premium' });
  const box = Object.assign(document.createElement('dialog'), { className: 'wallet' });
  card.append(btn); document.body.append(box);
  const el = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
  const tr=I18N.pick;
  const failure=()=>tr('Reopen to check your balance.','Откройте снова для проверки баланса.','Balansni tekshirish uchun qayta oching.');
  const closeButton=()=>{
    const close=el('button',tr('Close','Закрыть','Yopish'));
    close.onclick=()=>box.close();
    return close;
  };
  const post=async(path,data)=>{
    const r=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const value=await r.json();
    if(!r.ok)throw Error((I18N.lang==='uz'&&({'Check password or code':'Parol yoki kodni tekshiring','Try later':'Keyinroq urining','Invalid recipient':'Qabul qiluvchini tekshiring','Task unavailable':'Vazifa mavjud emas','Not enough points':'Ball yetarli emas'})[value.error])||value.error||failure());
    return value;
  };
  function action(text,fn){
    const button=el('button',text);
    button.onclick=async()=>{
      button.disabled=true;
      try{await fn()}catch(e){alert(e.message||failure())}finally{button.disabled=false}
    };
    return button;
  }
  function settingsTitle(){return tr('Settings','Настройки','Sozlamalar')}
  function label(){
    btn.title=settingsTitle();
    btn.setAttribute('aria-label',btn.title);
    btn.textContent='⚙ '+btn.title;
  }
  label();I18N.onChange(label);
  function backButton(w){return action('← '+settingsTitle(),()=>home(w))}
  let section=0;
  function home(w){
    window.dcPlans=tier=>render(w,false,tier);
    const level=w.ultraUntil>Date.now()?2:w.premiumUntil>Date.now()?1:0;
    const names=[tr('Free','Бесплатно','Bepul'),'Premium','Ultra Premium'];
    const tabs=el('div','');tabs.className='dc-tabs';
    const panels=names.map(()=>el('div',''));
    const unit=tr('pts','балл.','ball');
    const balance=el('div','');balance.className='dc-balance';
    balance.append(el('b',level?names[level]:tr('Free','Бесплатно','Bepul')),el('span',w.points+' '+unit));
    names.forEach((name,i)=>{
      const tab=el('button',name);tab.type='button';
      tab.onclick=()=>{section=i;search.value='';filter();nav.scrollTop=0;box.scrollTop=0};
      tabs.append(tab);
    });
    for(const i of [1,2]){
      const hero=el('article','');hero.className='dc-plan tier'+i;
      const until=i===2?w.ultraUntil:w.premiumUntil;
      hero.prepend(DC.ico(i===1?'sparkles':'bolt'));hero.append(el('b',names[i]),el('small',level>=i?tr('Until ','До ','Amal qiladi · ')+new Date(until).toLocaleDateString(I18N.lang):tr('From ','От ','1 oy · ')+(i===2?w.ultraPlans:w.plans)[0].price+' '+unit));
      if(i===2)hero.append(el('small',tr('AI tools require a Gemini key','Для ИИ нужен ключ Gemini','AI vositalari uchun Gemini kaliti kerak')));hero.append(el('div',(i===2?tr('Includes Premium','Включает Premium','Premium ham kiradi')+' · ':'')+'DarkAI '+(i===2?48:24)+tr(' requests/min',' запросов/мин',' so‘rov/daq')));
      hero.append(action(tr('View plans','Тарифы','Tariflarni ko‘rish')+'  →',()=>render(w,false,i)));
      panels[i].append(hero,el('h3',names[i]));
    }
    const nav=el('div','');nav.className='settings-list';
    const group=(text,tier=0)=>(tier?panels[tier]:nav).append(el('h3',text));
    function row(name,fn,hint='›',tier=0,icon){
      const item=action(name,()=>{if(tier)section=tier;return tier>level?render(w,false,tier):fn()});
      if(tier||icon){
        item.classList.add('dc-option');
        item.prepend(DC.ico(icon||'sparkles'));
        if(tier>level)item.setAttribute('aria-label',name+' · '+names[tier]);
      }
      item.append(el('span',tier>level?tr('Unlock','Открыть','Ochish'):hint));(tier?panels[tier]:nav).append(item);
    }
    function link(name,key){row(name,()=>page(w,key,name))}
    group(tr('Account','Аккаунт','Hisob'));
    row(I18N.t('profile'),()=>{box.close();document.querySelector('#profileBtn').click()});
    const lang=el('select','');
    lang.setAttribute('aria-label',I18N.t('lang'));
    for(const l of I18N.LANGS)lang.add(new Option(l.label,l.code,false,l.code===I18N.lang));
    lang.onchange=()=>{I18N.set(lang.value);home(w)};
    const line=el('label',I18N.t('lang'));line.append(lang);nav.append(line);
    link(tr('Appearance','Оформление','Dizayn va avatar'),'style');
    window.plusRows({group,row,w,box,home,action,el,closeButton});
    window.Studio.rows({group,row,box,home,w,el,action,closeButton});
    window.Ultra.rows({group,row,box,home,w,el,action,closeButton});
    group(tr('Points & Premium','Баллы и Premium','Ballar va Premium'));
    row('Aurora · Sunset',()=>page(w,'skins','Premium'), '›',1,'wall');
    row('Premium Emoji',()=>{box.close();document.querySelector('#composerExtras .gems').click()},'›',1,'smile');
    row(tr('Font and bubbles','Шрифт и форма','Shrift va xabar shakli'),()=>window.hubOpen('style',undefined,1),'›',1,'text');
    row(tr('Gradient and avatar','Градиент и аватар','Rangli ism va avatar effekti'),()=>window.hubOpen('style',undefined,2),'›',2,'user');
    link(tr('Gift Premium','Подарить Premium','Premium sovg‘a qilish'),'gift');
    link(tr('Daily tasks','Задания дня','Kunlik vazifalar'),'daily');
    link(tr('Points history','История баллов','Ballar tarixi'),'history');
    group(tr('Security & connections','Безопасность и подключения','Xavfsizlik va ulanishlar'));
    link(tr('Two-factor authentication','Двухэтапная проверка','Ikki bosqichli himoya (2FA)'),'security');
    row(tr('Scan QR','Сканировать QR','QR kodni skanerlash'),()=>{box.close();document.querySelector('#qrScan').click()});
    row('DarkAI · Gemini',()=>keyDialog(w));
    window.Hub.rows({group,row,box,home,w,el,action,closeButton});
    const search=el('input','');search.type='search';search.placeholder=tr('Search settings','Поиск настроек','Sozlamalardan qidirish');search.className='hub-find';
    window.Suite?.rows({w,row,group,box,home,action,el,closeButton});window.Eco?.rows({w,row,group,box,home,action,el,closeButton});
    panels[0].append(...nav.children);
    for(const [i,panel] of panels.entries())panel.dataset.plan=i;
    tabs.setAttribute('role','group');tabs.setAttribute('aria-label',settingsTitle());
    search.setAttribute('aria-label',search.placeholder);
    for(const panel of panels)nav.append(panel);
    const empty=el('p',tr('Nothing found','Ничего не найдено','Hech narsa topilmadi'));
    function filter(){
      const term=search.value.trim().toLowerCase();let count=0;
      panels.forEach((panel,i)=>{
        tabs.children[i].setAttribute('aria-pressed',String(!term&&section===i));
        let title,hits=0;
        for(const child of panel.children){
          if(child.tagName==='H3'){title=child;child.hidden=true;continue}
          child.hidden=term?child.classList.contains("dc-plan")||![names[i],title?.textContent,child.textContent].join(' ').toLowerCase().includes(term):section!==i;
          if(!child.hidden){hits++;if(title)title.hidden=false}
        }
        panel.hidden=!hits;count+=hits;
      });
      empty.hidden=!!count;
    }
    search.oninput=()=>{filter();nav.scrollTop=0};filter();
    const heading=el('h2',settingsTitle());heading.className='settings-title';
    const close=closeButton();close.setAttribute('aria-label',close.textContent);close.textContent='×';
    const bar=el('div','');bar.className='dc-heading';bar.append(heading,balance,close);
    box.replaceChildren(bar,tabs,search,nav,empty);box.scrollTop=0;
    if(window.quickPage){const fn=window.quickPage;window.quickPage=null;fn()}
  }
  function page(w,key,name){
    const content=el('section','');
    const line=text=>content.append(el('p',text));
    const field=(label,type='text')=>{
      const input=el('input','');input.type=type;input.placeholder=label;input.autocomplete='off';input.setAttribute('aria-label',label);content.append(input);return input;
    };
    const back=backButton(w);
    box.replaceChildren(el('h2',name),el('strong',w.points+' '+tr('points','балл.','ball')),content,back,closeButton());
    box.scrollTop=0;
    const update=async data=>{
      const next=await post('rewards',data);
      window.dispatchEvent(new CustomEvent('perks',{detail:next}));
      if(content.isConnected)page(next,key,name);
    };
    if(key==='gift'){
      line(tr('Enter the recipient’s username. Gifts cannot be reversed.','Введите имя получателя. Подарки нельзя отменить.','Qabul qiluvchining loginini kiriting. Sovg‘ani qaytarib bo‘lmaydi.'));
      const to=field('@username');
      for(const plan of w.plans){
        const label=plan.months+tr(' mo · ',' мес. · ',' oy · ')+plan.price+tr(' pts',' балл.',' ball');
        const button=action(label,async()=>{
          const recipient=to.value.trim().replace(/^@/,'');
          if(!recipient)return to.focus();
          if(!confirm(tr('Send to @','Отправить @','Yuborish → @')+recipient+' · '+label+'?'))return;
          const next=await post('rewards',{...plan,action:'gift',to:recipient,balance:w.points,premiumUntil:w.premiumUntil});
          if(content.isConnected){home(next);box.prepend(el('p',tr('Gift sent to @','Подарок отправлен @','Sovg‘a yuborildi → @')+recipient))}
        });
        button.disabled=w.points<plan.price;content.append(button);
      }
    }else if(key==='daily'){
      line(tr('Level ','Уровень ','Daraja ')+w.level+' · '+w.total+tr(' messages',' сообщений',' ta xabar'));
      const meter=el('progress','');meter.max=25;meter.value=w.total%25;content.append(meter);
      line(tr('Send 3 messages today · UTC+5','Отправьте 3 сообщения сегодня · UTC+5','Bugun 3 ta xabar yuboring · UTC+5')+' · '+Math.min(w.today,3)+'/3');
      const claim=action(w.claimed?tr('Claimed','Получено','Olindi'):tr('Claim +5 points','Получить +5 баллов','5 ball olish'),()=>update({action:'daily'}));
      claim.disabled=w.claimed||w.today<3;content.append(claim);
      for(const [n,title] of [[1,tr('First message','Первое сообщение','Birinchi xabar')],[25,tr('Regular','Завсегдатай','Faol ishtirokchi')],[100,tr('Storyteller','Рассказчик','Hikoyachi')]])
        line((w.total>=n?'🏆 ':'○ ')+title+' · '+n);
    }else if(key==='style'){
      content.append(window.lookPicker());
      line(tr('Animated avatar frames with profile badges · permanent','Анимированные рамки со значками · навсегда','Profil belgisi bilan doimiy animatsiyali avatar ramkalari'));
      for(const [item,label] of [['',tr('No frame','Без рамки','Ramkasiz')],['orbit','☄ Orbit'],['prism','◆ Prism'],['crown','♛ Crown']]){
        const price=item&&!w.owned.includes(item)?w.price[item]:0;
        const text=label+(price?' · '+price+tr(' pts',' балл.',' ball'):'');
        const button=action((w.frame===item?'✓ ':'')+text,()=>{if(!price||confirm(text+'?'))return update({action:'frame',item,price})});
        button.disabled=price>w.points;content.append(button);
      }
    }else if(key==='skins'){
      for(const [item,label] of [['',tr('Default','Обычная','Standart')],['aurora','Aurora'],['sunset','Sunset']]){
        const select=action((w.skin===item?'✓ ':'')+label,()=>update({action:'skin',item}));
        select.disabled=!!item&&w.premiumUntil<=Date.now();content.append(select);
      }
    }else if(key==='history'){
      if(!w.history.length)line(tr('No transactions yet','Пока нет операций','Hozircha amallar yo‘q'));
      const names={shop:tr('Shop','Магазин','Do‘kon'),quest:tr('Challenge','Задание','Topshiriq'),streak:tr('Daily streak','Серия входов','Kunlik kirish'),admin:tr('Admin','Админ','Admin'),frame:tr('Frame','Рамка','Ramka'),daily:tr('Daily task','Задание','Kunlik vazifa'),premium:'Premium',gift:tr('Gift sent','Отправлено','Sovg‘a yuborildi'),received:tr('Gift received','Получено','Sovg‘a olindi')};
      for(const row of w.history)line(new Date(row.stamp).toLocaleString(I18N.lang)+' · '+names[row.kind]+' '+String(row.detail||'').replace(/^(\d+) mo\b/,tr('$1 mo','$1 мес.','$1 oy'))+' · '+(row.delta>0?'+':'')+row.delta);
    }else{
      line(w.secure?tr('2FA enabled','2FA включена','2FA yoqilgan'):tr('Use an authenticator app (TOTP).','Используйте приложение-аутентификатор (TOTP).','Tasdiqlash ilovasidan (TOTP) foydalaning.'));
      const password=field(tr('Current password','Текущий пароль','Joriy parol'),'password');
      const code=field(tr('2FA or recovery code','Код 2FA или восстановления','2FA yoki tiklash kodi'));
      code.hidden=!w.secure;
      let setup=false;
      const submit=action(w.secure?tr('Disable 2FA','Отключить 2FA','2FA ni o‘chirish'):tr('Set up 2FA','Настроить 2FA','2FA ni sozlash'),async()=>{
        const res=await post('factor',{action:w.secure?'disable':setup?'enable':'begin',password:password.value,code:code.value.trim()});
        if(res.secret){
          setup=true;code.hidden=false;
          line(tr('Add this private setup key, then enter the 6-digit code.','Добавьте секретный ключ и введите 6 цифр.','Maxfiy kalitni ilovaga qo‘shing va 6 xonali kodni kiriting.'));
          content.append(el('code',res.secret));submit.textContent=tr('Verify and enable','Подтвердить','Tasdiqlash va yoqish');return;
        }
        w.secure=!w.secure;content.replaceChildren();
        if(res.recovery){line(tr('2FA enabled. Save this single-use recovery code privately. Using it resets 2FA.','2FA включена. Сохраните одноразовый код восстановления. Он сбрасывает 2FA.','2FA yoqildi. Bir martalik tiklash kodini xavfsiz joyda saqlang. Undan foydalansangiz, 2FA o‘chadi.'));content.append(el('code',res.recovery))}
        else line(tr('2FA disabled','2FA отключена','2FA o‘chirildi'));
      });
      content.append(submit);
    }
  }
  function render(w,success=false,tier=1){
    section=tier;
    const ultra=tier===2;
    const until=ultra?w.ultraUntil:w.premiumUntil;
    const active=until>Date.now();
    const heading=el('h2',ultra?'Ultra Premium':'Premium');heading.className='dc-checkout tier'+tier;heading.prepend(DC.ico(ultra?'bolt':'sparkles'));
    const balance=el('strong',tr('Balance: ','Баланс: ','Balans: ')+w.points+' '+tr('pts','балл.','ball'));
    const info=el('p',active?tr('Active until ','До ','Obuna tugash vaqti: ')+new Date(until).toLocaleDateString(I18N.lang):(ultra?tr('Includes Premium, automatic translation and AI summaries.','Premium, автоперевод и сводки ИИ.','Premium, avtomatik tarjima va AI xulosalari.'):tr('Scheduled messages, advanced search and statistics.','Отложенные сообщения, поиск и статистика.','Rejalashtirish, kengaytirilgan qidiruv va statistika.')));
    const status=el('p',success&&ultra?tr('Ultra Premium updated.','Ultra Premium обновлён.','Ultra Premium yangilandi.'):success?tr('Premium updated.','Premium обновлён.','Premium yangilandi.'):tr('Choose a plan. No automatic renewal.','Выберите срок. Без автопродления.','Muddatni tanlang. Obuna avtomatik uzaytirilmaydi.'));
    if(ultra&&w.premiumUntil>Math.max(Date.now(),w.ultraUntil))info.append(el('small',tr(' · Remaining Premium time is saved.',' · Остаток Premium сохраняется.',' · Qolgan Premium muddati saqlanadi.')));
    if(!ultra&&w.ultraUntil>Date.now())info.append(el('small',tr(' · Premium starts after Ultra.',' · Premium после Ultra.',' · Premium muddati Ultra tugagach boshlanadi.')));
    status.setAttribute('role','status');
    const list=el('div','');list.className='dc-prices';
    const pay=el('button',tr('Select a plan','Выберите срок','Muddatni tanlang'));
    pay.disabled=true;
    let selected;
    for(const plan of (ultra?w.ultraPlans:w.plans)){
      const label=({1:tr('1 month','1 месяц','1 oy'),2:tr('2 months','2 месяца','2 oy'),12:tr('1 year','1 год','1 yil')})[plan.months];
      const choice=el('button',label);
      choice.className='term';
      choice.setAttribute('aria-pressed','false');
      choice.append(el('b',plan.price+' '+tr('pts','балл.','ball')));
      choice.onclick=()=>{
        for(const item of list.children)item.setAttribute('aria-pressed',String(item===choice));
        selected=plan;
        pay.disabled=w.points<plan.price;
        pay.textContent=tr('Confirm · ','Подтвердить · ','Tasdiqlash · ')+plan.price+' '+tr('pts','балл.','ball');
        status.textContent=pay.disabled?tr('More points needed: ','Не хватает баллов: ','Yetishmayotgan ball: ')+(plan.price-w.points):tr('Balance after: ','Остаток: ','Qoladigan ball: ')+(w.points-plan.price);
      };
      list.append(choice);
    }
    pay.className='redeem';
    pay.onclick=async()=>{
      pay.disabled=true;
      for(const item of list.children)item.disabled=true;
      try{
        const res=await fetch('/api/premium',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...selected,premiumUntil:w.premiumUntil})});
        if(!res.ok)throw Error();
        const next=await res.json();
        if(status.isConnected){window.dispatchEvent(new CustomEvent('perks',{detail:next}));render(next,true,tier)}
      }catch{status.textContent=failure();for(const item of list.children)item.disabled=false}
    };
    box.replaceChildren(heading,balance,info,list,status,pay,backButton(w),closeButton());box.scrollTop=0;
  }
  btn.onclick=async()=>{
    box.classList.add('premium');
    const loading=el('p','…');
    box.replaceChildren(loading,closeButton());
    if(!box.open)box.showModal();
    try{
      const res=await fetch('/api/wallet',{cache:'no-store'});
      if(!res.ok)throw Error();
      const wallet=await res.json();await window.Suite?.init();
      if(loading.isConnected && box.open)home(wallet);
    }catch{loading.textContent=failure()}
  };
  box.addEventListener('close',()=>{section=0;box.classList.remove('premium');window.dcPlans=null});

  async function keyDialog(w) {
    const res = await fetch('/api/mykey');
    if (!res.ok) return;
    const info = await res.json();
    const key = Object.assign(el('input', ''), { type: 'password', placeholder: tr('Gemini API key','Ключ Gemini API','Gemini API kaliti'), autocomplete: 'off' });
    const model = Object.assign(el('input', ''), { value: info.model });
    const status = el('p', info.connected ? tr('Key connected.','Ключ подключён.','Kalit ulangan.') : tr('Enter your Gemini API key and model.','Введите ключ и модель.','Gemini API kaliti va modelini kiriting.'));
    const send = async (value) => {
      if(save.disabled)return;
      save.disabled=drop.disabled=true;model.disabled=key.disabled=true;
      const start=performance.now(),elapsed=()=> ' · '+((performance.now()-start)/1000).toFixed(1)+' s';
      const tick=()=>{status.textContent=tr('Checking…','Проверка…','Tekshirilmoqda…')+elapsed()};
      tick();const timer=setInterval(tick,200);
      try{
        const r=await fetch('/api/mykey',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({key:value,model:model.value.trim()}),signal:AbortSignal.timeout(19000)});
        const data=await r.json();
        status.textContent=r.ok?(value?tr('Key saved','Ключ сохранён','Kalit saqlandi'):tr('Key removed','Ключ удалён','Kalit o‘chirildi')):r.status===429?tr('Limit reached. Try later','Лимит. Повторите позже','Limit tugadi. Biroz kuting'):r.status>=500?tr('Gemini unavailable','Gemini недоступен','Gemini bilan aloqa yo‘q'):tr('Check key and model','Проверьте ключ и модель','Kalit va modelni tekshiring');
        if(r.ok){key.value='';model.value=data.model;window.dispatchEvent(new Event('gemini-change'))}
      }catch{status.textContent=tr('Check the connection','Проверьте сеть','Internet aloqasini tekshiring')}
      finally{clearInterval(timer);status.textContent+=elapsed();save.disabled=drop.disabled=model.disabled=key.disabled=false}
    };
    const save = el('button', tr('Save','Сохранить','Saqlash')), drop = el('button', tr('Remove key','Удалить ключ','Kalitni o‘chirish')), close = closeButton();
    save.onclick = () => key.value.trim() && send(key.value.trim());
    drop.onclick = () => send('');
    close.onclick = () => box.close();
    box.replaceChildren(el('h3', 'DarkAI: Gemini'), status, key, model, save, drop, w?backButton(w):close);
    if(!box.open)box.showModal();
  }


  // DarkAI oynasi ochilganda uning tepasiga ham kalit tugmasini qo'shamiz
  new MutationObserver((_, watcher) => {
    const head = document.querySelector('.ai-head');
    if (!head) return;
    watcher.disconnect();
    const b = Object.assign(el('button', tr('Connect Gemini','Подключить Gemini','Gemini ulash')), { type: 'button', className: 'ai-key' });
    b.onclick = ()=>keyDialog();
    head.querySelector('.ai-titles').after(b);
  }).observe(document.body, { childList: true });
})();
