delete process.env.ADMIN_DATABASE_URL; delete process.env.DARKCHAT_PG_URL;
const path = require('node:path');
Object.assign(process.env, {HOST:'127.0.0.1',ADMIN_USERNAME:'admin',ADMIN_PASSWORD:'admin',DB_FILE:path.join(__dirname,'..','data','preview.db')});
require('../server');
