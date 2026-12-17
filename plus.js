'use strict';
const {db,q,extras,hashPassword,verifyPassword}=require('./db');
const sql=s=>db.prepare(s);
const get=(s,...a)=>sql(s).get(...a);
const run=(s,...a)=>sql(s).run(...a);
db.exec(`
CREATE TABLE IF NOT EXISTS habits(uid INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE, day INTEGER DEFAULT 0, streak INTEGER DEFAULT 0, best INTEGER DEFAULT 0, ghost INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS roomprefs(uid INTEGER REFERENCES users ON DELETE CASCADE,room INTEGER REFERENCES rooms ON DELETE CASCADE,pin TEXT,ttl INTEGER DEFAULT 0, PRIMARY KEY(uid,room));
CREATE TABLE IF NOT EXISTS queue_text(id INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER,room INTEGER,body TEXT,due INTEGER, FOREIGN KEY(room,uid) REFERENCES members(room_id,user_id) ON DELETE CASCADE);
CREATE INDEX IF NOT EXISTS queue_due ON queue_text(due);
CREATE TABLE IF NOT EXISTS vanish(mid INTEGER PRIMARY KEY REFERENCES messages ON DELETE CASCADE,due INTEGER);
CREATE INDEX IF NOT EXISTS vanish_due ON vanish(due);
CREATE TRIGGER IF NOT EXISTS set_vanish AFTER INSERT ON messages BEGIN
 INSERT INTO vanish(mid,due) SELECT NEW.id,NEW.created+ttl*1000 FROM roomprefs WHERE uid=NEW.user_id AND room=NEW.room_id AND ttl>0;
END;
CREATE TABLE IF NOT EXISTS agents(token TEXT PRIMARY KEY REFERENCES sessions(token) ON DELETE CASCADE,agent TEXT,created INTEGER);
`);
const hidden=id=>!!get('SELECT ghost FROM habits WHERE uid=?',id)?.ghost;
function visit(uid){
 const day=Math.floor((Date.now()+18000000)/86400000);
 const old=get('SELECT * FROM habits WHERE uid=?',uid);
 if(old?.day===day)return old;
 return extras.transaction(()=>{
  const streak=old?.day===day-1?old.streak+1:1;
  const points=streak%7===0?10:2;
  run('INSERT INTO habits(uid,day,streak,best) VALUES(?,?,?,?) ON CONFLICT(uid) DO UPDATE SET day=excluded.day,streak=excluded.streak,best=max(best,excluded.best)',uid,day,streak,streak);
  run('UPDATE users SET points=points+? WHERE id=?',points,uid);
  run("INSERT INTO ledger(uid,kind,delta,detail,stamp) VALUES(?,'streak',?,?,?)",uid,points,String(streak),Date.now());
  return get('SELECT * FROM habits WHERE uid=?',uid);
 });
}
const locks=uid=>sql('SELECT room FROM roomprefs WHERE uid=? AND pin IS NOT NULL').all(uid).map(x=>x.room);
function setup(core,actions){
 const {readJson,json,HttpError,limited,sha,parseCookies,cleanBody,toAll,toRoom,adminLive}=core;
 function tick(){
  const now=Date.now();
  for(const job of sql('SELECT * FROM queue_text WHERE due<=? ORDER BY due,id LIMIT 20').all(now)){
   const user=get('SELECT id,display,username FROM users WHERE id=? AND banned=0',job.uid);
   if(user&&q.member.get(job.room,job.uid)&&!require('./hub').locked(q.room.get(job.room),job.uid))actions.create(user,q.room.get(job.room),{body:job.body},4000,job.id);
   else run('DELETE FROM queue_text WHERE id=?',job.id);
  }
  for(const {mid} of sql('SELECT mid FROM vanish WHERE due<=? LIMIT 100').all(now)){
   const m=q.msgById.get(mid);
   extras.transaction(()=>{
    run('DELETE FROM vanish WHERE mid=?',mid);
    if(m&&!m.deleted){q.delMsg.run(mid);q.delReactions.run(mid);extras.deleteDetails(mid)}
   });
   if(m&&!m.deleted){toRoom(m.room_id,'delete',{id:mid,room:m.room_id});adminLive.changed()}
  }
 }
 setInterval(()=>{try{tick()}catch(e){console.error('Timer:',e.message)}},1000).unref();
 return async(req,res,user)=>{
  const uid=user.id,token=sha(parseCookies(req.headers.cookie).sid);
  const fail=(s='Invalid request')=>{throw new HttpError(400,s)};
  const b=await readJson(req,32768);
  if(!b||!q.session.get(token,Date.now())||limited('plus:'+uid,90,60000))fail();
  const room=Number(b.room),op=b.op;
  if(['pin','unlock','timer','schedule'].includes(op)){
   if(!Number.isSafeInteger(room)||!q.member.get(room,uid))fail();
   if(op==='schedule'&&require('./hub').level(uid)<1)throw new HttpError(403,'Premium');
   if(op==='schedule'&&require('./hub').locked(q.room.get(room),uid))fail('Blocked');
   run('INSERT OR IGNORE INTO roomprefs(uid,room) VALUES(?,?)',uid,room);
   const pref=get('SELECT * FROM roomprefs WHERE uid=? AND room=?',uid,room);
   if(op==='pin'||op==='unlock'){
    if(limited('pin:'+uid+':'+room,15,60000))fail('Try later');
    if(pref.pin&&!await verifyPassword(String(b.pin||'').slice(0,12),pref.pin))fail('Incorrect PIN');
    if(op==='unlock')return json(res,200,{ok:true});
    if(b.next!==''&&!/^[0-9]{4,12}$/.test(String(b.next)))fail('Invalid PIN');
    const hash=b.next===''?null:await hashPassword(String(b.next));
    if(!run('UPDATE roomprefs SET pin=? WHERE uid=? AND room=? AND pin IS ?',hash,uid,room,pref.pin).changes)fail();
    core.sendTo(uid,'locks',{locks:locks(uid)});
   }else if(op==='timer'){
    if(![0,60,3600,86400,604800].includes(b.ttl))fail();
    run('UPDATE roomprefs SET ttl=? WHERE uid=? AND room=?',b.ttl,uid,room);
   }else{
    const body=cleanBody(b.text||'');
    if(!body||body.length>4000||!Number.isSafeInteger(b.due)||b.due<=Date.now()||b.due>Date.now()+366*86400000)fail('Check date and message');
    if(get('SELECT count(*) n FROM queue_text WHERE uid=?',uid).n>=30)fail('Queue full');
    run('INSERT INTO queue_text(uid,room,body,due) VALUES(?,?,?,?)',uid,room,body,b.due);
   }
  }else if(op==='cancel')run('DELETE FROM queue_text WHERE uid=? AND id=?',uid,b.id);
  else if(op==='ghost'){
   visit(uid);run('UPDATE habits SET ghost=? WHERE uid=?',Number(!!b.on),uid);
   toAll('presence',{user:uid,online:core.isOnline(uid)});
  }else if(op==='revoke'){
   const target=get('SELECT token FROM sessions WHERE user_id=? AND rowid=? AND token<>?',uid,b.id,token);
   if(!target)fail();
   q.delSession.run(target.token);core.dropDevice(uid,target.token);adminLive.changed();
  }else if(op!=='view')fail();
  const habits=visit(uid);
  const devices=sql("SELECT s.rowid id,s.token=? current,a.agent,a.created,s.expires FROM sessions s LEFT JOIN agents a ON s.token=a.token WHERE s.user_id=? AND s.expires>? ORDER BY current DESC,s.expires DESC").all(token,uid,Date.now());
  return json(res,200,{habits,devices,locks:locks(uid),timers:sql('SELECT room,ttl FROM roomprefs WHERE uid=?').all(uid),jobs:sql('SELECT id,room,due FROM queue_text WHERE uid=? ORDER BY due').all(uid)});
 };
}
module.exports={hidden,visit,locks,setup};
