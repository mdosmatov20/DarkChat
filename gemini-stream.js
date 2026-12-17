'use strict';
const { setTimeout: sleep } = require('node:timers/promises');

async function consume(response, emit) {
  let buffer='', answer='', finished=false;
  function line(raw) {
    if(!raw.startsWith('data:'))return;
    const data=raw.slice(5).trim();
    if(!data)return;
    if(data==='[DONE]'){finished=true;return}
    const event=JSON.parse(data);
    if(event.error)throw Error('provider');
    const choice=event.choices?.[0];
    const chunk=choice?.delta?.content;
    if(typeof chunk==='string'&&chunk){
      const part=chunk.slice(0,8000-answer.length);
      if(part){answer+=part;emit({text:part})}
    }
    if(choice?.finish_reason==='length'||answer.length>=8000)emit({short:true});
    if(choice?.finish_reason||answer.length>=8000)finished=true;
  }
  for await(const part of response.body.pipeThrough(new TextDecoderStream())){
    buffer+=part;
    const lines=buffer.split('\n');buffer=lines.pop();
    for(const l of lines){line(l);if(finished)break}
    if(finished)break;
    if(buffer.length>1048576)throw Error('provider');
  }
  if(!finished&&buffer)line(buffer);
  if(!finished||!answer.trim())throw Error('incomplete');
  return answer.trim()
}

module.exports=async function stream(res,config,system,turns,quick,timeout,save){
  const controller=new AbortController();
  const deadline=AbortSignal.timeout(timeout);
  const signal=AbortSignal.any([controller.signal,deadline]);
  const cancel=()=>controller.abort();
  if(res.destroyed)return;
  res.once('close',cancel);
  res.writeHead(200,{'Content-Type':'application/x-ndjson; charset=utf-8','Cache-Control':'no-store, no-transform','X-Accel-Buffering':'no'});
  let started=false;
  const emit=data=>{
    if(data.text)started=true;
    if(!res.destroyed)res.write(JSON.stringify(data)+'\n')
  };
  emit({ready:true});
  try{
    const payload=JSON.stringify({model:config.model,stream:true,max_tokens:quick?1024:4096,
      messages:[{role:'system',content:system+(quick?' Give a short, direct answer unless more detail is requested.':'')},...turns]});
    for(let attempt=0;attempt<2;attempt++){
      let response;
      try{
        response=await fetch(config.base+'/chat/completions',{method:'POST',signal,redirect:'error',
          headers:{'content-type':'application/json',authorization:'Bearer '+config.key},body:payload});
        if(!response.ok){await response.body?.cancel();throw Error('http')}
        const answer=await consume(response,emit);
        signal.throwIfAborted();
        if(res.destroyed)return;
        emit({done:save(answer)});
        break
      }catch(e){
        const status=response?.status;
        if(!attempt&&!started&&!signal.aborted&&(!response||[500,502,503,504].includes(status))&&!response?.headers.has('retry-after')){
          emit({retry:true});await sleep(750,undefined,{signal});continue
        }
        if(deadline.aborted)throw e;
        emit({error:status===429?'quota':[401,403].includes(status)?'key':[400,404].includes(status)?'model':'incomplete'});
        break
      }
    }
  }catch{if(!controller.signal.aborted)emit({error:deadline.aborted?'timeout':'incomplete'})}
  finally{res.off('close',cancel);if(!res.destroyed)res.end()}
};
