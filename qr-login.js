'use strict';
const {randomBytes,randomInt}=require('node:crypto');
const {db,q}=require('./db');
const rewards=require('./rewards');
const token=()=>randomBytes(32).toString('base64url');
module.exports=function(core){
 const {need,readJson,limited,clientIp,startSession,parseCookies,sha,json,HttpError}=core;
 const pending=new Map();
 setInterval(()=>{for(const [id,p] of pending)if(p.end<=Date.now())pending.delete(id)},15000).unref();
 return async(req,res,path)=>{
  if(req.method!=='POST')throw new HttpError(405,'POST required');
  const b=await readJson(req,2048),ip=clientIp(req);
  const fail=(status=410)=>{throw new HttpError(status,'Pairing unavailable')};
  if(path==='start'){
   if(pending.size>=3000||limited('qr:start:'+ip,20,60000))fail(429);
   const id=token(),key=token(),pin=String(randomInt(100000,1000000));
   pending.set(id,{hash:sha(key),pin,end:Date.now()+120000,attempts:0});
   return json(res,200,{id,key,pin,ttl:120});
  }
  const row=pending.get(b.id);
  if(!row||row.end<=Date.now())fail();
  if(path==='approve'){
   const user=need(req);
   if(row.uid||limited('qr:approve:'+user.id,8,60000))fail(429);
   if(++row.attempts>5){pending.delete(b.id);fail()}
   if(b.pin!==row.pin||user.id!==b.uid)fail(400);
   if(db.prepare('SELECT 1 FROM factors WHERE uid=?').get(user.id)&&(!/^\d{6}$/.test(b.otp)||!rewards.verify(user.id,b.otp)))fail(401);
   row.uid=user.id;row.session=sha(parseCookies(req.headers.cookie).sid);
   return json(res,200,{ok:true});
  }
  if(typeof b.key!=='string'||sha(b.key)!==row.hash)fail(403);
  if(path==='cancel'){pending.delete(b.id);return json(res,200,{ok:true})}
  if(path!=='poll')fail(404);
  if(!row.uid)return json(res,200,{ok:false});
  pending.delete(b.id);
  const user=q.session.get(row.session,Date.now());
  if(!user||user.id!==row.uid||user.banned)fail();
  startSession(req,res,user.id);
  return json(res,200,{ok:true});
 };
};
