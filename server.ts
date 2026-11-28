import {createServer} from 'node:http';
import {createHash,randomBytes} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {database,service,check} from './rides.ts';
const demo=(process.env.APP_ENV??'demo')==='demo'&&process.env.NODE_ENV!=='production';
const db=database(process.env.DB_PATH||'data/college.sqlite',demo);
const {act,pickups}=service(db);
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
    check(['localhost:'+port,host+':'+port].includes(req.headers.host||''),'Local access only.');
    const path=req.url||'/';
    if(req.method==='GET'&&!path.startsWith('/api/')){
      const file=path==='/'?'index.html':path.slice(1);
      if(!files.has(file)){send(404,{});return}
      const type=file.split('.').pop()!;
      res.setHeader('Content-Type',({html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',svg:'image/svg+xml'} as Record<string,string>)[type]);
      res.end(await readFile(new URL('./static/'+file,import.meta.url)));return;
    }
    if(!demo){send(403,{error:'Classroom sign-in is disabled.'});return}
    if(req.method==='GET'&&path==='/api/stops'){send(200,pickups());return}
    if(req.method==='GET'&&path==='/api/accounts'){
      send(200,db.prepare('SELECT id,name,role,mod FROM member ORDER BY id').all());return;
    }
    check(req.method==='POST'&&path.startsWith('/api/')&&req.headers['content-type']==='application/json');
    if(req.headers.origin)check(req.headers.origin==='http://'+req.headers.host);
    const op=path.slice(5),key=op==='login'?'login':'api';
    const rate=attempts.get(key);
    if(!rate||rate.end<Date.now())attempts.set(key,{count:1,end:Date.now()+60000});
    else if(++rate.count>(key==='login'?40:600)){send(429,{error:'Please try again in a minute.'});return}
    let body='';for await(const chunk of req){body+=chunk.toString();check(body.length<8192)}
    const v=JSON.parse(body||'{}'),raw=(req.headers.cookie||'').match(/(?:^|; )sid=([a-f0-9]{64})(?:;|$)/)?.[1]||'';
    if(op==='login'){
      check(Number.isInteger(v.id)&&db.prepare('SELECT id FROM member WHERE id=?').get(v.id));
      const token=randomBytes(32).toString('hex');
      db.prepare('DELETE FROM session WHERE hash=? OR expires<?').run(digest(raw),Date.now());
      db.prepare('INSERT INTO session VALUES(?,?,?)').run(digest(token),v.id,Date.now()+8*3600000);
      res.setHeader('Set-Cookie','sid='+token+'; Path=/; HttpOnly; SameSite=Strict; Max-Age=28800');send(200,{ok:true});return;
    }
    const session=db.prepare('SELECT member FROM session WHERE hash=? AND expires>?').get(digest(raw),Date.now());
    if(!session){send(401,{error:'Choose a demo account to continue.'});return}
    if(op==='logout'){
      db.prepare('DELETE FROM session WHERE hash=?').run(digest(raw));
      res.setHeader('Set-Cookie','sid=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0');send(200,{});return;
    }
    send(200,act(Number(session.member),op,v));
  }catch(e){const message=(e as Error).message;send(400,{error:/^(This match|Check the|Choose |An accepted|Access unavailable|Write |Local access)/.test(message)?message:'This action is unavailable. Refresh and try again.'})}
}).listen(port,host,()=>console.log('College - Chalo at http://'+host+':'+port));
