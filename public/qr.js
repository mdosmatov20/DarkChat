'use strict';
(()=>{
 const $=s=>document.querySelector(s), tr=I18N.pick;
 const el=(tag,text='')=>Object.assign(document.createElement(tag),{textContent:text});
 const button=(text,fn)=>Object.assign(el('button',text),{type:'button',onclick:fn});
 const dialog=el('dialog');dialog.id='pair';document.body.append(dialog);
 const close=()=>dialog.close();
 let cleanup=()=>{};
 dialog.addEventListener('close',()=>{if(dialog.open)return;cleanup();cleanup=()=>{};dialog.replaceChildren()});
 function show(title,...nodes){
  cleanup();cleanup=()=>{};
  dialog.replaceChildren(el('h2',title),...nodes,button(tr('Close','Закрыть','Yopish'),close));
  if(!dialog.open)dialog.showModal();
 }
 async function call(path,data){
  const res=await fetch('/api/qr/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  if(!res.ok)throw new Error(String(res.status));
  return res.json();
 }
 const expired=()=>show(tr('QR unavailable','QR недоступен','QR kod mavjud emas'),button(tr('New QR code','Новый QR-код','Yangi QR kod'),start));
 async function start(){
  const status=el('p','…');
  show(tr('QR sign-in','Вход по QR','QR orqali kirish'),status);
  try{
   const {id,key,pin,ttl}=await call('start',{});
   if(!status.isConnected||!dialog.open){call('cancel',{id,key}).catch(()=>{});return}
   const qr=qrcode(0,'M');qr.addData(location.origin+'/#pair='+id);qr.make();
   const canvas=el('canvas'),size=qr.getModuleCount(),ctx=canvas.getContext('2d');
   canvas.width=canvas.height=(size+8)*8;ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#09091a';
   for(let i=0;i<size;i++)for(let j=0;j<size;j++)if(qr.isDark(i,j))ctx.fillRect((j+4)*8,(i+4)*8,8,8);
   const desc=el('p',tr('On your signed-in device, open the chat list → QR. Scan this code and enter the number below.','На устройстве с активным входом откройте список чатов → QR. Отсканируйте код и введите число ниже.','Hisobingiz ochiq qurilmada chatlar ro‘yxati → QR tugmasini bosing. Kodni skanerlang va ekrandagi raqamni kiriting.'));
   show(tr('QR sign-in','Вход по QR','QR orqali kirish'),canvas,el('strong',pin),desc,status);
   const end=Date.now()+ttl*1000;let timer,active=true;
   cleanup=()=>{active=false;clearTimeout(timer);call('cancel',{id,key}).catch(()=>{})};
   async function poll(){
    if(!active)return;
    const left=Math.ceil((end-Date.now())/1000);
    if(left<=0)return expired();
    status.textContent=tr('Expires in ','Осталось ','Qolgan vaqt: ')+left+' s';
    try{
     const result=await call('poll',{id,key});
     if(!active)return;
     if(result.ok){active=false;location.replace('/');return}
    }catch(e){if(active&&e.message==='410')return expired()}
    if(active)timer=setTimeout(poll,1400);
   }
   poll();
  }catch{if(status.isConnected)expired()}
 }
 $('#qrStart').onclick=start;
 function translate(){$('#qrStart').textContent=tr('QR sign-in','Вход по QR','QR orqali kirish')}
 translate();I18N.onChange(translate);
 const valid=/^#pair=([\w-]{43})$/;
 async function approve(id){
  const me=DC.state.me;
  if(!me)return;
  const pin=el('input'),otp=el('input'),msg=el('p');
  for(const input of [pin,otp]){input.inputMode='numeric';input.maxLength=6;input.autocomplete='off'}
  pin.placeholder=tr('6-digit screen number','6 цифр с экрана','Ekrandagi 6 xonali raqam');
  otp.placeholder=tr('Authenticator code','Код аутентификатора','Ilovadagi tasdiqlash kodi');
  otp.hidden=true;
  const ok=button(tr('Approve sign-in','Разрешить вход','Kirishni tasdiqlash'),async()=>{
   ok.disabled=true;
   try{
    await call('approve',{id,pin:pin.value,otp:otp.value,uid:me.id});
    show(tr('Approved','Готово','Tasdiqlandi'),el('p',tr('Return to your other device.','Вернитесь на другое устройство.','Boshqa qurilmangizga qayting.')));
   }catch(e){
    msg.textContent=['400','401'].includes(e.message)?tr('Check the numbers and try again.','Проверьте введённые цифры.','Raqamlarni tekshirib, qayta urining.'):tr('Request expired or unavailable.','Запрос истёк или недоступен.','So‘rov muddati tugagan yoki mavjud emas.');
    ok.disabled=false;
   }
  });
  show('@'+me.username,el('p',tr('Sign in on another device? Only approve a screen in front of you. Never use a code sent by someone else.','Войти на другом устройстве? Подтвердите только свой экран. Не используйте присланный код.','Boshqa qurilmada kirilsinmi? Faqat o‘zingiz ko‘rib turgan ekranni tasdiqlang. Boshqalar yuborgan koddan foydalanmang.')),pin,otp,msg,ok);
  ok.disabled=true;
  try{const r=await fetch('/api/wallet');if(!r.ok)throw Error();otp.hidden=!(await r.json()).secure;ok.disabled=false}
  catch{msg.textContent=tr('Sign in again','Войдите снова','Qayta kiring')}
 }
 let decoder;
 async function scan(){
  const video=el('video'),status=el('p',tr('Point the camera at your other screen.','Наведите камеру на другой экран.','Kamerani ikkinchi qurilma ekraniga qarating.'));
  video.muted=true;video.playsInline=true;
  show(tr('Scan QR','Сканировать QR','QR kodni skanerlash'),video,status);
  let stream,timer,active=true;
  const stop=()=>{active=false;clearTimeout(timer);stream?.getTracks().forEach(t=>t.stop())};
  cleanup=stop;
  try{
   if(!window.jsQR)await (decoder??=new Promise((resolve,reject)=>{const s=el('script');s.src='/vendor/jsQR.js';s.onload=resolve;s.onerror=()=>{decoder=null;reject()};document.head.append(s)}));
   if(!active)return;
   stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}}});
   if(!active)return stop();
   video.srcObject=stream;await video.play();
   const canvas=el('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
   const tick=()=>{
    if(!active)return;
    if(!video.videoWidth||!video.videoHeight){timer=setTimeout(tick,250);return}
    const w=canvas.width=640,h=canvas.height=Math.round(w*video.videoHeight/video.videoWidth);
    ctx.drawImage(video,0,0,w,h);
    const found=jsQR(ctx.getImageData(0,0,w,h).data,w,h);
    if(found){
     try{
      const url=new URL(found.data),match=url.hash.match(valid);
      const contact=url.searchParams.get('contact');
      if(url.origin===location.origin&&contact&&/^\w{3,20}$/.test(contact)){stop();close();return window.Suite.contact(contact)}
      if(url.origin===location.origin&&match)return approve(match[1]);
     }catch{}
     status.textContent=tr('Use a DarkChat sign-in QR from this site.','Нужен QR входа с этого сайта.','Shu saytdagi DarkChat kirish QR kodidan foydalaning.');
    }
    timer=setTimeout(tick,200);
   };
   tick();
  }catch{stop();video.hidden=true;status.textContent=tr('Allow camera access over HTTPS, or scan with your phone camera and open the link in your signed-in browser.','Разрешите камеру через HTTPS или откройте QR камерой телефона в браузере с активным входом.','HTTPS orqali kameraga ruxsat bering yoki telefon kamerasi bilan skanerlab, havolani hisobingiz ochiq brauzerda oching.')}
 }
 const scanBtn=button('QR',scan);scanBtn.id='qrScan';const scanLabel=()=>scanBtn.title=tr('Scan QR','Сканировать QR','QR kodni skanerlash');scanLabel();I18N.onChange(scanLabel);
 $('.me-card').append(scanBtn);
 function link(){
  const match=location.hash.match(valid);if(!match)return;
  history.replaceState(null,'',location.pathname);
  const check=()=>{if(DC.state.me)approve(match[1]);else if(!$('#auth').hidden)show('DarkChat',el('p',tr('Sign in first, then scan again.','Войдите и повторите сканирование.','Avval hisobingizga kiring va qayta skanerlang.')));else setTimeout(check,150)};
  check();
 }
 link();window.addEventListener('hashchange',link);
})();
