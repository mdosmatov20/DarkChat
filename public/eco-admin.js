'use strict';
(()=>{
const start=document.createElement('button');start.className='btn';start.textContent='DarkChat · Boshqaruv';document.querySelector('#stats').before(start);
const post=async(op,b={})=>{const r=await fetch('/api/admin/eco',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({op,...b})}),x=await r.json();if(!r.ok)throw Error(x.error);return x};
start.onclick=async()=>{
 const d=document.createElement('dialog');d.className='eco-admin';document.body.append(d);d.onclose=()=>d.remove();d.showModal();
 const el=(tag,text='')=>{const n=document.createElement(tag);n.textContent=text;d.append(n);return n};
 const msg=el('output');
 const btn=(s,fn)=>{const n=el('button',s);n.onclick=async()=>{n.disabled=true;try{await fn()}catch(e){msg.textContent=e.message}finally{n.disabled=false}}};
 const field=(s,type='text')=>{const n=el('input');n.type=type;n.placeholder=s;n.setAttribute('aria-label',s);return n};
 const list=items=>{const s=el('select');for(const [v,n] of items)s.add(new Option(n,v));return s};
 const act=(s,op,fields)=>btn(s,async()=>{const args=await fields();if(!confirm(s+'?'))return;await post(op,args);msg.textContent='Saqlandi · '+s});
 btn('× Yopish',()=>d.close());
 try{
 const x=await post('monitor');
 el('h2','Server holati');el('p','Onlayn '+x.online+' · RAM '+x.ram+' MB · CPU '+x.cpu+' s · Bo‘sh joy '+x.disk+' MB · SQLite '+(x.db/1048576).toFixed(1)+' MB');
 el('p','Server xatolari (500) · '+x.errors.length+' '+x.errors.slice(0,4).map(t=>new Date(t).toLocaleString()).join(', '));
 el('p','Yuqori faollik · 15+ xabar/daq · '+(x.spam.map(u=>'@'+u.username+' ('+u.n+')').join(', ')||'yo‘q'));
 el('h3','Foydalanuvchi');const user=field('@login'),minutes=field('Daqiqa · 0 bekor qiladi','number');
 for(const op of ['mute','ban'])act(op,op,()=>({username:user.value,minutes:minutes.value===''?-1:+minutes.value}));
 if(x.owner){
 const role=list([[1,'Moderator ruxsatini berish'],[0,'Moderator ruxsatini olish']]);act('Admin ruxsati','moderator',()=>({username:user.value,on:role.value==='1'}));
 el('h3','Obunalar');const tier=list([[1,'Premium'],[2,'Ultra Premium']]),months=list([[1,'1 oy'],[2,'2 oy'],[12,'1 yil']]);const plan=()=>({tier:+tier.value,months:+months.value});
 act('Obuna sovg‘a qilish','grant',()=>({...plan(),username:user.value}));
 const price=field('Yangi narx · ball','number');act('Narxni yangilash','price',()=>({...plan(),price:+price.value}));
 const code=field('Promokod'),count=field('Foydalanish soni','number');act('Kod yaratish','promo',()=>({...plan(),code:code.value,count:+count.value}));
 el('h3','Hamjamiyat');const news=field('Matn');for(const [op,s] of [['news','E’lon yuborish'],['event','Tadbir'],['update','Yangilanish']])act(s,op,()=>({body:news.value}));
 el('h3','Brend');const name=field('Nomi'),color=field('Rang','color'),logo=field('Logo','file');logo.accept='image/png,image/jpeg,image/webp';
 act('Brendni saqlash','brand',async()=>({name:name.value,color:color.value,logo:logo.files[0]?await new Promise((y,n)=>{const r=new FileReader();r.onerror=n;r.onload=()=>y(r.result);r.readAsDataURL(logo.files[0])}):''}));
 el('h3','Modullar');for(const key of x.features){
  const c=el('label',key),v=document.createElement('input');v.type='checkbox';v.checked=!x.disabled.includes(key);c.append(v);
  v.onchange=async()=>{try{await post('toggle',{key,on:v.checked});msg.textContent=key+' ✓'}catch(e){v.checked=!v.checked;msg.textContent=e.message}}
 }
 }
 el('h3','Ball tarixi');for(const a of x.history)el('p',new Date(a.stamp).toLocaleString()+' · @'+a.username+' · '+a.delta)
 }catch(e){msg.textContent=e.message}
};
})();
