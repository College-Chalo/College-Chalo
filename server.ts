import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {database,service,check} from './rides.ts';
import {pilotService} from './pilot.ts';
const pilot=process.env.APP_ENV==='pilot';
const demo=(process.env.APP_ENV??'demo')==='demo'&&process.env.NODE_ENV!=='production';
const publicOrigin=pilot&&process.env.PILOT_ORIGIN?new URL(process.env.PILOT_ORIGIN):null;
if(publicOrigin && (publicOrigin.protocol!=='https:' || publicOrigin.origin!==process.env.PILOT_ORIGIN))throw Error('PILOT_ORIGIN must be an HTTPS origin.');
if(pilot && (process.env.NODE_ENV==='production'&&!publicOrigin || publicOrigin&&process.env.PILOT_TEST_MAILBOX))throw Error('Use HTTPS and real mail delivery for a hosted pilot.');
const db=database(process.env.DB_PATH||(pilot?'data/pilot.sqlite':'data/college.sqlite'),demo,pilot);
const auth=pilot?pilotService(db):null;
if(auth){
  let running=false;
  setInterval(async()=>{
    if(running)return;
    running=true;
    try{expirePending();await auth.alerts.drain();}catch{console.error('Pilot notification worker unavailable.');}
    finally{running=false;}
  },5000).unref();
}
const cookieName=pilot?(publicOrigin?'__Host-pilot_sid':'pilot_sid'):'sid';
const attributes='; Path=/; HttpOnly; SameSite=Strict'+(publicOrigin?'; Secure':'');
const {act,pickups,expirePending}=service(db);
const port=Number(process.env.PORT||3030);
const host='127.0.0.1';
const digest=(s:string)=>createHash('sha256').update(s).digest('hex');
const attempts=new Map<string,{count:number,end:number}>();
const files=new Set(['index.html','style.css','app.js','en.js','transport.js','routes.js','symbol.svg','wordmark.svg','mono.svg','favicon.svg','corridor.svg']);
createServer(async(req,res)=>{
  const send=(code:number,data:unknown)=>{res.writeHead(code,{'Content-Type':'application/json'});res.end(JSON.stringify(data))};
  res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
  res.setHeader('Content-Security-Policy',"default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
  res.setHeader('Referrer-Policy','no-referrer');
  try{
    check(['localhost:'+port,host+':'+port,publicOrigin?.host].includes(req.headers.host||''),'Local access only.');
    const path=req.url||'/';
    if(pilot&&req.method==='GET'&&path==='/healthz'){
      db.prepare('SELECT 1 FROM setting').get();send(200,{ok:true});return;
    }
    if(req.method==='GET'&&!path.startsWith('/api/')){
      const file=path==='/'?(pilot?'pilot.html':'index.html'):pilot&&path==='/rides'?'index.html':path.slice(1);
      if(!files.has(file)&&!(pilot&&['pilot.html','pilot.js'].includes(file))){send(404,{});return}
      const type=file.split('.').pop()!;
      res.setHeader('Content-Type',({html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',svg:'image/svg+xml'} as Record<string,string>)[type]);
      const content=await readFile(new URL('./static/'+file,import.meta.url));
      if(pilot&&file==='index.html')res.end(content.toString().replace('<body>','<body data-pilot>').replace('Classroom demo','Private pilot'));
      else res.end(content);
      return;
    }
    if(!demo&&!pilot){send(403,{error:'Classroom sign-in is disabled.'});return}
    if(req.method==='GET'&&path==='/api/stops'){send(200,pickups());return}
    if(demo&&req.method==='GET'&&path==='/api/accounts'){
      send(200,db.prepare('SELECT id,name,role,mod FROM member ORDER BY id').all());return;
    }
    check(req.method==='POST'&&path.startsWith('/api/')&&req.headers['content-type']==='application/json');
    if(req.headers.origin)check(req.headers.origin===(publicOrigin?.origin||'http://'+req.headers.host));
    const op=path.slice(5);
    let body='';for await(const chunk of req){body+=chunk.toString();check(body.length<8192)}
    const v=JSON.parse(body||'{}'),raw=(req.headers.cookie||'').match(new RegExp('(?:^|; *)'+cookieName+'=([a-f0-9]{64})(?:;|$)'))?.[1]||'';
    const authOp=['login','pilot-send','pilot-redeem'].includes(op);
    const sessionKey=raw&&db.prepare('SELECT member FROM session WHERE hash=? AND expires>?').get(digest(raw),Date.now());
    const key=authOp?'auth:'+digest(String(v.email??v.id??'').trim().toLowerCase()):'api:'+String(sessionKey?.member??'guest');
    const now=Date.now();
    if(attempts.size>=5000)for(const [k,entry] of attempts)if(entry.end<=now)attempts.delete(k);
    const rate=attempts.get(key);
    if(!rate&&attempts.size>=5000){send(429,{error:'Please try again in a minute.'});return}
    if(!rate||rate.end<=now)attempts.set(key,{count:1,end:now+60000});
    else if(++rate.count>(authOp?20:120)){send(429,{error:'Please try again in a minute.'});return}
    if(auth&&op==='pilot-send'){await auth.sendCode(v.email);send(200,{});return}
    if(auth&&['accounts','login','onboard','verify'].includes(op)){send(403,{error:'Use pilot verification.'});return}
    if((demo&&op==='login')||(auth&&op==='pilot-redeem')){
      const id=auth?auth.redeem(v.email,v.code):v.id;
      check(Number.isInteger(id)&&db.prepare('SELECT id FROM member WHERE id=?').get(id));
      const token=randomBytes(32).toString('hex');
      db.prepare('DELETE FROM session WHERE hash=? OR expires<?').run(digest(raw),Date.now());
      db.prepare('INSERT INTO session VALUES(?,?,?)').run(digest(token),id,Date.now()+8*3600000);
      res.setHeader('Set-Cookie',cookieName+'='+token+attributes+'; Max-Age=28800');send(200,{ok:true});return;
    }
    const session=db.prepare('SELECT member FROM session WHERE hash=? AND expires>?').get(digest(raw),Date.now());
    if(!session){send(401,{error:pilot?'Sign in with your campus email.':'Choose a demo account to continue.'});return}
    if(op==='logout'){
      db.prepare('DELETE FROM session WHERE hash=?').run(digest(raw));
      res.setHeader('Set-Cookie',cookieName+'='+attributes+'; Max-Age=0');send(200,{});return;
    }
    if(auth){
      const member=Number(session.member);
      if(op.startsWith('pilot-')){send(200,auth.handle(member,op,v));return}
      const identity=auth.identity(member);
      if(!identity?.affiliation||identity.suspended){send(403,{error:'Campus role approval required.'});return}
    }
    send(200,act(Number(session.member),op,v));
  }catch(e){const message=(e as Error).message;send(message==='Access unavailable.'?403:400,{error:/^(This match|Check the|Choose |An accepted|Access unavailable|Write |Local access)/.test(message)?message:'This action is unavailable. Refresh and try again.'})}
}).listen(port,host,()=>console.log('College - Chalo at http://'+host+':'+port));
