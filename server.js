// Neon Karaoke: inspired by https://github.com/Tonwalter888/WaterMusic
const http=require('http'),fs=require('fs'),path=require('path'),crypto=require('crypto');
const rooms=new Map(), page=fs.readFileSync(path.join(__dirname,'public/index.html'));
const fail=(msg,code=400)=>{throw Object.assign(new Error(msg),{code})};
const hash=(s,salt)=>crypto.scryptSync(s,salt,32);
const view=r=>JSON.stringify({code:r.code,now:r.now,queue:r.queue,paused:r.paused,locked:r.locked,limit:r.limit});
const push=r=>{r.seen=Date.now();for(const c of r.clients)c.write(`data: ${view(r)}\n\n`)};
const advance=r=>{r.now=r.queue.shift()||null;r.paused=false};

function videoId(text){
  try{
    const u=new URL((String(text).match(/https?:\/\/\S+/)||[])[0]);
    const h=u.hostname.replace(/^(www|m|music)\./,'');
    let id=null;
    if(h==='youtu.be')id=u.pathname.slice(1);
    else if(h==='youtube.com')id=u.searchParams.get('v')||(u.pathname.match(/^\/(shorts|live|embed)\/([^/]+)/)||[])[2];
    return /^[\w-]{11}$/.test(id||'')?id:null;
  }catch{return null}
}
async function title(id){ // public oEmbed, no Data API key
  let res;
  try{res=await fetch('https://www.youtube.com/oembed?format=json&url='+encodeURIComponent('https://youtu.be/'+id),{signal:AbortSignal.timeout(5000)})}
  catch{return 'เพลง YouTube '+id}
  if([400,401,403,404].includes(res.status))fail('คลิปนี้ไม่มีอยู่ เป็นส่วนตัว หรือไม่อนุญาตให้เล่นบนเว็บอื่น');
  return res.ok?(await res.json()).title:'เพลง YouTube '+id;
}
async function api(action,b){
  if(action==='create'){
    if(String(b.password||'').length<4)fail('รหัสผู้ดูแลต้องมีอย่างน้อย 4 ตัว');
    if(rooms.size>=200)fail('ห้องเต็ม ลองใหม่ภายหลัง');
    let code;do{code=crypto.randomBytes(3).toString('hex').toUpperCase()}while(rooms.has(code));
    const salt=crypto.randomBytes(16),token=crypto.randomBytes(24).toString('hex');
    rooms.set(code,{code,salt,pw:hash(String(b.password),salt),token,now:null,queue:[],paused:false,locked:false,limit:0,clients:new Set(),fails:0,until:0,seen:Date.now()});
    return {code,token};
  }
  const r=rooms.get(String(b.room||'').toUpperCase());
  if(!r)fail('ไม่พบห้องนี้ อาจถูกปิดไปแล้ว',404);
  if(action==='login'){
    if(Date.now()<r.until)fail('ลองผิดหลายครั้ง รอ 1 นาที',429);
    if(!crypto.timingSafeEqual(hash(String(b.password||''),r.salt),r.pw)){
      if(++r.fails>=5){r.fails=0;r.until=Date.now()+60000}
      fail('รหัสผู้ดูแลไม่ถูกต้อง',403);
    }
    r.fails=0;return {code:r.code,token:r.token};
  }
  const admin=b.token===r.token, user=String(b.user||'').slice(0,40);
  if(action==='add'){
    const id=videoId(b.url);if(!id)fail('ไม่ใช่ลิงก์ YouTube ที่รองรับ');
    const check=()=>{
      if(r.locked&&!admin)fail('ตอนนี้ผู้ดูแลปิดรับเพลง');
      if(r.queue.length>=100)fail('คิวเต็มแล้ว');
      if(r.limit&&!admin&&r.queue.filter(s=>s.user===user).length>=r.limit)fail(`รอคิวได้คนละ ${r.limit} เพลง`);
    };
    check();const t=await title(id);check();
    r.queue.push({key:crypto.randomUUID(),id,title:t,name:String(b.name||'เพื่อน').slice(0,24),user});
    if(!r.now)advance(r);
  }else if(action==='remove'){
    const s=r.queue.find(s=>s.key===b.key);
    if(s&&!admin&&s.user!==user)fail('ลบได้เฉพาะเพลงของตัวเอง',403);
    r.queue=r.queue.filter(x=>x!==s);
  }else{
    if(!admin)fail('เฉพาะผู้ดูแลเท่านั้น',403);
    if(action==='next'){if(r.now&&r.now.key===b.key)advance(r)}
    else if(action==='top'){const s=r.queue.find(s=>s.key===b.key);if(s)r.queue=[s,...r.queue.filter(x=>x!==s)]}
    else if(action==='pause')r.paused=!r.paused;
    else if(action==='lock')r.locked=!r.locked;
    else if(action==='limit')r.limit=Math.max(0,Math.min(20,parseInt(b.value)||0));
    else if(action==='clear')r.queue=[];
    else if(action==='close'){for(const c of r.clients){c.end('event: closed\ndata: 1\n\n')}rooms.delete(r.code);return {}}
    else fail('ไม่รู้จักคำสั่ง',404);
  }
  push(r);return {};
}
const server=http.createServer((req,res)=>{
  const u=new URL(req.url,'http://x');
  const send=(code,obj)=>{res.writeHead(code,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(obj))};
  if(u.pathname==='/events'){
    const r=rooms.get(u.searchParams.get('room'));
    res.writeHead(200,{'Content-Type':'text/event-stream','Cache-Control':'no-cache','X-Accel-Buffering':'no'});
    if(!r)return res.end('event: closed\ndata: 1\n\n');
    r.clients.add(res);res.write(`data: ${view(r)}\n\n`);
    return req.on('close',()=>r.clients.delete(res));
  }
  if(req.method==='POST'&&u.pathname.startsWith('/api/')){
    let body='';
    req.on('data',d=>{body+=d;if(body.length>4096)req.destroy()});
    return req.on('end',async()=>{
      try{send(200,await api(u.pathname.slice(5),JSON.parse(body||'{}')))}
      catch(e){send(typeof e.code==='number'?e.code:400,{error:e.message})}
    });
  }
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end(page);
});
setInterval(()=>{for(const [k,r] of rooms){for(const c of r.clients)c.write(': ping\n\n');if(!r.clients.size&&Date.now()-r.seen>6*36e5)rooms.delete(k)}},20000);
server.listen(process.env.PORT||3000,()=>console.log('Neon Karaoke on port '+(process.env.PORT||3000)));
