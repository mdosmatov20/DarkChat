'use strict';
const {db,q,extras,messageView,verifyPassword}=require('./db');
const crypto=require('node:crypto');
const web=require('@simplewebauthn/server');
const rewards=require('./rewards');
const sql=s=>db.prepare(s),run=(s,...a)=>sql(s).run(...a),get=(s,...a)=>sql(s).get(...a),all=(s,...a)=>sql(s).all(...a);
const day=86400000, challenges=new Map();
function sweep(){
 const now=Date.now();
 for(const [key,c] of challenges)if(c.exp<now)challenges.delete(key);
 run('DELETE FROM invites WHERE expires<=?',now);
 run('DELETE FROM bin WHERE expires<=?',now);
}
setInterval(sweep,60000).unref();
function archive(msg,uid){
 if(msg.user_id===uid&&(msg.body||extras.assets.all(msg.id).length)&&!extras.details.get(msg.id)?.poll&&!get('SELECT mid FROM vanish WHERE mid=?',msg.id))
 {
  run('INSERT OR REPLACE INTO bin VALUES(?,?,?,?)',msg.id,uid,msg.body,Date.now()+day);
  run('INSERT INTO bin_files SELECT message_id,media_id,position FROM message_media WHERE message_id=?',msg.id);
 }
}
function setup(core,meView){
 const {need,readJson,json,limited,clientIp,HttpError,startSession,toRoom}=core;
 return async(req,res)=>{
  const fail=(m='Invalid request')=>{throw new HttpError(400,m)};
  const b=await readJson(req,65536),ok=x=>json(res,200,x||{ok:true});
  if(!b||typeof b.op!=='string')fail();
  const op=b.op;
  if(op.startsWith('key')){
   if(limited('webkey:'+clientIp(req),32,60000))fail('Try later');
   const origin=process.env.PASSKEY_ORIGIN||((req.headers.host||'').split(':')[0]==='localhost'?'http://':'https://')+req.headers.host;
   if(!req.headers.origin||req.headers.origin!==origin)fail('Check PASSKEY_ORIGIN');
   const rpID=new URL(origin).hostname;
   const reg=op.startsWith('keyAdd');
   const user=reg||op==='keyList'||op==='keyRemove'?need(req):null;
   const keys=uid=>all('SELECT id,created FROM webkeys WHERE uid=? AND rp=?',uid,rpID);
   if(op==='keyList')return ok(keys(user.id));
   if(op==='keyRemove'){run('DELETE FROM webkeys WHERE uid=? AND id=?',user.id,b.id);return ok()}
   if(op==='keyAdd'||op==='keyLogin'){
    if(challenges.size>2000)fail('Try later');
    if(reg){
     const account=q.userByName.get(user.username);
     if(limited('addkey:'+user.id,5,60000)||!await require('./admin-store').check(account,String(b.password||''))||keys(user.id).length>=8)fail('Check password or code');
    }
    const options=reg?await web.generateRegistrationOptions({rpName:'DarkChat',rpID,userName:user.username,userID:Buffer.from('darkchat-'+user.id),attestationType:'none',authenticatorSelection:{residentKey:'required',userVerification:'required'},excludeCredentials:keys(user.id)}):await web.generateAuthenticationOptions({rpID,userVerification:'required'});
    challenges.set(options.challenge,{uid:user?.id,reg,origin,exp:Date.now()+120000});return ok(options);
   }
   const c=challenges.get(b.challenge);challenges.delete(b.challenge);
   if(!c||c.exp<Date.now()||c.origin!==origin||c.reg!==reg||c.uid!==user?.id)fail();
   const args={response:b.response,expectedChallenge:b.challenge,expectedOrigin:origin,expectedRPID:rpID,requireUserVerification:true};
   if(reg){
    const result=await web.verifyRegistrationResponse(args).catch(()=>null);
    if(!result?.verified||need(req).id!==user.id)fail();
    const k=result.registrationInfo.credential;
    run('INSERT INTO webkeys VALUES(?,?,?,?,?,?)',k.id,user.id,k.publicKey,k.counter,Date.now(),rpID);return ok();
   }
   const k=get('SELECT * FROM webkeys WHERE id=? AND rp=?',b.response?.id||'',rpID);
   if(!k)fail();
   const result=await web.verifyAuthenticationResponse({...args,credential:{id:k.id,publicKey:k.pub,counter:k.counter}}).catch(()=>null);
   if(!result?.verified||!get('SELECT id FROM users WHERE id=? AND banned=0',k.uid))fail();
   if(!run('UPDATE webkeys SET counter=? WHERE id=? AND counter=?',result.authenticationInfo.newCounter,k.id,k.counter).changes)fail();
   if(get('SELECT uid FROM factors WHERE uid=?',k.uid)&&(!/^\d{6}$/.test(b.code||'')||!rewards.verify(k.uid,b.code)))fail('Check password or code');
   startSession(req,res,k.uid);return ok(meView(k.uid));
  }
  const uid=need(req).id;
  if(limited('ultra:'+uid,120,60000))fail('Try later');
  if(op==='leaders')return ok(all(`SELECT u.display,count(*) n FROM messages m JOIN users u ON m.user_id=u.id JOIN rooms r ON m.room_id=r.id WHERE r.kind='channel' AND u.banned=0 AND m.deleted=0 AND m.created>? GROUP BY u.id ORDER BY n DESC,u.id LIMIT 20`,Date.now()-day*7));
  if(op==='bin')return ok(all('SELECT b.mid,b.body,(SELECT name FROM bin_files f JOIN media a ON f.media=a.id WHERE f.mid=b.mid LIMIT 1) filename,m.room_id room,b.expires FROM bin b JOIN messages m ON m.id=b.mid JOIN members a ON a.room_id=m.room_id AND a.user_id=b.uid WHERE b.uid=? AND b.expires>? ORDER BY b.expires DESC LIMIT 100',uid,Date.now()));
  if(op==='erase'){run('DELETE FROM bin WHERE uid=? AND mid=?',uid,b.mid);return ok()}
  if(op==='restore'){
   const item=get('SELECT b.body,m.* ,b.body AS original FROM bin b JOIN messages m ON b.mid=m.id WHERE b.uid=? AND b.mid=? AND b.expires>? AND m.deleted=1',uid,b.mid,Date.now());
   if(!item||!q.member.get(item.room_id,uid))fail();
   extras.transaction(()=>{run('UPDATE messages SET deleted=0,body=? WHERE id=?',item.original,b.mid);run('INSERT INTO message_media SELECT mid,media,position FROM bin_files WHERE mid=?',b.mid);run('DELETE FROM bin WHERE mid=?',b.mid)});
   toRoom(item.room_id,'message',messageView(b.mid));return ok();
  }
  if(op==='joinInfo'||op==='join'){
   const invite=get("SELECT r.id,r.name FROM invites i JOIN rooms r ON i.room=r.id WHERE i.token=? AND i.expires>? AND r.kind='channel'",b.token,Date.now());
   if(!invite)fail('Invite expired');
   if(op==='join')q.addMember.run(invite.id,uid,q.maxId.get(invite.id).m);
   return ok(invite);
  }
  const room=Number(b.room);
  if(!Number.isSafeInteger(room)||!q.member.get(room,uid))fail();
  if(op==='invite'){
   if(q.room.get(room).kind!=='channel'||limited('inv:'+uid,15,3600000))fail();
   const token=crypto.randomBytes(20).toString('hex');
   run('INSERT INTO invites VALUES(?,?,?,?)',token,room,uid,Date.now()+day);return ok({token});
  }
  if(op==='pin'){
   const msg=q.msgById.get(b.mid);
   if(!msg||msg.deleted||msg.room_id!==room)fail();
   if(!run('DELETE FROM pins WHERE uid=? AND mid=?',uid,b.mid).changes)run('INSERT INTO pins VALUES(?,?)',uid,b.mid);
  }else if(op!=='pins')fail();
  return ok(all("SELECT m.id,substr(m.body,1,90) body FROM pins p JOIN messages m ON m.id=p.mid WHERE p.uid=? AND m.room_id=? AND m.deleted=0 ORDER BY p.rowid DESC",uid,room));
 };
}
module.exports={setup,archive};
