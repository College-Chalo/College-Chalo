import {request,profileHint} from './transport.js';
import {en as t} from './en.js';
import {stops,campusGates,scheduledDates} from './routes.js';
let points=[],publicStops=[],corridorStops=[];
function setPoints(rows){
 points=rows;publicStops=rows.filter(p=>p.enabled).map(p=>p.id);corridorStops=[...stops];
 for(const point of rows)corridorStops[point.id]=point.name;
}
function campusRoute(a,b){return (publicStops.includes(a)&&campusGates.includes(b))||(publicStops.includes(b)&&campusGates.includes(a))}
function minutesBetween(a,b){const distance=id=>points.find(p=>p.id===id)?.minutes||0;return Math.abs(distance(a)-distance(b))}
function dayFields(selected=[]){
 return '<fieldset><legend>Commute days</legend><div class="checks">'+['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map((name,i)=>'<label><input type="checkbox" name="days" value="'+i+'" '+(selected.includes(i)?'checked':'')+'>'+name+'</label>').join('')+'</div></fieldset>';
}
const app=document.querySelector('#app'),status=document.querySelector('#status');
const pilot=document.body.hasAttribute('data-pilot');
let guestRoute=null;
let home,view='find',matches=[],query,cases,busy=false;
const esc=value=>String(value==null?'':value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const clock=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
const mins=s=>{const [h,m]=s.split(':').map(Number);return h*60+m};
const msg=s=>status.textContent=s;
async function api(op,data={}){
 const r=await request('/api/'+op,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
 const j=await r.json();if(!r.ok){if(r.status===401||(pilot&&op==='home'&&r.status===403)){home=null;await chooser()}throw Error(j.error||'Please try again.')}return j;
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
 return '<details class="corridor" '+(window.matchMedia('(min-width:741px)').matches?'open':'')+'><summary class="map-head"><span class="map-mark" aria-hidden="true">↗</span> Select on route map</summary><div class="route-map"><section><h3>Public pickup points</h3>'+mapButtons(publicStops)+'</section><span aria-hidden="true">⇄</span><section><h3>Campus gates</h3>'+mapButtons(campusGates)+'</section></div><div class="map-foot">Schematic · Select a stop or gate to update your route.</div></details>';
}
async function chooser(){
 if(pilot){location.replace('/');return}
 const r=await request('/api/accounts'),accounts=await r.json();
 if(!r.ok){app.innerHTML=hero('Campus rides','Classroom sign-in is disabled.');return}
 setPoints(await (await request('/api/stops')).json());
 const tomorrow=new Date(Date.now()+86400000+19800000).toISOString().slice(0,10);
 const f=guestRoute||{a:publicStops[0],b:3,minute:480,day:tomorrow};
 app.innerHTML='<div class="planner"><form data-op="guest" class="planner-form">'+hero('Where to?','Find a shared ride to campus or back home.')+
 routeFields(f)+submit('Find a ride')+'</form>'+corridor()+'</div>'+
 '<section class="profiles" id="profiles"><h2>Choose a demo profile</h2><p>'+profileHint+'</p><div class="accounts">'+
 accounts.map(a=>'<button data-cmd="login" data-id="'+a.id+'"><span class="avatar" aria-hidden="true">'+esc(a.name[0])+'</span><span>'+esc(a.name)+'<small>'+esc(a.role)+(a.mod?' · Moderator':'')+'</small></span><span aria-hidden="true" class="arrow">→</span></button>').join('')+'</div></section>';
}
const communityName=role=>role==='Student'?'Students':role;
function genderField(selected='Any',forSearch=false){
 const options=['Any','Woman driver','Man driver',...(!forSearch&&home.user.woman?['Women-only ride']:[])];
 const womenOnly=forSearch&&selected==='Women-only ride';
 return '<label>'+(forSearch?'Driver preference':'Travel group')+'<select name="gender"'+(womenOnly?' disabled':'')+'>'+options.map(x=>'<option '+(x===selected?'selected':'')+'>'+x+'</option>').join('')+'</select></label>';
}
function womenOnlyField(selected){
 if(!home.user.woman)return '<p class="conditions">Women can enable women-only searches by updating their gender declaration in Account.</p>';
 return '<label class="women-only-filter"><input type="checkbox" name="womenOnly" aria-describedby="women-only-help" '+(selected?'checked':'')+'> '+t.womenOnly+'</label><small id="women-only-help">'+t.womenOnlyHelp+'</small>';
}
function audienceField(value='Any'){
 return '<label>Passenger preference<select name="audience">'+[['Any','Any gender'],['Woman','Women passengers only'],['Man','Men passengers only']].map(([v,label])=>'<option value="'+v+'" '+(value===v?'selected':'')+'>'+label+'</option>').join('')+'</select></label><small>Based on voluntary self-declaration. Unrestricted rides accept undisclosed members.</small>';
}
function stopOptions(ids,value){
 return ids.map(i=>'<option value="'+i+'" '+(i===value?'selected':'')+'>'+esc(corridorStops[i])+'</option>').join('');
}
function routeFields(f,withTime=true){
 const stop=(name,title)=>'<label class="stop stop-'+name+'"><span>'+title+ '</span><select aria-label="'+title+'" name="'+name+'">'+stopOptions(campusGates.includes(f[name])?campusGates:publicStops,f[name])+'</select></label>';
 return '<div class="stops">'+stop('a','Pickup landmark')+stop('b','Destination')+'<button class="swap" type="button" data-cmd="swap" aria-label="Swap pickup and destination">⇅</button></div>'+(withTime?'<div class="grid date-time"><label>Date<input type="date" name="day" required value="'+esc(f.day)+'"></label><label>Pickup time · IST<input name="time" type="time" required value="'+clock(f.minute)+'"></label></div>':'');
}
const defaults=()=>home.user.defaults;
function defaultQuery(){const commute=home.commute;const savedRoute=commute&&campusRoute(commute.a,commute.b);return {a:savedRoute?commute.a:publicStops[0],b:savedRoute?commute.b:3,day:commute?scheduledDates(home.tomorrow,1,commute.days)[0]:home.tomorrow,minute:commute?commute.minute:480,width:30,roles:[home.user.role],gender:defaults().gender||'Any'}}
function schedule(r){return '<strong>'+esc(home.stops[r.a])+' → '+esc(home.stops[r.b])+'</strong><p>'+esc(r.day)+' · '+clock(r.minute)+' IST</p>'}
const genderLabel=gender=>gender==='Woman'?'Female':gender==='Man'?'Male':'Gender undisclosed';
function passengerSeats(genders){
 return '<ul class="passenger-seats" aria-label="Passenger seats">'+genders.map((gender,i)=>{
   const state=gender===null?'available':gender==='Woman'?'female':gender==='Man'?'male':'undisclosed';
   const label=gender===null?'Available':genderLabel(gender)+' · Booked';
   return '<li class="seat seat-'+state+'"><strong>Seat '+(i+1)+'</strong><small>'+label+'</small></li>';
 }).join('')+'</ul>';
}
function rideCard(r,own){
 const f=own?r:{...r,a:query.a,b:query.b,minute:r.minute+minutesBetween(query.a,r.a)};
 const arrival=clock(f.minute+minutesBetween(f.a,f.b));
 const vehicle=r.vehicleType==='Car'||r.vehicleType==='Bike'?r.vehicleType:'Vehicle type unspecified';
 let audience='Mixed group permitted';
 if(r.audience==='Man')audience='Men passengers only';
 if(r.audience==='Woman')audience='Women passengers only';
 if(!own&&query.gender==='Women-only ride')audience='Women-only once your request is accepted';
 if(r.womenOnly)audience='Women-only ride';
 return '<article class="ride"><div class="ticket-top"><strong>'+esc(f.day)+' · IST · '+vehicle+'</strong><span class="chip">'+r.seats+(r.seats===1?' seat':' seats')+' available</span></div><div class="itinerary"><div><b>'+clock(f.minute)+'</b><span>'+esc(home.stops[f.a])+'</span></div><div><b>'+arrival+'</b><span>'+esc(home.stops[f.b])+'</span></div></div><div class="driver"><span class="avatar" aria-hidden="true">'+esc(r.driverName[0])+'</span><span><strong>'+esc(r.driverName)+'</strong><small>'+esc(r.driverRole)+' driver · '+genderLabel(r.driverGender)+'</small></span><b class="fare">'+(pilot?'Free pilot · You pay ₹0':'Demo ₹0')+'</b></div><p class="conditions">'+esc(communityName(r.driverRole))+' only · '+audience+'</p>'+
 passengerSeats(r.seatGenders)+
 '<p class="conditions">'+(!pilot?(r.estimate==null?'Reference fare pending':'Pilot estimate ₹'+r.estimate+' per passenger')+(r.estimate!=null?' · Verified: '+esc(r.verified||'Unknown'):'')+' · No charge':'')+'</p>'+
 (own&&r.ordinal?'<p>Completed trip #'+r.ordinal+' · '+r.completedPassengers+' completed seats · '+(r.ordinal<=5?'Platform fee ₹0'+(r.gross==null?'':' · Estimated driver share ₹'+r.gross):'Future fee undecided')+'</p>':'')+
 (own?(r.closed?'<b>Offer cancelled</b>':'<details><summary>Edit ride conditions</summary><form data-op="edit" data-id="'+r.id+'">'+audienceField(r.audience)+submit('Save ride conditions')+'</form></details>'+action('Cancel offer','close',r.id)):action('Request one seat','request',r.id,true))+'</article>';
}
function find(){
 const f=query;
 return '<div class="planner"><form data-op="search" class="planner-form">'+hero('Where to?','Find a shared ride to campus or back home. '+communityName(home.user.role)+' only.')+routeFields(f)+womenOnlyField(f.gender==='Women-only ride')+'<details><summary>Other preferences</summary>'+genderField(f.gender,true)+'<label>Time window in minutes (±)<input name="width" type="number" min="0" max="240" required value="'+f.width+'"></label></details>'+submit('Find matching rides')+'</form>'+corridor()+'</div><section class="results"><h2>Available rides</h2>'+(matches.length?matches.map(r=>rideCard(r,false)).join(''):'<article class="empty"><strong>No matching rides.</strong><p>Try another departure time with the same travel preferences.</p>'+action('Widen time window','widen')+'</article>')+'</section>';
}
function offer(){return '<div class="planner"><form data-op="offer" class="planner-form">'+hero(t.offer,'Share a spare seat with your campus community. '+communityName(home.user.role)+' only.')+routeFields(defaultQuery())+'<label>Schedule<select name="weeks"><option value="1">Once</option><option value="4">Repeat for 4 weeks</option></select></label>'+dayFields()+'<small>For repeats, choose weekdays or leave empty for the starting weekday.</small><div class="grid vehicle-fields"><label>Vehicle type<select name="vehicleType" required><option>Car</option><option>Bike</option></select></label><label>Seats available<input name="capacity" value="2" type="number" min="1" max="4" required></label></div>'+audienceField(defaults().audience||(defaults().women?'Woman':'Any'))+submit('Publish offer')+'</form>'+corridor()+'</div>'}
function tripStart(b){return Date.parse(b.day+'T00:00:00+05:30')+b.minute*60000}
function pickupPanel(b){
 if(b.status!=='Accepted')return '';
 if(b.boarded)return '<p>Passenger boarded</p>';
 if(!b.arrived)return b.mine?action('I’ve arrived at pickup','arrive',b.id):'<p>Awaiting driver arrival</p>';
 const until=Math.max(b.arrived,tripStart(b))+300000;
 return '<p>Driver at pickup · Suggested wait: 5 minutes</p><span data-wait="'+until+'"></span>'+
 (b.mine?'<div class="actions">'+action('Mark no-show','no-show',b.id)+'</div>':action('Confirm I boarded this vehicle','board',b.id,true));
}
function updateWait(){
 for(const label of document.querySelectorAll('[data-wait]')){
   const left=Math.max(0,Math.ceil((Number(label.dataset.wait)-Date.now())/1000));
   label.textContent=left?'Remaining '+Math.floor(left/60)+'m '+left%60+'s':'Suggested wait finished. Booking remains active.';
   const button=label.parentElement.querySelector('[data-cmd="no-show"]');if(button)button.disabled=left>0;
 }
}
setInterval(updateWait,1000);
function meetingDetails(b){
 const point=home.meetingPoints.find(p=>p.stop===b.a);
 return '<section class="meeting"><strong>Meet at '+esc(home.stops[b.a])+'</strong><p>'+esc(point?.instruction||'Exact meeting instruction pending.')+'</p>'+
   (home.support&&home.hours?'<p>Campus support · '+esc(home.support)+' · '+esc(home.hours)+'</p>':'')+'</section>';
}
function bookingCard(b){
 const buttons=b.status==='Pending'?(b.mine?action('Accept','accept',b.id,true)+action('Decline','decline',b.id):action('Withdraw request','withdraw',b.id)):b.status==='Accepted'?action('Cancel booking','cancel',b.id)+(b.mine&&b.boarded?action('Mark completed after arrival','complete',b.id):''):'';
 return '<article><div class="row"><h3>'+esc(b.other)+'</h3><span class="chip">'+esc(b.status)+'</span></div>'+schedule(b)+(b.status==='Accepted'?meetingDetails(b):'')+'<p>'+(pilot?'Free pilot · You pay ₹0':'Demo ₹0 · '+(b.estimate==null?'Reference fare pending':'Booking estimate ₹'+b.estimate))+'</p>'+(b.vehicle?'<p>Boarding vehicle · '+esc(b.vehicle)+'</p>':'')+pickupPanel(b)+'<div class="actions">'+buttons+'</div><details><summary>Feedback & safety</summary><form data-op="case" data-id="'+b.id+'"><label>Private message to moderator<textarea name="note" required maxlength="500"></textarea></label><div class="actions"><button value="feedback">Send feedback</button><button value="report">Report trip</button></div></form><p>Blocking cancels your active bookings together. You can leave without contacting the other person.</p>'+action('Block member','block',b.id)+'</details></article>';
}
function trips(){
 const upcoming=home.bookings.filter(b=>b.status==='Accepted'&&tripStart(b)+120*60000>Date.now()).sort((a,b)=>tripStart(a)-tripStart(b));
 const offers=home.offers.filter(r=>!r.closed&&tripStart(r)+minutesBetween(r.a,r.b)*60000>Date.now()).sort((a,b)=>tripStart(a)-tripStart(b));
 const first=upcoming[0],offer=offers[0];
 const showBooking=first&&(!offer||tripStart(first)<=tripStart(offer)||first.mine&&first.ride===offer.id);
 return hero(t.trips,'Your offers, seat requests and booking history.')+
 ((first||offer)?'<h2>Next trip</h2>'+(showBooking?bookingCard(first):rideCard(offer,true)):'')+
 '<h2>My offers</h2>'+(home.offers.filter(r=>showBooking||r!==offer).map(r=>rideCard(r,true)).join('')||'<p>No other offers.</p>')+
 '<h2>Bookings</h2>'+(home.bookings.filter(b=>!showBooking||b!==first).map(bookingCard).join('')||'<p>No other bookings.</p>');
}
function account(){
 const u=home.user,d=defaults();
 return hero(u.name+' · '+u.role,pilot?'Private pilot · Campus verification records':'Fictional adult member · Classroom verification records')+'<form class="panel" data-op="commute"><h2>My weekly commute</h2>'+routeFields(defaultQuery(),false)+dayFields(home.commute?.days||[])+'<label>Usual pickup time · IST<input name="time" type="time" required value="'+clock(home.commute?.minute??480)+'"></label>'+submit('Save weekly commute')+'</form><section class="panel"><h2>Verification</h2><p>Mailbox access · '+(u.mail?'Confirmed':'Pending')+'<br>Campus affiliation · '+(u.affiliation?'Verified '+esc(u.role):'Pending')+'<br>Adult eligibility · '+(u.adult?'18+ confirmed':'Pending')+'<br>Driver approval · '+esc(u.driver_until||'Not approved')+'<br>Vehicle approval · '+esc(u.vehicle_until||'Not approved')+'</p><p>Ride community · '+esc(communityName(u.role))+' only</p><form data-op="identity"><label>Gender declaration (optional)<select name="declaration" aria-describedby="declaration-help">'+['Undisclosed','Woman','Man'].map(x=>'<option '+(u.declaration===x?'selected':'')+'>'+x+'</option>').join('')+'</select></label><label class="tick"><input type="checkbox" name="shareGender" aria-describedby="declaration-help" '+(u.share_declaration?'checked ':'')+(u.declaration==='Undisclosed'?'disabled':'')+'> Share my gender on ride cards</label><p id="declaration-help">Your declaration is used for matching. When you share it, eligible members can see it beside your driver name or as a passenger seat status.</p>'+submit('Save declaration')+'</form><p>Completed driving trips: '+home.completedTrips+' · First five journeys have zero platform fee.</p>'+(!pilot&&!u.driver_until?action('Submit fictional records for review','onboard'):'')+'</section><form data-op="defaults" class="panel"><h2>Future trip defaults</h2>'+genderField(d.gender)+audienceField(d.audience||(d.women?'Woman':'Any'))+submit('Save defaults')+'</form><section class="panel"><h2>In-app notifications</h2>'+(home.notices.map(n=>'<p>'+esc(n.message)+'</p>').join('')||'No updates yet.')+'</section><p>Campus support · '+(home.support&&home.hours?esc(home.support)+' · '+esc(home.hours):(pilot?'Contact not configured':'Unstaffed demo'))+'</p>'+(pilot?'<form class="panel" data-op="privacy-request"><h2>Your data</h2><label>Request<select name="kind"><option>Access</option><option>Correction</option><option>Deletion</option></select></label><label>Details (optional)<textarea name="note" maxlength="500"></textarea></label>'+submit('Send private request')+'</form><p><a href="/">Member, driver and vehicle verification</a></p>':'')+action(pilot?'Sign out':'Switch demo account','logout');
}
function moderation(){return hero('Moderator desk','Private case queue and booking controls.')+'<p>Last seven days: '+cases.demand.matched+' of '+cases.demand.searches+' submitted searches found an eligible ride.</p><p>Requests '+cases.summary.requests+' · Completed '+cases.summary.completed+' · No-shows '+cases.summary.absent+' · Cancelled '+cases.summary.cancelled+'</p><section class="panel"><h2>Meeting instructions</h2><form data-op="meeting-point"><label>Stop or gate<select name="id">'+stopOptions([...points.map(p=>p.id),...campusGates],3)+'</select></label><label>Where to stand<input name="instruction" maxlength="180" required></label>'+submit('Save meeting instruction')+'</form></section><section class="panel"><h2>Public pickup points</h2><form data-op="add-stop"><label>Public landmark<input name="name" required maxlength="80"></label><label>Corridor (same name for intermediate stops)<input name="corridor" maxlength="60"></label><label>Estimated minutes to campus<input type="number" name="minutes" min="1" max="180" required></label>'+submit('Add pickup point')+'</form>'+points.map(p=>'<div class="row">'+esc(p.name)+action(p.enabled?'Close stop':'Reopen stop','stop-state',p.id)+'</div>').join('')+'</section><form class="panel" data-op="fare"><h2>One-way fare reference</h2><p>Enter a checked local fare for this direction. Demo estimates only.</p>'+routeFields(defaultQuery(),false)+'<label>Reference fare (₹)<input type="number" name="baseline" min="5" max="10000" required></label><label>Discount (₹)<input type="number" name="discount" value="5" min="5" max="10" required></label>'+submit('Save fare reference')+cases.fares.map(f=>'<p>'+esc(home.stops[f.a])+' → '+esc(home.stops[f.b])+': ₹'+f.baseline+' − ₹'+f.discount+' = ₹'+(f.baseline-f.discount)+' · Last verified: '+esc(f.verified||'Unknown')+'</p>').join('')+'</form><section class="panel">'+action(home.paused?'Resume bookings':'Pause bookings','pause')+'<h2>Members</h2>'+cases.members.map(m=>'<div class="row">'+esc(m.name)+action(m.suspended?'Restore account':'Suspend account','suspend',m.id)+action('Revoke driver approval','revoke-driver',m.id)+action('Revoke vehicle approval','revoke-vehicle',m.id)+'</div>').join('')+'</section><h2>Cases</h2>'+(cases.cases.map(c=>'<article><b>Case '+c.id+' · '+esc(c.kind)+'</b><p>Booking #'+c.booking+' · Member '+c.actor+' regarding '+c.subject+'</p><p>'+esc(c.note)+'</p>'+(c.resolved?'Resolved':(c.kind==='verification'?action('Approve fictional checks','verify',c.id):'')+action(c.kind==='On-trip assistance'?'Confirm safe conclusion':'Resolve case','resolve',c.id))+'</article>').join('')||'<p>Queue is clear.</p>')+'<details><summary>Audit trail</summary>'+cases.audit.map(a=>'<p>'+esc(a.at)+' UTC · Member '+a.actor+' · '+esc(a.action)+' · #'+a.object+'</p>').join('')+'</details>'}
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
 home=await api('home');setPoints(home.points);
 if(pilot&&!sessionStorage.getItem('screen')&&home.bookings.some(b=>b.status==='Accepted'&&tripStart(b)+7200000>Date.now()))view='trips';
 if(!query){
   const saved=sessionStorage.getItem('find-'+home.user.id);
   query=saved?JSON.parse(saved):defaultQuery();
   if(!campusRoute(query.a,query.b)||query.day<new Date(Date.now()+19800000).toISOString().slice(0,10))query=defaultQuery();
 }
 if(!campusRoute(query.a,query.b)||query.day<new Date(Date.now()+19800000).toISOString().slice(0,10))query=defaultQuery();
 query.roles=[home.user.role];
 if(!home.user.woman&&query.gender==='Women-only ride')query.gender='Any';
 sessionStorage.setItem('find-'+home.user.id,JSON.stringify(query));
 if(view==='find')matches=publicStops.length?await api('search',query):[];
 if(view==='cases')cases=await api('cases');
 sessionStorage.setItem('screen',view);
 const todayIST=new Date(Date.now()+19800000).toISOString().slice(0,10);
 const canOffer=pilot?home.user.driver_until>=todayIST&&home.user.vehicle_until>=todayIST:home.user.driver_until;
 const pages=['find',...(canOffer?['offer']:[]),'trips','account',...(home.user.mod?['cases']:[])];if(!pages.includes(view))view='find';
 app.innerHTML='<div class="navrow"><nav aria-label="Main">'+pages.map(navButton).join('')+'</nav><small>'+esc(home.user.name)+' · '+esc(home.user.role)+'</small></div>'+(home.paused?'<p class="banner">New bookings paused. You can still view and cancel trips.</p>':'')+({find,offer,trips,account,cases:moderation}[view])();updateWait();
}
async function work(fn){
 if(busy)return;busy=true;msg('Loading…');try{const result=await fn();msg(result||'')}catch(e){msg(navigator.onLine?e.message:'Offline. Reconnect and refresh.')}finally{busy=false}
}
const womenOnlyUpdate='Find matching rides to apply your women-only preference.';
function womenOnlyChanged(){
 return (app.querySelector('[name="womenOnly"]')?.checked??false)!==(query.gender==='Women-only ride');
}
app.addEventListener('click',e=>{
 const btn=e.target.closest('[data-cmd]');if(!btn)return;
 const cmd=btn.dataset.cmd,id=Number(btn.dataset.id);
 if(cmd==='swap'){
   const form=btn.closest('form'),a=form.elements.a,b=form.elements.b;
   const previous=Number(a.value),next=Number(b.value);
   a.innerHTML=stopOptions(campusGates.includes(next)?campusGates:publicStops,next);
   form.dataset.changed='true';b.innerHTML=stopOptions(campusGates.includes(previous)?campusGates:publicStops,previous);return;
 }
 if(cmd==='point'){
   const form=btn.closest('.planner').querySelector('form');
   const target=campusGates.includes(Number(form.elements.a.value))===campusGates.includes(id)?form.elements.a:form.elements.b;
   form.dataset.changed='true';target.value=String(id);msg(target.closest('label').querySelector('span').textContent+' · '+corridorStops[id]);return;
 }
 work(async()=>{
   if(cmd==='widen'){query={...query,width:Math.min(240,query.width+30)};await refresh();return 'Time window: ±'+query.width+' minutes.'}
   if(cmd==='login'){
     const planner=app.querySelector('form[data-op="guest"]');
     if(planner){
       if(!planner.reportValidity())return;
       const fields=planner.elements;
       if(fields.a.value===fields.b.value)throw Error('Choose two different stops.');
       if(guestRoute||planner.dataset.changed)guestRoute={a:Number(fields.a.value),b:Number(fields.b.value),day:fields.day.value,minute:mins(fields.time.value)};
     }
     await api(cmd,{id});view='find';query=null;if(guestRoute){home=await api('home');query={...defaultQuery(),...guestRoute};guestRoute=null}window.scrollTo(0,0)}
   else if(cmd==='logout'){await api(cmd);sessionStorage.clear();home=null;await chooser();return}
   else if(cmd==='nav'){view=btn.dataset.view;window.scrollTo(0,0)}
   else if(cmd==='request'){
     if(womenOnlyChanged())throw Error(womenOnlyUpdate);
     try{await api(cmd,{...query,id})}catch(error){if(home)await refresh().catch(()=>{});throw error}
     view='trips';
   }
   else{
     if(['close','cancel','block','suspend','revoke-driver','revoke-vehicle','no-show','stop-state'].includes(cmd)&&!confirm(btn.textContent+'?'))return;
     const value=cmd==='stop-state'?!points.find(p=>p.id===id).enabled:cmd==='pause'?!home.paused:cmd==='suspend'?!cases.members.find(m=>m.id===id).suspended:undefined;
     await api(cmd,{id,value,safeConclusion:cmd==='resolve'&&cases?.cases.find(c=>c.id===id)?.kind==='On-trip assistance'&&confirm('Have you contacted the participants and confirmed a safe conclusion?')});
   }
   await refresh();return ['nav','login'].includes(cmd)?'':'Updated.';
 });
});
app.addEventListener('change',e=>{
 const field=e.target,form=field.closest('form');
 if(!form)return;
 form.dataset.changed='true';
 if(field.name==='womenOnly'){
   form.elements.gender.disabled=field.checked;
   const changed=womenOnlyChanged();
   for(const button of app.querySelectorAll('[data-cmd="request"],[data-cmd="widen"]'))button.disabled=changed;
   if(changed||status.textContent===womenOnlyUpdate)msg(changed?womenOnlyUpdate:'');
 }
 if(field.name==='declaration'){
   const share=form.elements.shareGender;
   share.disabled=field.value==='Undisclosed';
   if(share.disabled)share.checked=false;
 }
 if(field.name==='vehicleType'){
   const capacity=form.elements.capacity,isBike=field.value==='Bike';
   capacity.max=isBike?'1':'4';
   if(isBike)capacity.value='1';
 }
});
setInterval(async()=>{
 if(view!=='trips'||!home||busy||document.hidden||app.querySelector('details[open]'))return;
 const owner=home.user.id,previous=home;
 try{
   const next=await api('home');
   if(busy||view!=='trips'||home!==previous||next.user.id!==owner||JSON.stringify(next.bookings)===JSON.stringify(previous.bookings))return;
   await refresh();
 }catch{/* The next refresh retries after connectivity returns. */}
},10000);
app.addEventListener('submit',e=>{
 e.preventDefault();const form=e.target,f=new FormData(form),op=form.dataset.op;
 work(async()=>{
  const v=Object.fromEntries(f);v.id=Number(form.dataset.id||f.get('id')||0);
  for(const name of ['a','b','width','capacity','baseline','discount','weeks','minutes'])if(name in v)v[name]=Number(v[name]);
  if(op==='commute'||(op==='offer'&&v.weeks>1&&f.has('days')))v.days=f.getAll('days').map(Number);
  if(v.time)v.minute=mins(v.time);
  v.gender=f.has('womenOnly')?'Women-only ride':v.gender||'Any';
  delete v.womenOnly;
  if(op==='identity')v.shareGender=f.has('shareGender');
  if(op==='guest'){
    if(v.a===v.b)throw Error('Choose two different stops.');
    guestRoute={a:v.a,b:v.b,day:v.day,minute:v.minute};
    const first=app.querySelector('[data-cmd="login"]');first.focus();
    document.querySelector('#profiles').scrollIntoView({block:'center'});
    return 'Choose a demo profile to see eligible rides.';
  }
  if(op==='search'){v.roles=[home.user.role];await api('search',{...v,submitted:true});query=v}
  else{await api(op==='case'?e.submitter.value:op,v);if(op==='offer')view='trips';if(op==='defaults'||op==='commute'){query=null;sessionStorage.removeItem('find-'+home.user.id)}}
  await refresh();return op==='search'?'Search updated.':'Saved.';
 });
});
window.addEventListener('offline',()=>msg('Offline. Reconnect and refresh.'));
view=sessionStorage.getItem('screen')||'find';
(async()=>{try{await refresh()}catch(e){if(home||!document.querySelector('[data-cmd="login"]'))msg(e.message)}})();
