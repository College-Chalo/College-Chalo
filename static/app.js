import {en as t} from './en.js';
import {stops as corridorStops,publicStops,campusGates,campusRoute,minutesBetween} from './routes.js';
const app=document.querySelector('#app'),status=document.querySelector('#status');
let guestRoute=null;
let home,view='find',matches=[],query,cases,busy=false;
const esc=value=>String(value==null?'':value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const mins=s=>{const [h,m]=s.split(':').map(Number);return h*60+m};
const msg=s=>status.textContent=s;
async function api(op,data={}){
 const r=await fetch('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const j=await r.json();if(!r.ok){if(r.status===401){home=null;await chooser()}throw Error(j.error||'Please try again.')}return j;
}
function action(label,cmd,id='',primary=false){return '<button type="button" data-cmd="'+cmd+'" data-id="'+id+'" class="'+(primary?'primary':'')+'">'+esc(label)+'</button>'}
const submit=label=>'<button class="primary">'+label+'<span class="cta-arrow" aria-hidden="true">→</span></button>';
function hero(title,sub){
 return '<section class="hero"><h1>'+esc(title)+'</h1><p>'+esc(sub)+'</p></section>';
}
function mapButtons(ids){
 return ids.map(id=>'<button type="button" data-cmd="point" data-id="'+id+'">'+esc(corridorStops[id])+'</button>').join('');
}
function corridor(){
 return '<details class="corridor" '+(window.matchMedia('(min-width:741px)').matches?'open':'')+'><summary class="map-head"><span class="map-mark" aria-hidden="true">↗</span> Select on route map</summary><div class="route-map"><section><h3>Sample public stops</h3>'+mapButtons(publicStops)+'</section><span aria-hidden="true">⇄</span><section><h3>Campus gates</h3>'+mapButtons(campusGates)+'</section></div><div class="map-foot">Schematic · Select a stop or gate to update your route.</div></details>';
}
async function chooser(){
 const r=await fetch('/api/accounts'),accounts=await r.json();
 if(!r.ok){app.innerHTML=hero('Campus rides','Classroom sign-in is disabled.');return}
 const tomorrow=new Date(Date.now()+86400000+19800000).toISOString().slice(0,10);
 const f=guestRoute||{a:0,b:3,minute:480,day:tomorrow};
 app.innerHTML='<div class="planner"><form data-op="guest" class="planner-form">'+hero('Where to?','Find a shared ride to campus or back home.')+
 routeFields(f)+submit('Find a ride')+'</form>'+corridor()+'</div>'+
 '<section class="profiles" id="profiles"><h2>Choose a demo profile</h2><p>Try Meera as the driver and Simran as the passenger in a private window.</p><div class="accounts">'+
 accounts.map(a=>'<button data-cmd="login" data-id="'+a.id+'"><span class="avatar" aria-hidden="true">'+esc(a.name[0])+'</span><span>'+esc(a.name)+'<small>'+esc(a.role)+(a.mod?' · Moderator':'')+'</small></span><span aria-hidden="true" class="arrow">→</span></button>').join('')+'</div></section>';
}
function roleField(name,title,values=home.roles){
 if(home.user.role==='Student'&&title===t.passengerRoles)return '<fieldset><legend>'+title+'</legend><input type="hidden" name="'+name+'" value="Student">Students only</fieldset>';
 return '<fieldset data-roles="'+name+'"><legend>'+title+'</legend><div class="checks">'+home.roles.map(r=>'<label><input type="checkbox" name="'+name+'" value="'+r+'" '+(values.includes(r)?'checked':'')+'>'+r+'</label>').join('')+'</div>'+action('All verified members','all')+'</fieldset>';
}
function genderField(selected='Any'){
 const options=['Any','Woman driver','Man driver',...(home.user.woman?['Women-only ride']:[])];
 return '<label>Travel group<select name="gender">'+options.map(x=>'<option '+(x===selected?'selected':'')+'>'+x+'</option>').join('')+'</select></label><small>A woman driver may offer a mixed ride. Choose “Women-only ride” for a guaranteed women-only group.</small>';
}
function audienceField(value='Any'){
 return '<label>Passenger preference<select name="audience">'+[['Any','Any gender'],['Woman','Women passengers only'],['Man','Men passengers only']].map(([v,label])=>'<option value="'+v+'" '+(value===v?'selected':'')+'>'+label+'</option>').join('')+'</select></label><small>Based on voluntary self-declaration. Unrestricted rides accept undisclosed members.</small>';
}
function stopOptions(ids,value){
 return ids.map(i=>'<option value="'+i+'" '+(i===value?'selected':'')+'>'+esc(corridorStops[i])+'</option>').join('');
}
function routeFields(f,withTime=true){
 const stop=(name,title)=>'<label class="stop stop-'+name+'"><span>'+title+'</span><select name="'+name+'">'+stopOptions(campusGates.includes(f[name])?campusGates:publicStops,f[name])+'</select></label>';
 return '<div class="stops">'+stop('a','Pickup landmark')+stop('b','Destination')+'<button class="swap" type="button" data-cmd="swap" aria-label="Swap pickup and destination">⇅</button></div>'+(withTime?'<div class="grid date-time"><label>Date<input type="date" name="day" required value="'+esc(f.day)+'"></label><label>Pickup time · IST<input name="time" type="time" required value="'+clock(f.minute)+'"></label></div>':'');
}
const defaults=()=>home.user.defaults;
function defaultQuery(){return {a:0,b:3,day:home.tomorrow,minute:480,width:30,roles:defaults().drivers||home.roles,gender:defaults().gender||'Any'}}
function schedule(r){return '<strong>'+esc(home.stops[r.a])+' → '+esc(home.stops[r.b])+'</strong><p>'+esc(r.day)+' · '+clock(r.minute)+' IST</p>'}
function rideCard(r,own){
 const f=own?r:{...r,a:query.a,b:query.b,minute:r.minute+minutesBetween(query.a,r.a)};
 const arrival=clock(f.minute+minutesBetween(f.a,f.b));
 return '<article class="ride"><div class="ticket-top"><strong>'+esc(f.day)+' · IST</strong><span class="chip">'+r.seats+(r.seats===1?' seat':' seats')+' available</span></div><div class="itinerary"><div><b>'+clock(f.minute)+'</b><span>'+esc(home.stops[f.a])+'</span></div><div><b>'+arrival+'</b><span>'+esc(home.stops[f.b])+'</span></div></div><div class="driver"><span class="avatar" aria-hidden="true">'+esc(r.driverName[0])+'</span><span><strong>'+esc(r.driverName)+'</strong><small>'+esc(r.driverRole)+' driver</small></span><b class="fare">Demo ₹0</b></div><p class="conditions">'+esc(r.roles.split(',').length===3?'All verified members':r.roles.split(',').join(', '))+' · '+(r.women?'Women-only ride':r.audience==='Man'?'Men passengers only':r.audience==='Woman'?'Women passengers only':'Mixed group permitted')+'</p>'+
 '<p class="conditions">'+(r.estimate==null?'Reference fare pending':'Pilot estimate ₹'+r.estimate+' per passenger')+' · No charge</p>'+
 (own&&r.ordinal?'<p>Completed trip #'+r.ordinal+' · '+r.completedPassengers+' completed seats · '+(r.ordinal<=5?'Platform fee ₹0'+(r.gross==null?'':' · Estimated driver share ₹'+r.gross):'Future fee undecided')+'</p>':'')+
 (own?(r.closed?'<b>Offer cancelled</b>':'<details><summary>Edit ride conditions</summary><form data-op="edit" data-id="'+r.id+'">'+roleField('roles',t.passengerRoles,r.roles.split(','))+audienceField(r.audience)+submit('Save ride conditions')+'</form></details>'+action('Cancel offer','close',r.id)):action('Request one seat','request',r.id,true))+'</article>';
}
function find(){
 const f=query;
 return '<div class="planner"><form data-op="search" class="planner-form">'+hero('Where to?','Find a shared ride to campus or back home.')+routeFields(f)+'<details><summary>Preferences · '+esc(f.roles.length===3||!f.roles.length?'All driver roles':f.roles.join(', '))+' · '+esc(f.gender)+'</summary>'+roleField('roles',t.driverRoles,f.roles)+'<p>'+t.distinction+'</p>'+genderField(f.gender)+'<label>Time window in minutes (±)<input name="width" type="number" min="0" max="240" required value="'+f.width+'"></label></details>'+submit('Find matching rides')+'</form>'+corridor()+'</div><section class="results"><h2>Available rides</h2>'+(matches.length?matches.map(r=>rideCard(r,false)).join(''):'<article class="empty"><strong>No matching rides.</strong><p>Try another pickup time or adjust your preferences.</p></article>')+'</section>';
}
function offer(){return '<div class="planner"><form data-op="offer" class="planner-form">'+hero(t.offer,'Share a spare seat on your campus commute.')+routeFields(defaultQuery())+'<label>Schedule<select name="weeks"><option value="1">Once</option><option value="4">Same weekday for 4 weeks</option></select></label><label>Seats available<input name="capacity" value="2" type="number" min="1" max="4" required></label>'+roleField('roles',t.passengerRoles,defaults().passengers)+audienceField(defaults().audience||(defaults().women?'Woman':'Any'))+submit('Publish offer')+'</form>'+corridor()+'</div>'}
function trips(){return hero(t.trips,'Your offers, seat requests and booking history.')+'<h2>My offers</h2>'+(home.offers.map(r=>rideCard(r,true)).join('')||'<p>No offers yet.</p>')+'<h2>Bookings</h2>'+(home.bookings.map(b=>{
 const buttons=b.status==='Pending'?(b.mine?action('Accept','accept',b.id,true)+action('Decline','decline',b.id):action('Withdraw request','withdraw',b.id)):b.status==='Accepted'?action('Cancel booking','cancel',b.id)+(b.mine?action('Mark completed after arrival','complete',b.id):''):'';
 return '<article><div class="row"><h3>'+esc(b.other)+'</h3><span class="chip">'+esc(b.status)+'</span></div>'+schedule(b)+'<p>Demo ₹0 · '+(b.estimate==null?'Reference fare pending':'Booking estimate ₹'+b.estimate)+'</p>'+(b.vehicle?'<p>Boarding vehicle · '+esc(b.vehicle)+'</p>':'')+'<div class="actions">'+buttons+'</div><details><summary>Feedback & safety</summary><form data-op="case" data-id="'+b.id+'"><label>Private message to moderator<textarea name="note" required maxlength="500"></textarea></label><div class="actions"><button value="feedback">Send feedback</button><button value="report">Report trip</button></div></form><p>Blocking cancels your active bookings together. You can leave without contacting the other person.</p>'+action('Block member','block',b.id)+'</details></article>';
 }).join('')||'<p>No bookings yet.</p>')}
function account(){
 const u=home.user,d=defaults();
 return hero(u.name+' · '+u.role,'Fictional adult member · Classroom verification records')+'<section class="panel"><h2>Verification</h2><p>Mailbox access · '+(u.mail?'Confirmed':'Pending')+'<br>Campus affiliation · '+(u.affiliation?'Verified '+esc(u.role):'Pending')+'<br>Adult eligibility · '+(u.adult?'18+ confirmed':'Pending')+'<br>Driver approval · '+esc(u.driver_until||'Not approved')+'<br>Vehicle approval · '+esc(u.vehicle_until||'Not approved')+'</p><p>Private self-declaration · '+esc(u.declaration)+'</p><form data-op="identity"><label>Gender declaration<select name="declaration">'+['Undisclosed','Woman','Man'].map(x=>'<option '+(u.declaration===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label>'+submit('Save declaration')+'</form><p>Completed driving trips: '+home.completedTrips+' · First five journeys have zero platform fee.</p>'+(!u.driver_until?action('Submit fictional records for review','onboard'):'')+'</section><form data-op="defaults" class="panel"><h2>Future trip defaults</h2>'+roleField('drivers',t.driverRoles,d.drivers)+genderField(d.gender)+roleField('passengers',t.passengerRoles,d.passengers)+audienceField(d.audience||(d.women?'Woman':'Any'))+submit('Save defaults')+'</form><section class="panel"><h2>In-app notifications</h2>'+(home.notices.map(n=>'<p>'+esc(n.message)+'</p>').join('')||'No updates yet.')+'</section><p>Campus support · '+(home.support&&home.hours?esc(home.support)+' · '+esc(home.hours):'Unstaffed demo')+'</p>'+action('Switch demo account','logout');
}
function moderation(){return hero('Moderator desk','Private case queue and booking controls.')+'<form class="panel" data-op="fare"><h2>One-way fare reference</h2><p>Enter a checked local fare for this direction. Demo estimates only.</p>'+routeFields(defaultQuery(),false)+'<label>Reference fare (₹)<input type="number" name="baseline" min="5" max="10000" required></label><label>Discount (₹)<input type="number" name="discount" value="5" min="5" max="10" required></label>'+submit('Save fare reference')+cases.fares.map(f=>'<p>'+esc(home.stops[f.a])+' → '+esc(home.stops[f.b])+': ₹'+f.baseline+' − ₹'+f.discount+' = ₹'+(f.baseline-f.discount)+'</p>').join('')+'</form><section class="panel">'+action(home.paused?'Resume bookings':'Pause bookings','pause')+'<h2>Members</h2>'+cases.members.map(m=>'<div class="row">'+esc(m.name)+action(m.suspended?'Restore account':'Suspend account','suspend',m.id)+'</div>').join('')+'</section><h2>Cases</h2>'+(cases.cases.map(c=>'<article><b>Case '+c.id+' · '+esc(c.kind)+'</b><p>Booking #'+c.booking+' · Member '+c.actor+' regarding '+c.subject+'</p><p>'+esc(c.note)+'</p>'+(c.resolved?'Resolved':(c.kind==='verification'?action('Approve fictional checks','verify',c.id):'')+action('Resolve case','resolve',c.id))+'</article>').join('')||'<p>Queue is clear.</p>')+'<details><summary>Audit trail</summary>'+cases.audit.map(a=>'<p>'+esc(a.at)+' UTC · Member '+a.actor+' · '+esc(a.action)+' · #'+a.object+'</p>').join('')+'</details>'}
const navPaths={
 find:'M20 20l-4.2-4.2 M17.5 10.5a7 7 0 1 1-14 0 7 7 0 0 1 14 0',
 offer:'M5 12h14 M12 5v14',
 trips:'M4 6h16v13H4z M8 6V4h8v2 M8 11h8 M8 15h5',
 account:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0 M4 21a8 8 0 0 1 16 0',
 cases:'M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6z'
};
function navButton(k){
 const icon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+navPaths[k]+'"/></svg>';
 return '<button type="button" data-cmd="nav" data-view="'+k+'" '+(view===k?'class="active" aria-current="page"':'')+'>'+icon+t[k]+'</button>';
}
async function refresh(){
 home=await api('home');
 if(!query){
   const saved=sessionStorage.getItem('find-'+home.user.id);
   query=saved?JSON.parse(saved):defaultQuery();
   if(!campusRoute(query.a,query.b))query=defaultQuery();
 }
 sessionStorage.setItem('find-'+home.user.id,JSON.stringify(query));
 if(view==='find')matches=await api('search',query);
 if(view==='cases')cases=await api('cases');
 sessionStorage.setItem('screen',view);
 const pages=['find',...(home.user.driver_until?['offer']:[]),'trips','account',...(home.user.mod?['cases']:[])];if(!pages.includes(view))view='find';
 app.innerHTML='<div class="navrow"><nav aria-label="Main">'+pages.map(navButton).join('')+'</nav><small>'+esc(home.user.name)+' · '+esc(home.user.role)+'</small></div>'+(home.paused?'<p class="banner">New bookings paused. You can still view and cancel trips.</p>':'')+({find,offer,trips,account,cases:moderation}[view])();
}
async function work(fn){
 if(busy)return;busy=true;msg('Loading…');try{const result=await fn();msg(result||'')}catch(e){msg(navigator.onLine?e.message:'Offline. Reconnect and refresh.')}finally{busy=false}
}
app.addEventListener('click',e=>{
 const btn=e.target.closest('[data-cmd]');if(!btn)return;
 const cmd=btn.dataset.cmd,id=Number(btn.dataset.id);
 if(cmd==='swap'){
   const form=btn.closest('form'),a=form.elements.a,b=form.elements.b;
   const previous=Number(a.value),next=Number(b.value);
   a.innerHTML=stopOptions(campusGates.includes(next)?campusGates:publicStops,next);
   b.innerHTML=stopOptions(campusGates.includes(previous)?campusGates:publicStops,previous);return;
 }
 if(cmd==='point'){
   const form=btn.closest('.planner').querySelector('form');
   const target=campusGates.includes(Number(form.elements.a.value))===campusGates.includes(id)?form.elements.a:form.elements.b;
   target.value=String(id);msg(target.closest('label').querySelector('span').textContent+' · '+corridorStops[id]);return;
 }
 if(cmd==='all'){btn.closest('fieldset').querySelectorAll('input').forEach(i=>i.checked=true);return}
 work(async()=>{
   if(cmd==='login'){
     const planner=app.querySelector('form[data-op="guest"]');
     if(planner){
       if(!planner.reportValidity())return;
       const fields=planner.elements;
       if(fields.a.value===fields.b.value)throw Error('Choose two different stops.');
       guestRoute={a:Number(fields.a.value),b:Number(fields.b.value),day:fields.day.value,minute:mins(fields.time.value)};
     }
     await api(cmd,{id});view='find';query=null;if(guestRoute){home=await api('home');query={...defaultQuery(),...guestRoute};guestRoute=null}window.scrollTo(0,0)}
   else if(cmd==='logout'){await api(cmd);sessionStorage.clear();home=null;await chooser();return}
   else if(cmd==='nav'){view=btn.dataset.view;window.scrollTo(0,0)}
   else{
     if(['close','cancel','block','suspend'].includes(cmd)&&!confirm(btn.textContent+'?'))return;
     const value=cmd==='pause'?!home.paused:cmd==='suspend'?!cases.members.find(m=>m.id===id).suspended:undefined;
     await api(cmd,cmd==='identity'?{woman:!home.user.woman}:cmd==='request'?{...query,id}:{id,value});
     if(cmd==='request')view='trips';
   }
   await refresh();return ['nav','login'].includes(cmd)?'':'Updated.';
 });
});
app.addEventListener('submit',e=>{
 e.preventDefault();const form=e.target,f=new FormData(form),op=form.dataset.op;
 work(async()=>{
  const v=Object.fromEntries(f);v.id=Number(form.dataset.id||0);
  for(const name of ['a','b','width','capacity','baseline','discount','weeks'])if(name in v)v[name]=Number(v[name]);
  if(v.time)v.minute=mins(v.time);
  for(const name of ['roles','drivers','passengers'])v[name]=f.getAll(name);
  v.gender=v.gender||'Any';v.women=f.has('women');
  if(op==='guest'){
    if(v.a===v.b)throw Error('Choose two different stops.');
    guestRoute={a:v.a,b:v.b,day:v.day,minute:v.minute};
    const first=app.querySelector('[data-cmd="login"]');first.focus();
    document.querySelector('#profiles').scrollIntoView({block:'center'});
    return 'Choose a demo profile to see eligible rides.';
  }
  if(op==='search'){if(!v.roles.length)v.roles=home.roles;await api('search',v);query=v}
  else{await api(op==='case'?e.submitter.value:op,v);if(op==='offer')view='trips';if(op==='defaults'){query=null;sessionStorage.removeItem('find-'+home.user.id)}}
  await refresh();return op==='search'?'Search updated.':'Saved.';
 });
});
window.addEventListener('offline',()=>msg('Offline. Reconnect and refresh.'));
view=sessionStorage.getItem('screen')||'find';
(async()=>{try{await refresh()}catch(e){if(home||!document.querySelector('[data-cmd="login"]'))msg(e.message)}})();
