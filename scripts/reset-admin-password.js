'use strict';
// Existing administrators only. --stdin keeps the password out of process arguments.
const fs=require('node:fs');
const {q,db}=require('../db');
const store=require('../admin-store');
(async()=>{
 const name=process.argv[2]||store.owner;
 const row=q.userByName.get(name);
 if(!row?.is_admin||row.banned)throw Error('Active admin not found. Check username and DB_FILE.');
 const value=process.argv[3]==='--stdin'?fs.readFileSync(0,'utf8').replace(/\r?\n$/,''):process.argv[3];
 if(!value||value.length<12||value.length>200)throw Error('Use a 12–200 character password. Usage: node scripts/reset-admin-password.js USERNAME --stdin');
 await store.reset(row,value);
 console.log('Admin password updated. Sessions and passkeys revoked.');
})().catch(e=>{console.error(e.message);process.exitCode=1}).finally(async()=>{await store.close();db.close()});
