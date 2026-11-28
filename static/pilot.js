const el=id=>document.getElementById(id);
async function api(op,body={}){
  const response=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  const result=await response.json();
  if(response.status===401){el('member').hidden=true;el('signin').hidden=false;return null}
  if(!response.ok)throw Error(result.error);
  return result;
}
function bind(id,event,handler){
  el(id).addEventListener(event,async e=>{
    e.preventDefault();
    try{el('status').textContent='';await handler()}catch(error){el('status').textContent=error.message}
  });
}
async function load(){
  const state=await api('pilot-status');
  if(!state)return;
  el('member').hidden=false;el('signin').hidden=true;
  el('mail').textContent='Verified mailbox · '+state.email;
  el('role').textContent=state.approved?'Approved · '+state.role:
    state.latest?state.latest.status+' · '+state.latest.role:'Choose your role for review.';
  el('requestRole').hidden=state.approved||state.latest?.status==='Pending';
  el('rides').hidden=!state.approved;
  el('review').hidden=!state.reviewer;
  if(!state.reviewer)return;
  const queue=await api('pilot-queue');
  if(!queue)return;
  el('queue').replaceChildren();
  if(!queue.length)el('queue').textContent='No pending requests.';
  for(const request of queue){
    const item=document.createElement('article'),title=document.createElement('h3');
    title.textContent=request.email+' · '+request.role;item.append(title);
    const label=document.createElement('label'),adult=document.createElement('input');
    adult.type='checkbox';label.append(adult,'I confirmed the requested role and age 18+');item.append(label);
    for(const decision of ['Approved','Rejected']){
      const button=document.createElement('button');button.textContent=decision==='Approved'?'Approve':'Reject';
      button.onclick=async()=>{
        try{await api('pilot-decide',{id:request.id,decision,adultConfirmed:adult.checked});await load();el('status').textContent='Decision recorded.'}
        catch(error){el('status').textContent=error.message}
      };
      item.append(button);
    }
    el('queue').append(item);
  }
}
bind('send','submit',async()=>{
  await api('pilot-send',{email:el('send').elements.email.value});
  el('redeem').hidden=false;el('status').textContent='Check your mailbox. Your code expires in 10 minutes.';
});
bind('redeem','submit',async()=>{
  await api('pilot-redeem',{email:el('send').elements.email.value,code:el('redeem').elements.code.value});
  el('redeem').reset();await load();
});
bind('requestRole','submit',async()=>{await api('pilot-request-role',{role:el('requestRole').elements.role.value});await load()});
bind('refresh','click',load);
bind('logout','click',async()=>{await api('logout');location.replace('/')});
load().catch(error=>el('status').textContent=error.message);
