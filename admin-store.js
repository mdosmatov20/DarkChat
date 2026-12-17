'use strict';
// PostgreSQL owns admin credentials. The local users row keeps the stable ID
// referenced by conversations, sessions, points and second factors.
const {randomUUID}=require('node:crypto');
const {Pool}=require('pg');
const {db,q,generalId,hashPassword,verifyPassword,extras}=require('./db');
const enabled=['DARKCHAT_PG_URL','ADMIN_DATABASE_URL'].some(k=>Object.hasOwn(process.env,k));
const tag='!darkchat-pg:';
const remote=row=>row.pass.startsWith(tag);
let pool;
const admins=()=>db.prepare('SELECT * FROM users WHERE is_admin=1').all();
const setLocal=db.prepare('UPDATE users SET pass=?,is_admin=? WHERE id=?');
const key=row=>row.pass.slice(tag.length);
const owner=(process.env.OWNER_USERNAME||process.env.ADMIN_USERNAME||'admin').toLowerCase();
function connect(){
 if(!pool){
  const url=(process.env.DARKCHAT_PG_URL||process.env.ADMIN_DATABASE_URL)?.trim();
  if(!url||!/^postgres(ql)?:\/\//.test(url))throw Error('ADMIN_DATABASE_URL is missing or invalid');
  pool=new Pool({connectionString:url,max:4,connectionTimeoutMillis:6000,statement_timeout:10000,allowExitOnIdle:true});
  pool.on('error',()=>console.error('Admin PostgreSQL disconnected'));
 }
 return pool;
}
async function transaction(fn){
 const client=await connect().connect();
 try{
  await client.query('BEGIN');
  await client.query("SELECT pg_advisory_xact_lock(hashtext('darkchat_admin_accounts'))");
  const result=await fn(client);
  await client.query('COMMIT');
  return result;
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e}
 finally{client.release()}
}
function createLocal(name,marker){
 const id=Number(q.insUser.run(name,'Admin',marker,Date.now()).lastInsertRowid);
 db.prepare('UPDATE users SET is_admin=1 WHERE id=?').run(id);
 q.addMember.run(generalId(),id,0);
}
async function init(){
 const local=admins();
 if(!enabled){
  if(local.some(remote))throw Error('Existing administrators require ADMIN_DATABASE_URL');
  return false;
 }
 const empty=!db.prepare('SELECT 1 FROM users LIMIT 1').get();
 const changes=await transaction(async client=>{
  const query=(text,params)=>client.query(text,params);
  await query(`CREATE TABLE IF NOT EXISTS darkchat_admin_accounts(
    account_id UUID PRIMARY KEY,username TEXT NOT NULL,password_hash TEXT NOT NULL,
    created_at TIMESTAMPTZ DEFAULT now(),updated_at TIMESTAMPTZ DEFAULT now(),
    CHECK(password_hash ~ '^[0-9a-f]{32}:[0-9a-f]{128}$'))`);
  await query('CREATE UNIQUE INDEX IF NOT EXISTS darkchat_admin_name ON darkchat_admin_accounts(lower(username))');
  const {rows}=await query('SELECT account_id,username,password_hash FROM darkchat_admin_accounts ORDER BY created_at');
  const pending=[];
  for(const row of local){
   const found=rows.find(a=>a.username.toLowerCase()===row.username.toLowerCase());
   if(remote(row)){
    if(!found||found.account_id!==key(row))throw Error('PostgreSQL admin identity mismatch. Check the database or restore its backup.');
    continue;
   }
   if(found&&found.password_hash!==row.pass)throw Error('Conflicting administrator. Migration stopped.');
   const id=found?.account_id||randomUUID();
   if(!found)await query('INSERT INTO darkchat_admin_accounts(account_id,username,password_hash) VALUES($1,$2,$3)',[id,row.username,row.pass]);
   pending.push({row,id});
  }
  for(const account of rows){
   if(local.some(a=>a.username.toLowerCase()===account.username.toLowerCase()))continue;
   if(!empty)throw Error('Unmatched PostgreSQL admin. Check the original SQLite volume before continuing.');
   pending.push({name:account.username,id:account.account_id});
  }
  if(!local.length&&!rows.length){
   const name=process.env.ADMIN_USERNAME||process.env.OWNER_USERNAME||'admin';
   const pw=process.env.ADMIN_PASSWORD||'';
   if(!/^[a-zA-Z0-9_]{3,20}$/.test(name)||q.userByName.get(name))throw Error('Invalid or occupied ADMIN_USERNAME');
   if(pw.length<12||pw.length>200)throw Error('First run requires ADMIN_PASSWORD (12–200 characters)');
   const id=randomUUID();
   await query('INSERT INTO darkchat_admin_accounts(account_id,username,password_hash) VALUES($1,$2,$3)',[id,name,await hashPassword(pw)]);
   pending.push({name,id});
  }
  return pending;
 });
 if(changes.length)extras.transaction(()=>{
  for(const {row,name,id} of changes){
   if(row){
    const live=q.userByName.get(row.username);
    if(!live?.is_admin||live.pass!==row.pass)throw Error('Admin changed during migration');
    // Preserve existing passkeys when moving an unchanged password hash.
    const keys=db.prepare('SELECT * FROM webkeys WHERE uid=?').all(row.id);
    setLocal.run(tag+id,1,row.id);
    for(const k of keys)db.prepare('INSERT OR IGNORE INTO webkeys(id,uid,pub,counter,created,rp) VALUES(?,?,?,?,?,?)').run(k.id,k.uid,k.pub,k.counter,k.created,k.rp);
   }else createLocal(name,tag+id);
  }
 });
 console.log('Admin accounts: PostgreSQL · SQLite: chat data');
 return true;
}
async function check(row,password){
 if(!remote(row)){
  if(enabled&&row.is_admin)return false;
  return verifyPassword(password,row.pass);
 }
 if(!enabled||!row.is_admin)return false;
 const {rows}=await connect().query('SELECT password_hash FROM darkchat_admin_accounts WHERE account_id=$1 AND lower(username)=lower($2)',[key(row),row.username]);
 if(!rows[0])return false;
 const valid=await verifyPassword(password,rows[0].password_hash);
 const live=q.userByName.get(row.username);
 return !!(valid&&live?.is_admin&&live.pass===row.pass);
}
async function reset(row,password){
 if(typeof password!=='string'||password.length<8||password.length>200)throw Error('Password must be 8-200 characters');
 const hash=await hashPassword(password);
 const live=q.userByName.get(row.username);
 if(!live||live.id!==row.id||live.pass!==row.pass)throw Error('Account changed');
 if(enabled&&row.is_admin){
  if(!remote(row))throw Error('Start DarkChat first to migrate this admin');
  const result=await connect().query('UPDATE darkchat_admin_accounts SET password_hash=$1,updated_at=now() WHERE account_id=$2 AND lower(username)=lower($3)',[hash,key(row),row.username]);
  if(result.rowCount!==1)throw Error('PostgreSQL admin not found');
 }else if(remote(row))throw Error('PostgreSQL required');
 extras.transaction(()=>{
  if(!remote(row))db.prepare('UPDATE users SET pass=? WHERE id=?').run(hash,row.id);
  db.prepare('DELETE FROM webkeys WHERE uid=?').run(row.id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(row.id);
 });
}
async function role(id,on){
 const row=db.prepare('SELECT * FROM users WHERE id=?').get(id);
 if(!row||!!row.is_admin===!!on)return;
 let pass=row.pass;
 if(enabled){
  if(on){
   const uuid=randomUUID();
   await connect().query('INSERT INTO darkchat_admin_accounts(account_id,username,password_hash) VALUES($1,$2,$3)',[uuid,row.username,row.pass]);
   pass=tag+uuid;
  }else{
   const result=await connect().query('DELETE FROM darkchat_admin_accounts WHERE account_id=$1 AND lower(username)=lower($2) RETURNING password_hash',[key(row),row.username]);
   if(!result.rowCount)throw Error('Admin not found');
   pass=result.rows[0].password_hash;
  }
 }else if(remote(row))throw Error('PostgreSQL required');
 extras.transaction(()=>{
  setLocal.run(pass,Number(on),id);
  db.prepare('DELETE FROM sessions WHERE user_id=?').run(id);
 });
}
async function health(){
 if(!enabled)return 'off';
 try{await connect().query('SELECT 1 FROM darkchat_admin_accounts LIMIT 1');return 'online'}
 catch{return 'offline'}
}
module.exports={health,init,check,reset,role,enabled,owner,close:async()=>pool?.end()};
