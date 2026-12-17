'use strict';
const vault=require('./ai-config');
const {db,q,verifyPassword}=require('./db');
const {plans,extend,ultraPlans}=require('./premium');
const crypto=require('node:crypto');
db.exec(`
CREATE TABLE IF NOT EXISTS ledger(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users(id) ON DELETE CASCADE,kind TEXT,delta INTEGER,detail TEXT,stamp INTEGER);
CREATE INDEX IF NOT EXISTS ledger_uid ON ledger(uid,id);
CREATE TABLE IF NOT EXISTS rewards(uid INTEGER REFERENCES users(id) ON DELETE CASCADE,item TEXT,PRIMARY KEY(uid,item));
CREATE TABLE IF NOT EXISTS factors(uid INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,secret TEXT,recovery TEXT,last INTEGER);
CREATE TABLE IF NOT EXISTS pending_factor(uid INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,secret TEXT,expires INTEGER);
CREATE INDEX IF NOT EXISTS activity_by_user ON messages(user_id,created);
`);
const run=(sql,...args)=>db.prepare(sql).run(...args);
const get=(sql,...args)=>db.prepare(sql).get(...args);
const log=(uid,kind,delta,detail='')=>run('INSERT INTO ledger(uid,kind,delta,detail,stamp) VALUES(?,?,?,?,?)',uid,kind,delta,detail,Date.now());
function atomic(fn){
 db.exec('BEGIN IMMEDIATE');
 try{const result=fn();db.exec('COMMIT');return result}catch(e){db.exec('ROLLBACK');throw e}
}
const price={orbit:40,prism:60,crown:90};
const day=()=>Math.floor((Date.now()+18000000)/86400000);
const owned=(id,item)=>!!get('SELECT 1 FROM rewards WHERE uid=? AND item=?',id,item);
const factor=id=>get('SELECT * FROM factors WHERE uid=?',id);
function state(id){
 const u=get('SELECT points,premium_until,ultra_until,frame,skin FROM users WHERE id=?',id);
 const {total,today}=get('SELECT count(*) total, count(CASE WHEN created>=? THEN 1 END) today FROM messages WHERE user_id=? AND deleted=0',day()*86400000-18000000,id);
 return {points:u.points,premiumUntil:u.premium_until,ultraUntil:u.ultra_until,plans:require('./ecosystem').prices(plans),ultraPlans:require('./ecosystem').prices(ultraPlans),frame:u.frame,skin:u.skin,price,owned:Object.keys(price).filter(k=>owned(id,k)),total,today,level:1+Math.floor(total/25),claimed:owned(id,'daily'+day()),secure:!!factor(id),history:db.prepare('SELECT kind,delta,detail,stamp FROM ledger WHERE uid=? ORDER BY id DESC LIMIT 50').all(id)};
}
const digest=s=>crypto.createHash('sha256').update(s).digest('hex');
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function check(secret,code,last){
 if(!/^\d{6}$/.test(code))return 0;
 const bits=[...secret].map(c=>alphabet.indexOf(c).toString(2).padStart(5,'0')).join('');
 const key=Buffer.from(bits.match(/.{8}/g).map(x=>parseInt(x,2)));
 const now=Math.floor(Date.now()/30000);
 for(const n of [now,now-1,now+1]){
  if(n<=last)continue;
  const counter=Buffer.alloc(8);counter.writeBigUInt64BE(BigInt(n));
  const h=crypto.createHmac('sha1',key).update(counter).digest();
  const expected=String((h.readUInt32BE(h[19]&15)&0x7fffffff)%1000000).padStart(6,'0');
  if(crypto.timingSafeEqual(Buffer.from(expected),Buffer.from(code)))return n;
 }
 return 0;
}
function verify(id,raw){
 const f=factor(id);if(!f)return true;
 const code=String(raw||'').trim();
 const n=check(vault.open(f.secret),code,f.last);
 if(n)return run('UPDATE factors SET last=? WHERE uid=? AND last<?',n,id,n).changes===1;
 if(!code||!f.recovery||digest(code)!==f.recovery)return false;
 // Recovery requires the account password and replaces the lost factor.
 run('DELETE FROM factors WHERE uid=?',id);
 run('DELETE FROM sessions WHERE user_id=?',id);
 return 'recovered';
}
async function action(core,req,res,user,path){
 const {HttpError,json,readJson,limited}=core,id=user.id;
 const fail=(s='Invalid request')=>{throw new HttpError(400,s)};
 const b=await readJson(req);
 if(!b||limited('rewards:'+id,40,60000))fail();
 if(path==='/api/factor'){
  if(limited('factor:'+id,8,600000))fail('Try later');
  const u=q.userByName.get(user.username);
  if(!u||!await require('./admin-store').check(u,String(b.password||'')))fail('Check password or code');
  if(b.action==='begin'&&!factor(id)){
   const secret=Array.from(crypto.randomBytes(32),v=>alphabet[v&31]).join('');
   run('INSERT OR REPLACE INTO pending_factor VALUES(?,?,?)',id,vault.seal(secret),Date.now()+600000);
   return json(res,200,{secret});
  }
  const result=atomic(()=>{
   let recovery;
   if(b.action==='enable'&&!factor(id)){
    const tmp=get('SELECT * FROM pending_factor WHERE uid=? AND expires>?',id,Date.now());
    const n=tmp&&check(vault.open(tmp.secret),String(b.code||''),0);
    if(!n)fail('Check password or code');
    recovery=crypto.randomBytes(12).toString('hex');
    run('INSERT INTO factors VALUES(?,?,?,?)',id,tmp.secret,digest(recovery),n);
   }else if(b.action==='disable'&&factor(id)&&verify(id,b.code))run('DELETE FROM factors WHERE uid=?',id);
   else fail('Check password or code');
   run('DELETE FROM pending_factor WHERE uid=?',id);
   run('DELETE FROM sessions WHERE user_id=?',id);
   return {recovery};
  });
  core.kick(id);core.startSession(req,res,id);
  return json(res,200,result);
 }
 atomic(()=>{
  const w=state(id);
  const spend=n=>{if(!run('UPDATE users SET points=points-? WHERE id=? AND points>=?',n,id,n).changes)fail('Not enough points')};
  if(path==='/api/premium'||b.action==='gift'){
   const ultra=b.tier==='ultra';
   if((b.tier&& !['premium','ultra'].includes(b.tier))||(ultra&&path!=='/api/premium'))fail();
   const plan=(ultra?w.ultraPlans:w.plans).find(p=>p.months===b.months);
   if(!plan)fail();
   const gift=path!=='/api/premium';
   const target=gift?q.userByName.get(String(b.to||'').trim().replace(/^@/,'').toLowerCase()):q.userByName.get(user.username);
   if(!target||target.banned||(gift&&(target.id===id||require('./hub').blocked(id,target.id))))fail('Invalid recipient');
   if(b.price!==plan.price||w.premiumUntil!==b.premiumUntil||(gift&&w.points!==b.balance))throw new HttpError(409,'Refresh wallet');
   spend(plan.price);
   const now=Date.now(),start=Math.max(w.ultraUntil,now);
   const end=ultra?extend(start,plan.months):0;
   const expiry=ultra?end+Math.max(0,w.premiumUntil-start):extend(Math.max(target.premium_until,now),plan.months);
   if(ultra)run('UPDATE users SET ultra_until=? WHERE id=?',end,id);
   if(!Number.isFinite(expiry))fail();
   run('UPDATE users SET premium_until=? WHERE id=?',expiry,target.id);
   log(id,gift?'gift':'premium',-plan.price,(ultra?'Ultra Premium · ':'')+plan.months+' mo'+(gift?' → @'+target.username:''));
   if(gift)log(target.id,'received',0,plan.months+' mo · @'+user.username);
  }else if(b.action==='daily'){
   if(w.claimed||w.today<3)fail('Task unavailable');
   run('INSERT INTO rewards VALUES(?,?)',id,'daily'+day());
   run('UPDATE users SET points=points+5 WHERE id=?',id);log(id,'daily',5);
  }else if(b.action==='frame'){
   if(b.item!==''&&!Object.hasOwn(price,b.item))fail();
   if(b.item&&!owned(id,b.item)){
    if(b.price!==price[b.item])fail();
    spend(b.price);run('INSERT INTO rewards VALUES(?,?)',id,b.item);log(id,'frame',-b.price,b.item);
   }
   run('UPDATE users SET frame=? WHERE id=?',b.item,id);
  }else if(b.action==='skin'){
   if(!['','aurora','sunset'].includes(b.item)||(b.item&&w.premiumUntil<=Date.now()))fail();
   run('UPDATE users SET skin=? WHERE id=?',b.item,id);
  }else fail();
 });
 core.adminLive.changed();return json(res,200,{ok:true,...state(id)});
}
module.exports={state,action,verify,atomic,log,check};
