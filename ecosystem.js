'use strict';
const {db,q,extras,DB_FILE}=require('./db'),{extend}=require('./premium'),fs=require('node:fs');
const get=(s,...a)=>db.prepare(s).get(...a),all=(s,...a)=>db.prepare(s).all(...a),run=(s,...a)=>db.prepare(s).run(...a);
db.exec(`
CREATE TABLE IF NOT EXISTS dc_store(k TEXT PRIMARY KEY,v TEXT);
CREATE TABLE IF NOT EXISTS dc_posts(id INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER REFERENCES users ON DELETE CASCADE,body TEXT,stamp INTEGER);
CREATE TABLE IF NOT EXISTS dc_links(uid INTEGER REFERENCES users ON DELETE CASCADE,peer INTEGER REFERENCES users ON DELETE CASCADE,PRIMARY KEY(uid,peer));
CREATE TABLE IF NOT EXISTS dc_likes(uid INTEGER REFERENCES users ON DELETE CASCADE,pid INTEGER REFERENCES dc_posts ON DELETE CASCADE,PRIMARY KEY(uid,pid));
CREATE TABLE IF NOT EXISTS dc_replies(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users ON DELETE CASCADE,pid INTEGER REFERENCES dc_posts ON DELETE CASCADE,body TEXT);
CREATE TABLE IF NOT EXISTS dc_once(id INTEGER PRIMARY KEY AUTOINCREMENT,room INTEGER REFERENCES rooms ON DELETE CASCADE,uid INTEGER REFERENCES users ON DELETE CASCADE,kind TEXT,body TEXT,due INTEGER);
CREATE TABLE IF NOT EXISTS dc_read(room INTEGER,uid INTEGER REFERENCES users ON DELETE CASCADE,mid INTEGER,stamp INTEGER,PRIMARY KEY(room,uid));
CREATE TABLE IF NOT EXISTS dc_files(id INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER REFERENCES users ON DELETE CASCADE,name TEXT,body TEXT);
CREATE TABLE IF NOT EXISTS dc_promos(code TEXT PRIMARY KEY,tier INTEGER,months INTEGER,remaining INTEGER);
CREATE TABLE IF NOT EXISTS dc_claims(code TEXT,uid INTEGER REFERENCES users ON DELETE CASCADE,PRIMARY KEY(code,uid));
CREATE TABLE IF NOT EXISTS dc_stories(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users ON DELETE CASCADE,body TEXT,due INTEGER);
`);
const val=(k,d=null)=>JSON.parse(get('SELECT v FROM dc_store WHERE k=?',k)?.v||'null')??d;
const put=(k,v)=>run('INSERT OR REPLACE INTO dc_store VALUES(?,?)',k,JSON.stringify(v));
const features=['chess','checkers','voice','space','once','capsule','note','game','watch','location','files','ai','scheduleStory'];
function publish(){const t=Date.now();extras.transaction(()=>{
 run('INSERT INTO stories(uid,body,created) SELECT s.uid,s.body,s.due FROM dc_stories s JOIN users u ON s.uid=u.id WHERE due<=? AND due>? AND u.banned=0',t,t-86400000);
 run('DELETE FROM dc_stories WHERE due<=?',t);
 run("DELETE FROM dc_once WHERE due<?",t-86400000);
 run("DELETE FROM dc_store WHERE k LIKE 'location:%' AND json_extract(v,'$.end')<=?",t);
})}
setInterval(()=>{try{publish()}catch{console.error('Scheduled stories failed')}},15000).unref();
function record(room,uid,mid){run('INSERT INTO dc_read VALUES(?,?,?,?) ON CONFLICT(room,uid) DO UPDATE SET mid=excluded.mid,stamp=excluded.stamp WHERE mid<excluded.mid',room,uid,mid,Date.now())}
function grant(uid,tier,months){
 const u=get('SELECT premium_until p,ultra_until a FROM users WHERE id=?',uid),t=Date.now(),start=Math.max(t,u.a);
 const a=tier===2?extend(start,months):u.a;
 run('UPDATE users SET premium_until=?,ultra_until=? WHERE id=?',tier===2?a+Math.max(0,u.p-start):extend(Math.max(t,u.p),months),a,uid);
}
const banned=id=>val('ban:'+id,0)>Date.now(),muted=id=>val('mute:'+id,0)>Date.now();
const prices=plans=>plans.map(p=>({...p,price:val('price:'+(p.tier||'premium')+p.months,p.price)}));
async function route(core,req,res,user,admin=false,owner=false){
 const {HttpError,json,readJson,limited}=core,uid=user.id,t=Date.now();
 const fail=(m='Ma’lumot noto‘g‘ri',n=400)=>{throw new HttpError(n,m)};
 if(limited('eco'+uid,130,60000))fail('Biroz kuting',429);
 const b=await readJson(req,3200000);if(!b||typeof b.op!=='string')fail();
 if(core.need(req).id!==uid)fail('Kirish kerak',403);
 const op=b.op,id=Number(b.id),r=Number(b.room),ok=(v={ok:true})=>json(res,200,v);
 const clean=(s,n=2000)=>{if(typeof s!=='string'||!s.trim()||s.length>n)fail();return s.trim()};
 const body=()=>clean(b.body),room=()=>{if(!Number.isSafeInteger(r)||!q.member.get(r,uid)||require('./hub').locked(q.room.get(r),uid))fail('Chatga ruxsat yo‘q',403)};
 const peer=()=>{const u=q.userByName.get(clean(b.username,21).replace(/^@/,'').toLowerCase());if(!u||u.banned||require('./hub').blocked(uid,u.id))fail('Foydalanuvchi topilmadi');return u};
 const disabled=val('disabled',[]);
 if(admin){
  if(core.needAdmin(req).id!==uid)fail();
  if(op==='monitor'){
   const disk=fs.statfsSync(DB_FILE);
   return ok({owner,features,disabled,online:core.onlineIds().length,ram:Math.round(process.memoryUsage().rss/1048576),cpu:Math.round(process.cpuUsage().user/1e6),disk:Math.round(disk.bavail*disk.bsize/1048576),db:fs.statSync(DB_FILE).size,history:all("SELECT username,delta,stamp FROM ledger JOIN users ON uid=users.id WHERE kind='admin' ORDER BY ledger.id DESC LIMIT 30"),spam:all('SELECT u.username,count(*) n FROM messages m JOIN users u ON u.id=m.user_id WHERE m.created>? GROUP BY m.user_id HAVING count(*)>=15 ORDER BY n DESC LIMIT 20',t-60000),errors:val('errors',[])})
  }
  if(!owner&&!val('moderator:'+uid,false)||!owner&&!['mute','ban'].includes(op))fail('Faqat egasi',403);
  const m=Number(b.months),tier=Number(b.tier);
  if(['promo','grant','price'].includes(op)&&(![1,2,12].includes(m)||![1,2].includes(tier)))fail();
  let target='';
  if(op==='promo'){
   const code=clean(b.code,32).toUpperCase();if(!/^[A-Z0-9_-]{4,32}$/.test(code)||!Number.isInteger(b.count)||b.count<1||b.count>1000||get('SELECT 1 FROM dc_promos WHERE code=?',code))fail();
   run('INSERT INTO dc_promos VALUES(?,?,?,?)',code,tier,m,b.count);
  }else if(op==='price'){
   if(!Number.isInteger(b.price)||b.price<1||b.price>1000000)fail();
   put('price:'+(tier===2?'ultra':'premium')+m,b.price);
  }else if(['mute','ban','grant','moderator'].includes(op)){
   const u=peer();target=u.username;
   if(op==='grant')grant(u.id,tier,m);
   else if(op==='moderator'){if(!u.is_admin)fail();put('moderator:'+u.id,!!b.on)}
   else{if(u.is_admin||!Number.isInteger(b.minutes)||b.minutes<0||b.minutes>43200)fail();put(op+':'+u.id,b.minutes?t+b.minutes*60000:0);if(op==='ban'&&b.minutes)core.kick(u.id)}
  }else if(op==='toggle'){
   if(!features.includes(b.key))fail();put('disabled',b.on?disabled.filter(k=>k!==b.key):[...new Set([...disabled,b.key])]);target=b.key;
  }else if(['news','event','update'].includes(op)){if(op==='update')put('versions',[{t,body:body()},...val('versions',[])].slice(0,20));put(op,body());core.toAll('dc-news',{text:body()})}
  else if(op==='brand'){if(!/^#[a-f0-9]{6}$/i.test(b.color))fail();put('brand',{name:clean(b.name,24),color:b.color,logo:b.logo?image(b.logo,180000):''})}
  else fail();
  run('INSERT INTO admin_log(admin_id,admin,action,target,created) VALUES(?,?,?,?,?)',uid,user.username,op,target,t);
  return ok();
 }
 function image(data,n=2900000){if(typeof data!=='string'||data.length>n||!/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(data))fail();return data}
 const level=require('./hub').level(uid);
 const key=op.split('.')[0];
 if(disabled.includes(key)&&!['location.stop','files.delete','files.get','space.delete','scheduleStory.delete'].includes(op))fail('Vaqtincha o‘chirilgan',403);
 if((key==='scheduleStory'&&level<1&&op!=='scheduleStory.delete')||((key==='ai'||op==='files.add')&&level<2))fail('Obuna kerak',403);
 if(muted(uid)&&!['home','reads','location.stop','files.get','files.delete','space.delete','scheduleStory.delete'].includes(op))fail('Vaqtincha cheklangan',403);
 if(op==='home')return ok({brand:val('brand'),news:val('news'),event:val('event'),history:val('versions',[]),disabled,level,points:get('SELECT points FROM users WHERE id=?',uid).points});
 if(op==='code'){
  const code=clean(b.code,32).toUpperCase();
  extras.transaction(()=>{const p=get('SELECT * FROM dc_promos WHERE code=?',code);
   if(!p?.remaining||get('SELECT 1 FROM dc_claims WHERE uid=? AND code=?',uid,code))fail('Kod yaroqsiz yoki ishlatilgan');
   run('INSERT INTO dc_claims VALUES(?,?)',code,uid);run('UPDATE dc_promos SET remaining=remaining-1 WHERE code=?',code);grant(uid,p.tier,p.months)});
  return ok()
 }
 if(op==='scheduleStory'){const due=Number(b.due);if(!Number.isSafeInteger(due)||due<=t||due>t+31536000000||get('SELECT count(*) n FROM dc_stories WHERE uid=?',uid).n>=25)fail();run('INSERT INTO dc_stories(uid,body,due) VALUES(?,?,?)',uid,clean(b.body,300),due);return ok()}
 if(op==='scheduleStory.list')return ok(all('SELECT * FROM dc_stories WHERE uid=? ORDER BY due',uid));
 if(op==='scheduleStory.delete'){run('DELETE FROM dc_stories WHERE uid=? AND id=?',uid,id);return ok()}
 if(key==='files'){
  if(op==='files.add'){
   if(typeof b.body!=='string'||!/^data:[^,]{0,100};base64,[a-zA-Z0-9+/=]+$/.test(b.body)||b.body.length+get('SELECT coalesce(sum(length(body)),0) n FROM dc_files WHERE uid=?',uid).n>28000000)fail('Fayl yoki xotira limiti');
   run('INSERT INTO dc_files(uid,name,body) VALUES(?,?,?)',uid,clean(b.name,100),b.body)
  }
  if(op==='files.get')return ok(get('SELECT * FROM dc_files WHERE uid=? AND id=?',uid,id)||fail());
  if(op==='files.delete')run('DELETE FROM dc_files WHERE uid=? AND id=?',uid,id);
  return ok(all('SELECT id,name FROM dc_files WHERE uid=?',uid))
 }
 if(key==='space'){
  const allow=x=>!require('./hub').blocked(uid,x);
  if(op==='space.post'){if(limited('post'+uid,6,60000))fail();run('INSERT INTO dc_posts(uid,body,stamp) VALUES(?,?,?)',uid,body(),t)}
  if(op==='space.delete')run('DELETE FROM dc_posts WHERE id=? AND uid=?',id,uid);
  if(op==='space.follow'){const u=peer();if(u.id===uid)fail();run(b.on?'INSERT OR IGNORE INTO dc_links VALUES(?,?)':'DELETE FROM dc_links WHERE uid=? AND peer=?',uid,u.id)}
  if(op==='space.like'||op==='space.comment'){
   const post=get('SELECT * FROM dc_posts WHERE id=?',id);if(!post||!allow(post.uid))fail();
   if(op==='space.like')run(b.on?'INSERT OR IGNORE INTO dc_likes VALUES(?,?)':'DELETE FROM dc_likes WHERE uid=? AND pid=?',uid,id);
   else run('INSERT INTO dc_replies(uid,pid,body) VALUES(?,?,?)',uid,id,clean(b.body,400));
  }
  const posts=all('SELECT p.*,u.username,(SELECT count(*) FROM dc_likes WHERE pid=p.id) likes,EXISTS(SELECT 1 FROM dc_likes WHERE pid=p.id AND uid=?) liked,EXISTS(SELECT 1 FROM dc_links WHERE peer=p.uid AND uid=?) follows FROM dc_posts p JOIN users u ON p.uid=u.id WHERE u.banned=0 ORDER BY p.id DESC LIMIT 60',uid,uid).filter(p=>allow(p.uid));
  for(const p of posts){p.comments=all('SELECT r.uid,r.body,u.username FROM dc_replies r JOIN users u ON u.id=r.uid WHERE pid=? AND u.banned=0 ORDER BY r.id DESC LIMIT 10',p.id).filter(c=>allow(c.uid));const l=require('./hub').level(p.uid);p.card=l?{...val('card:'+p.uid,{}),ultra:l===2}:{}}
  return ok(posts);
 }
 if(op==='card'){if(level<1)fail('Premium',403);const music=String(b.music||'');if(music&&!/^https:\/\/[^\s]{1,350}$/.test(music))fail();put('card:'+uid,{badge:String(b.badge||'').slice(0,18),music});return ok()}
 if(op==='ai'){
  const cfg=require('./user-ai').config(uid);if(!cfg)fail('Gemini kalitini ulang');
  if(limited('ecoAI'+uid,10,60000))fail();
  if(b.mode==='web'){
   const response=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(cfg.model)+':generateContent',{method:'POST',redirect:'error',headers:{'Content-Type':'application/json','x-goog-api-key':cfg.key},signal:AbortSignal.timeout(40000),body:JSON.stringify({contents:[{parts:[{text:body()}]}],tools:[{google_search:{}}]})});
   const candidate=(await response.json()).candidates?.[0];
   const links=candidate?.groundingMetadata?.groundingChunks?.map(x=>x.web).filter(Boolean)||[];
   if(!links.length)fail('Gemini qidiruv manbalarini qaytarmadi');
   return ok({text:candidate.content.parts.map(x=>x.text).join(' '),links});
  }
  const prompts={art:'Return exactly 7 #RRGGBB colors inspired by the prompt for sky gradient, sun, and 4 mountain layers, no commentary.',study:'Explain the topic and give a three question quiz.',reply:'Draft a short reply to the message. Do not send anything.',theme:'Return only a hex color #RRGGBB matching the description.',ask:'Assist the user.'};
  if(!Object.hasOwn(prompts,b.mode))fail();
  return ok({text:await require('./ai').callProvider(cfg,prompts[b.mode]+' Answer in Uzbek unless requested otherwise.',[{role:'user',content:body()}])});
 }
 room();
 if(op==='voice'){
  if(typeof b.audio!=='string'||b.audio.length>250000||!/^data:audio\/(mp4|webm|ogg);base64,[a-zA-Z0-9+/=]+$/.test(b.audio)||limited('vclip'+uid,10,60000))fail();
  core.toRoom(r,'eco-voice',{room:r,audio:b.audio,name:user.display},uid);return ok()
 }
 if(op==='reads'){
  const m=q.msgById.get(id);if(!m||m.room_id!==r||m.user_id!==uid)fail();
  return ok(all('SELECT u.display,d.stamp FROM members a JOIN users u ON u.id=a.user_id LEFT JOIN dc_read d ON d.room=a.room_id AND d.uid=u.id AND d.mid>=? WHERE a.room_id=? AND a.last_read>=? AND u.id!=?',id,r,id,uid))
 }
 if(op==='export')return ok(all("SELECT u.display,m.body,m.created,m.id FROM messages m JOIN users u ON u.id=m.user_id WHERE room_id=? AND m.deleted=0 AND m.id>? ORDER BY m.id LIMIT 500",r,Number(b.after)||0));
 if(key==='once'||key==='capsule'){
  if(op.endsWith('.add')){
   const due=key==='once'?t:Number(b.due);
   if(!Number.isSafeInteger(due)||due<t||due>t+31536000000||get('SELECT count(*) n FROM dc_once WHERE uid=?',uid).n>=20)fail();
   if(key==='once'&&q.room.get(r).kind!=='dm')fail('Shaxsiy chat kerak');
   const data=key==='once'?(typeof b.body==='string'&&b.body.length<2900000&&/^data:video\/(webm|mp4);base64,[a-zA-Z0-9+/=]+$/.test(b.body)?b.body:image(b.body)):body();
   run('INSERT INTO dc_once(room,uid,kind,body,due) VALUES(?,?,?,?,?)',r,uid,key,data,due)
  }
  if(op.endsWith('.open')){
   const row=get('SELECT * FROM dc_once WHERE id=? AND kind=? AND room=? AND due<=? AND due>?',id,key,r,t,t-86400000);
   if(!row||key==='once'&&row.uid===uid)fail('Hali ochilmaydi yoki muddati tugagan');
   if(key==='once')run('DELETE FROM dc_once WHERE id=?',id);
   return ok({body:row.body})
  }
  return ok(all('SELECT id,uid,due FROM dc_once WHERE room=? AND kind=? AND due>? ORDER BY id DESC LIMIT 40',r,key,t-86400000))
 }
 if(key==='location'){
  if(q.room.get(r).kind!=='dm')fail('Faqat shaxsiy chat');
  const k='location:'+r+':'+uid;
  if(op==='location.stop')run('DELETE FROM dc_store WHERE k=?',k);
  if(op==='location.put'){
   if(!Number.isFinite(b.lat)||!Number.isFinite(b.lon)||Math.abs(b.lat)>90||Math.abs(b.lon)>180)fail();
   put(k,{lat:b.lat,lon:b.lon,end:t+60000,name:user.display})
  }
  return ok(all('SELECT v FROM dc_store WHERE k LIKE ?','location:'+r+':%').map(x=>JSON.parse(x.v)).filter(x=>x.end>t))
 }
 const k=key+':'+r;
 if(key==='note'){
  const cur=val(k,{body:'',version:0});
  if(op==='note.save'){if(cur.version!==b.version)fail('Qayd yangilangan. Matningizni nusxalab qayta oching.',409);put(k,{body:String(b.body||'').slice(0,6000),version:cur.version+1})}
  return ok(val(k,cur))
 }
 if(key==='watch'){
  if(op==='watch.set'){
   const video=get("SELECT a.id FROM message_media f JOIN media a ON a.id=f.media_id JOIN messages m ON m.id=f.message_id WHERE m.room_id=? AND m.deleted=0 AND a.id=? AND a.mime LIKE 'video/%'",r,String(b.video));
   if(!video||!Number.isFinite(b.time)||b.time<0)fail();
   put(k,{video:video.id,time:b.time,playing:!!b.playing,stamp:t})
  }
  return ok({now:t,...val(k,{})})
 }
 if(['chess','checkers'].includes(key)){
  const g=require('./boards')(key,val(k),b,uid,fail);if(op!==key)put(k,g);return ok(g)
 }
 if(key==='game'){
  let g=val(k,{cells:Array(9).fill(''),turn:'X'});
  if(op==='game.reset'&&(!g.winner&&g.stamp>t-300000&&g.X!==uid&&g.O!==uid))fail();
  if(op==='game.reset')g={cells:Array(9).fill(''),turn:'X'};
  if(op==='game.move'){
   const s=g.turn,o=s==='X'?'O':'X';
   if(g.winner||!Number.isInteger(id)||g.cells[id]!==''||g[s]&&g[s]!==uid||g[o]===uid)fail('Raqib navbati');
   g[s]=uid;g.cells[id]=s;g.turn=o;g.stamp=t;
   if(['012','345','678','036','147','258','048','246'].some(a=>[...a].every(i=>g.cells[i]===s)))g.winner=s;
   else if(!g.cells.includes(''))g.winner='Durang'
  }
  if(op!=='game')put(k,g);return ok(g)
 }
 fail()
}
module.exports={route,record,banned,muted,prices,put,val};
