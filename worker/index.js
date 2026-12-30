const cors=(o,e)=>({"Access-Control-Allow-Origin":o===e.ALLOWED_ORIGIN?o:"null","Access-Control-Allow-Methods":"GET,POST,PUT,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization,X-Bootstrap-Token","Access-Control-Max-Age":"86400","Vary":"Origin"});
const out=(x,s=200,h={})=>new Response(JSON.stringify(x),{status:s,headers:{"Content-Type":"application/json",...h}});
const clean=(x,n=160)=>typeof x==="string"?x.trim().slice(0,n):"";
const uid=()=>crypto.randomUUID();
const enc=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
async function pw(p,s){let k=await crypto.subtle.importKey("raw",new TextEncoder().encode(p),"PBKDF2",false,["deriveBits"]);return enc(await crypto.subtle.deriveBits({name:"PBKDF2",salt:s,iterations:100000,hash:"SHA-256"},k,256))}
async function hash(p){let s=crypto.getRandomValues(new Uint8Array(16));return "pbkdf2$"+enc(s)+"$"+await pw(p,s)}
async function check(p,v){try{let a=v.split("$"),s=Uint8Array.from(atob(a[1].replace(/-/g,"+").replace(/_/g,"/")+"=="),c=>c.charCodeAt(0));return await pw(p,s)===a[2]}catch{return false}}
async function th(t){return enc(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t)))}
async function audit(e,u,a,t,x,d,ip){await e.DB.prepare("INSERT INTO audit_logs(id,actor_user_id,action,entity_type,entity_id,after_json,ip_address) VALUES(?,?,?,?,?,?,?)").bind(uid(),u?.id||null,a,t,x||null,d?JSON.stringify(d):null,ip||null).run()}
async function auth(r,e){let t=(r.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(!t)return null;return e.DB.prepare("SELECT u.id,u.name,u.email,u.role FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.is_active=1").bind(await th(t),new Date().toISOString()).first()}
export default {async fetch(req,env){let origin=req.headers.get("Origin")||"",h=cors(origin,env);if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(origin&&origin!==env.ALLOWED_ORIGIN)return out({error:"Origin not allowed"},403,h);let url=new URL(req.url),p=url.pathname,ip=req.headers.get("CF-Connecting-IP")||"";try{
if(p==="/api/health")return out({ok:true},200,h);
if(p==="/api/setup"&&req.method==="POST"){if(!env.BOOTSTRAP_TOKEN||req.headers.get("X-Bootstrap-Token")!==env.BOOTSTRAP_TOKEN)return out({error:"Unauthorized"},401,h);let c=await env.DB.prepare("SELECT COUNT(*) n FROM users").first();if(c.n)return out({error:"Setup already completed"},409,h);let b=await req.json(),name=clean(b.name,100),email=clean(b.email,190).toLowerCase(),password=String(b.password||"");if(name.length<2||!/^\S+@\S+\.\S+$/.test(email)||password.length<12)return out({error:"Enter a valid name, email and password of at least 12 characters"},400,h);let id=uid();await env.DB.prepare("INSERT INTO users(id,name,email,password_hash) VALUES(?,?,?,?)").bind(id,name,email,await hash(password)).run();await audit(env,{id},"CREATE","user",id,{email},ip);return out({ok:true,message:"Admin created; delete BOOTSTRAP_TOKEN now"},201,h)}
if(p==="/api/login"&&req.method==="POST"){let b=await req.json(),email=clean(b.email,190).toLowerCase(),password=String(b.password||""),u=await env.DB.prepare("SELECT id,name,email,role,password_hash FROM users WHERE email=? AND is_active=1").bind(email).first();if(!u||!await check(password,u.password_hash))return out({error:"Invalid email or password"},401,h);let t=enc(crypto.getRandomValues(new Uint8Array(32))),ex=new Date(Date.now()+28800000).toISOString();await env.DB.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").bind(uid(),u.id,await th(t),ex).run();return out({token:t,user:{id:u.id,name:u.name,email:u.email,role:u.role},expiresAt:ex},200,h)}
let u=await auth(req,env);if(!u)return out({error:"Authentication required"},401,h);
if(p==="/api/logout"&&req.method==="POST"){let t=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await th(t)).run();return out({ok:true},200,h)}
if(u.role!=="MAIN_ADMIN")return out({error:"Access denied"},403,h);
if(p==="/api/dashboard"&&req.method==="GET"){let stats=await env.DB.prepare("SELECT COUNT(*) totalChurches,COALESCE(SUM(is_active),0) activeChurches,COUNT(*)-COALESCE(SUM(is_active),0) inactiveChurches FROM churches").first(),a=await env.DB.prepare("SELECT action,entity_type,created_at FROM audit_logs ORDER BY created_at DESC LIMIT 8").all();return out({stats,recentActivity:a.results},200,h)}
if(p==="/api/churches"&&req.method==="GET"){let q=clean(url.searchParams.get("q"),100),s=url.searchParams.get("status"),sql="SELECT id,name,code,email,phone,city,state,country,is_active,created_at FROM churches WHERE (name LIKE ? OR code LIKE ? OR city LIKE ?)",args=["%"+q+"%","%"+q+"%","%"+q+"%"];if(s==="active"||s==="inactive"){sql+=" AND is_active=?";args.push(s==="active"?1:0)}sql+=" ORDER BY name COLLATE NOCASE LIMIT 250";let r=await env.DB.prepare(sql).bind(...args).all();return out({churches:r.results},200,h)}
if(p==="/api/churches"&&req.method==="POST"){let b=await req.json(),name=clean(b.name,120),code=clean(b.code,24).toUpperCase();if(name.length<2||!/^[A-Z0-9_-]{2,24}$/.test(code))return out({error:"Enter a church name and unique code (2–24 letters/numbers)"},400,h);let id=uid();try{await env.DB.prepare("INSERT INTO churches(id,name,code,email,phone,city,state,country,is_active,created_by,updated_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(id,name,code,clean(b.email,190)||null,clean(b.phone,40)||null,clean(b.city,100)||null,clean(b.state,100)||null,clean(b.country,80)||"India",b.is_active===false?0:1,u.id,u.id).run()}catch{return out({error:"Could not create church; its code may already exist"},409,h)}await audit(env,u,"CREATE","church",id,{name,code},ip);return out({ok:true,id},201,h)}
let m=p.match(/^\/api\/churches\/([0-9a-f-]+)$/i);if(m&&req.method==="PUT"){let b=await req.json(),name=clean(b.name,120),code=clean(b.code,24).toUpperCase();if(name.length<2||!/^[A-Z0-9_-]{2,24}$/.test(code))return out({error:"Enter a valid name and code"},400,h);try{let r=await env.DB.prepare("UPDATE churches SET name=?,code=?,email=?,phone=?,city=?,state=?,country=?,is_active=?,updated_by=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(name,code,clean(b.email,190)||null,clean(b.phone,40)||null,clean(b.city,100)||null,clean(b.state,100)||null,clean(b.country,80)||"India",b.is_active===false?0:1,u.id,m[1]).run();if(!r.meta.changes)return out({error:"Church not found"},404,h)}catch{return out({error:"Could not update church; its code may already exist"},409,h)}await audit(env,u,"UPDATE","church",m[1],{name,code},ip);return out({ok:true},200,h)}

const moduleDefs={
members:{table:"members",fields:["church_id","member_code","name","email","phone","gender","date_of_birth","address","city","status","joined_at"]},
groups:{table:"groups_data",fields:["church_id","name","description","leader_member_id","meeting_day","meeting_time","is_active"]},
attendance:{table:"attendance_sessions",fields:["church_id","title","session_date","service_name"]},
events:{table:"events",fields:["church_id","title","description","start_at","end_at","venue","status"]},
songs:{table:"songs",fields:["church_id","title","language","lyrics","audio_url","video_url","status"]},
verses:{table:"daily_verses",fields:["church_id","verse_date","reference","text","language","status"]},
quizzes:{table:"quizzes",fields:["church_id","title","description","status","starts_at","ends_at"]},
finance:{table:"finance_entries",fields:["church_id","entry_type","category","amount_minor","currency","entry_date","description"]},
notifications:{table:"notification_requests",fields:["church_id","title","message","audience"]},
approvals:{table:"approvals",fields:["church_id","request_type","request_id","review_note"]},
transfers:{table:"member_transfers",fields:["member_id","from_church_id","to_church_id","reason"]},
assignments:{table:"admin_assignments",fields:["user_id","church_id","module_key","can_view","can_create","can_edit","can_delete"]}
};
let mm=p.match(/^\\/api\\/modules\\/([a-z]+)$/);
if(mm&&moduleDefs[mm[1]]){
 const def=moduleDefs[mm[1]];
 if(req.method==="GET"){
  let rows=await env.DB.prepare("SELECT * FROM "+def.table+" ORDER BY created_at DESC LIMIT 200").all();
  return out({items:rows.results},200,h);
 }
 if(req.method==="POST"){
  let b=await req.json(),keys=def.fields.filter(k=>Object.prototype.hasOwnProperty.call(b,k));
  if(!keys.length)return out({error:"Enter module data"},400,h);
  if(["members","groups","attendance","events","finance"].includes(mm[1])&&!b.church_id)return out({error:"Select a church"},400,h);
  let id=uid(),cols=["id",...keys],vals=[id,...keys.map(k=>b[k]=== ""?null:b[k])];
  if(mm[1]==="attendance") {cols.push("created_by");vals.push(u.id)}
  if(mm[1]==="events"||mm[1]==="finance"){cols.push("created_by");vals.push(u.id)}
  let sql="INSERT INTO "+def.table+"("+cols.join(",")+") VALUES("+cols.map(()=>"?").join(",")+")";
  try{await env.DB.prepare(sql).bind(...vals).run()}catch(err){return out({error:"Could not save this record. Check required fields and linked records."},400,h)}
  await audit(env,u,"CREATE",mm[1],id,{module:mm[1]},ip);
  return out({ok:true,id},201,h);
 }
}
return out({error:"Not found"},404,h)}catch(err){console.error("Worker request failed",{path:p,method:req.method,error:err?.message||String(err)});return out({error:"Server error"},500,h)}}};