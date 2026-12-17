'use strict';
const {Chess}=require('chess.js');
function moves(g){
 const turns=[],jumps=[],p=g.cells;
 for(let i=0;i<64;i++){
  if(g.chain!=null&&g.chain!==i)continue;
  const a=p[i];if(!a||a.toLowerCase()!==g.turn)continue;
  for(const y of a===a.toUpperCase()?[-1,1]:[a==='w'?-1:1])for(const x of [-1,1]){
   const j=i+y*8+x,k=j+y*8+x;
   if(j<0||j>=64||Math.abs(j%8-i%8)!==1)continue;
   if(!p[j])turns.push([i,j]);
   else if(p[j].toLowerCase()!==g.turn&&k>=0&&k<64&&Math.abs(k%8-i%8)===2&&!p[k])jumps.push([i,k,j])
  }
 }
 return jumps.length||g.chain!=null?jumps:turns
}
module.exports=function play(kind,prev,b,uid,fail){
 const chess=kind==='chess',fresh=()=>({turn:'w',cells:Array.from({length:64},(_,i)=>(i%8+Math.floor(i/8))%2?(i<24?'b':i>=40?'w':''):'')});
 let g=prev||fresh();
 if(b.op===kind+'.reset'){
  if(!g.result&&g.stamp>Date.now()-300000&&uid!==g.w&&uid!==g.b)fail('O‘yin band');
  g=fresh()
 }
 const match=chess?new Chess(g.fen):null;
 if(b.op===kind+'.move'){
  const from=b.from,to=b.to,side=g.turn,next=side==='w'?'b':'w';
  if(g.result||g[side]&&g[side]!==uid||g[next]===uid||![from,to].every(i=>Number.isInteger(i)&&i>=0&&i<64))fail('Raqib navbati');
  if(chess){
   const pos=i=>'abcdefgh'[i%8]+(8-Math.floor(i/8));
   try{match.move({from:pos(from),to:pos(to),promotion:'q'})}catch{fail('Noto‘g‘ri yurish')}
   g.fen=match.fen();g.turn=next;
   if(match.isGameOver())g.result=match.isCheckmate()?side:'Durang'
  }else{
   const move=moves(g).find(a=>a[0]===from&&a[1]===to);if(!move)fail('Noto‘g‘ri yurish');
   const a=g.cells[from],king=a===side&&(to<8||to>=56);g.cells[to]=king?a.toUpperCase():a;g.cells[from]='';g.chain=null;
   if(move.length===3){g.cells[move[2]]='';if(!king){g.chain=to;if(!moves(g).length)g.chain=null}}
   if(g.chain==null)g.turn=next;
   if(!moves(g).length)g.result=side
  }
  g[side]=uid;g.stamp=Date.now()
 }
 if(chess)g.cells=match.board().flat().map(a=>a?('♔♕♖♗♘♙♚♛♜♝♞♟')['kqrbnp'.indexOf(a.type)+(a.color==='b'?6:0)]:'');
 return g
}
