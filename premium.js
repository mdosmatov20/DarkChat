'use strict';
const plans = [{months:1,price:100},{months:2,price:180},{months:12,price:900}];
function extend(start, months) {
  const d=new Date(start), day=d.getUTCDate();
  d.setUTCMonth(d.getUTCMonth()+months,1);
  const last=new Date(d);
  last.setUTCMonth(last.getUTCMonth()+1,0);
  d.setUTCDate(Math.min(day,last.getUTCDate()));
  return d.getTime();
}
const ultraPlans=plans.map(({months,price})=>({months,price:price*2,tier:'ultra'}));
module.exports={plans,extend,ultraPlans};
