const allowedOrigins=e=>new Set(["https://ziontechnyp.github.io",e.ALLOWED_ORIGIN,"https://localhost","capacitor://localhost",...String(e.ALLOWED_ORIGINS||"").split(","),...String(e.USER_APP_ORIGIN||"").split(",")].map(x=>String(x||"").trim()).filter(Boolean));
const cors=(o,e)=>({"Access-Control-Allow-Origin":allowedOrigins(e).has(o)?o:"null","Access-Control-Allow-Methods":"GET,POST,PUT,PATCH,OPTIONS","Access-Control-Allow-Headers":"Content-Type,Authorization,X-Bootstrap-Token","Access-Control-Max-Age":"86400","Vary":"Origin"});
const out=(x,s=200,h={})=>new Response(JSON.stringify(x),{status:s,headers:{"Content-Type":"application/json",...h}});
const clean=(x,n=160)=>typeof x==="string"?x.trim().slice(0,n):"";
function financeValidation(entry){
 const amount=Number(entry.amount_minor);
 if(!Number.isSafeInteger(amount)||amount<=0)return "Enter a valid amount greater than ₹0.";
 if(!clean(entry.category,80))return "Enter a finance category.";
 const date=clean(entry.entry_date,10);
 const dateParts=date.split("-");
 if(dateParts.length!==3||dateParts[0].length!==4||dateParts[1].length!==2||dateParts[2].length!==2||dateParts.some(part=>Array.from(part).some(ch=>ch<"0"||ch>"9")))return "Choose a valid transaction date.";
 const parsed=new Date(date+"T00:00:00.000Z");
 if(Number.isNaN(parsed.valueOf())||parsed.toISOString().slice(0,10)!==date)return "Choose a real calendar date.";
 if(String(entry.currency||"INR").toUpperCase()!=="INR")return "Finance records currently support INR only.";
 return "";
}

const uid=()=>crypto.randomUUID();
const enc=b=>btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
async function pw(p,s){let k=await crypto.subtle.importKey("raw",new TextEncoder().encode(p),"PBKDF2",false,["deriveBits"]);return enc(await crypto.subtle.deriveBits({name:"PBKDF2",salt:s,iterations:100000,hash:"SHA-256"},k,256))}
async function hash(p){let s=crypto.getRandomValues(new Uint8Array(16));return "pbkdf2$"+enc(s)+"$"+await pw(p,s)}
async function check(p,v){try{let a=v.split("$"),s=Uint8Array.from(atob(a[1].replace(/-/g,"+").replace(/_/g,"/")+"=="),c=>c.charCodeAt(0));return await pw(p,s)===a[2]}catch{return false}}
async function th(t){return enc(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t)))}
async function audit(e,u,a,t,x,d,ip){await e.DB.prepare("INSERT INTO audit_logs(id,actor_user_id,action,entity_type,entity_id,after_json,ip_address) VALUES(?,?,?,?,?,?,?)").bind(uid(),u?.id||null,a,t,x||null,d?JSON.stringify(d):null,ip||null).run()}
async function sheetsCall(e,action,payload={}){if(!e.SHEETS_API_URL||!e.SHEETS_API_SECRET)throw new Error("Google Sheets bridge is not configured");const r=await fetch(e.SHEETS_API_URL,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({secret:e.SHEETS_API_SECRET,action,...payload})});const d=await r.json().catch(()=>null);if(!r.ok||!d?.ok)throw new Error(d?.error||"Google Sheets storage request failed");return d}
const sheetsEnabled=e=>e.SHEETS_STORAGE_ENABLED==="true";

let fcmTokenCache = null;
const b64urlText = value => enc(new TextEncoder().encode(value));
function pushClientConfig(env){
 const firebase={apiKey:env.FIREBASE_API_KEY||"",authDomain:env.FIREBASE_AUTH_DOMAIN||"",projectId:env.FIREBASE_PROJECT_ID||env.FCM_PROJECT_ID||"",storageBucket:env.FIREBASE_STORAGE_BUCKET||"",messagingSenderId:env.FIREBASE_MESSAGING_SENDER_ID||"",appId:env.FIREBASE_APP_ID||""};
 const clientConfigured=Boolean(firebase.apiKey&&firebase.projectId&&firebase.messagingSenderId&&firebase.appId&&env.FIREBASE_VAPID_KEY);
 const senderConfigured=Boolean(env.FCM_PROJECT_ID&&env.FCM_CLIENT_EMAIL&&env.FCM_PRIVATE_KEY);
 return {configured:clientConfigured&&senderConfigured,clientConfigured,senderConfigured,firebase,vapidKey:env.FIREBASE_VAPID_KEY||""};
}
function notificationLink(churchId,screen,itemId,audienceScope="CHURCH"){
 const url=new URL("https://ziontechnyp.github.io/church-management-platform/user/");
 if(audienceScope==="OTHERS")url.searchParams.set("audience","OTHERS");
 else if(churchId)url.searchParams.set("church_id",churchId);
 if(screen&&screen!=="home")url.searchParams.set("tab",screen);
 if(itemId)url.searchParams.set("item_id",itemId);
 return url.href;
}
async function fcmAccessToken(env){
 const now=Math.floor(Date.now()/1000);
 if(fcmTokenCache&&fcmTokenCache.expiresAt>now+60)return fcmTokenCache.token;
 if(!env.FCM_PROJECT_ID||!env.FCM_CLIENT_EMAIL||!env.FCM_PRIVATE_KEY)throw new Error("FCM sender credentials are not configured in Cloudflare Worker secrets.");
 const pem=String(env.FCM_PRIVATE_KEY).replace(/\\n/g,"\n").replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,"");
 const bytes=Uint8Array.from(atob(pem),x=>x.charCodeAt(0));
 const key=await crypto.subtle.importKey("pkcs8",bytes,{name:"RSASSA-PKCS1-v1_5",hash:"SHA-256"},false,["sign"]);
 const header=b64urlText(JSON.stringify({alg:"RS256",typ:"JWT"}));
 const claim=b64urlText(JSON.stringify({iss:env.FCM_CLIENT_EMAIL,scope:"https://www.googleapis.com/auth/firebase.messaging",aud:"https://oauth2.googleapis.com/token",iat:now,exp:now+3600}));
 const unsigned=header+"."+claim;
 const signature=await crypto.subtle.sign("RSASSA-PKCS1-v1_5",key,new TextEncoder().encode(unsigned));
 const response=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"urn:ietf:params:oauth:grant-type:jwt-bearer",assertion:unsigned+"."+enc(signature)})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok||!data.access_token)throw new Error(data.error_description||data.error||"Google OAuth token exchange failed.");
 fcmTokenCache={token:data.access_token,expiresAt:now+Number(data.expires_in||3600)};
 return data.access_token;
}
async function sendOneFcm(env,token,title,body,link,access,platform="web"){
 const message={token,data:{title:String(title),body:String(body),link:String(link)}};
 if(platform==="android"||platform==="ios"){
  message.notification={title:String(title),body:String(body)};
  if(platform==="android")message.android={priority:"HIGH",notification:{channel_id:"zion_announcements",sound:"default"}};
  if(platform==="ios")message.apns={headers:{"apns-priority":"10"},payload:{aps:{sound:"default"}}};
 }
 const response=await fetch("https://fcm.googleapis.com/v1/projects/"+encodeURIComponent(env.FCM_PROJECT_ID)+"/messages:send",{method:"POST",headers:{"Authorization":"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({message})});
 const data=await response.json().catch(()=>({}));
 if(!response.ok){const detail=data?.error?.message||"FCM delivery failed.";const code=JSON.stringify(data?.error||{});return {ok:false,stale:code.includes("UNREGISTERED")||code.includes("registration-token-not-registered"),error:detail};}
 return {ok:true};
}
async function dispatchPush(env,notification){
 const scope=String(notification.recipient_scope||"CHURCH").toUpperCase();
 let query,bind=[];
 if(scope==="ALL")query="SELECT token,church_id,platform,audience_scope FROM push_subscriptions WHERE is_active=1";
 else if(scope==="OTHERS")query="SELECT token,church_id,platform,audience_scope FROM push_subscriptions WHERE is_active=1 AND audience_scope='OTHERS'";
 else {query="SELECT token,church_id,platform,audience_scope FROM push_subscriptions WHERE is_active=1 AND audience_scope='CHURCH' AND church_id=?";bind=[notification.church_id]}
 const rows=await (bind.length?env.DB.prepare(query).bind(...bind).all():env.DB.prepare(query).all());
 const devices=rows.results||[];
 if(!devices.length)return {status:"NO_SUBSCRIBERS",subscribers:0,sent:0,failed:0};
 const access=await fcmAccessToken(env);let sent=0,failed=0,stale=[];
 for(let start=0;start<devices.length;start+=15){
  const batch=devices.slice(start,start+15);
  const results=await Promise.all(batch.map(async device=>{
   const deviceAudience=String(device.audience_scope||"CHURCH").toUpperCase();
   const link=notificationLink(device.church_id,notification.target_screen,notification.target_item_id,deviceAudience);
   return {device,result:await sendOneFcm(env,device.token,notification.title,notification.message,link,access,device.platform||"web").catch(error=>({ok:false,error:error.message}))};
  }));
  for(const item of results){if(item.result.ok)sent++;else{failed++;if(item.result.stale)stale.push(item.device.token);}}
 }
 if(stale.length)await env.DB.batch(stale.map(token=>env.DB.prepare("UPDATE push_subscriptions SET is_active=0,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE token=?").bind(token)));
 return {status:sent?"SENT":"DELIVERY_FAILED",subscribers:devices.length,sent,failed};
}
async function resolveNotificationItem(env,churchId,screen,itemId){
 if(!itemId)return {title:null};
 const table={events:"Events",songs:"Songs",quotes:"Quotes"}[screen];if(!table)throw new Error("Choose an item from Events, Songs or Encouragement.");
 let item=null;
 if(sheetsEnabled(env)){const result=await sheetsCall(env,"get",{table,id:itemId});item=result.item||null;}
 else if(screen==="events"||screen==="songs")item=await env.DB.prepare("SELECT id,church_id,title,status FROM "+(screen==="events"?"events":"songs")+" WHERE id=?").bind(itemId).first();
 if(!item||String(item.church_id)!==String(churchId)||String(item.status||"").toUpperCase()!=="PUBLISHED")throw new Error("The selected item is not published in this church. Refresh the item list.");
 return {title:item.title||item.reference||"Selected item"};
}
const notificationContentSources={
 events:{table:"events",sheet:"Events",screen:"events"},
 songs:{table:"songs",sheet:"Songs",screen:"songs"},
 quotes:{table:"quotes",sheet:"Quotes",screen:"quotes"},
 verses:{table:"daily_verses",screen:"verses"},
 quizzes:{table:"quizzes",screen:"quizzes"},
 groups:{table:"groups_data",screen:"groups"},
 media:{table:"media_library",screen:null}
};
async function getNotificationContent(env,type,id){
 const source=notificationContentSources[type];
 if(!source)throw new Error("This section does not publish public content.");
 let item=null;
 if(source.sheet&&sheetsEnabled(env)){
  const result=await sheetsCall(env,"get",{table:source.sheet,id});
  item=result.item||null;
 }else{
  item=await env.DB.prepare("SELECT * FROM "+source.table+" WHERE id=?").bind(id).first();
 }
 if(!item)throw new Error("Content record not found.");
 const active=type==="groups"?Number(item.is_active)!==0:String(item.status||"").toUpperCase()==="PUBLISHED";
 if(!active)throw new Error(type==="groups"?"Activate this group before notifying users.":"Publish this content before notifying users.");
 let scope=String(item.audience_scope||"CHURCH").toUpperCase(),churchId=item.church_id||null;
 if(source.sheet){
  const metadata=await env.DB.prepare("SELECT audience_scope,anchor_church_id FROM content_audiences WHERE record_type=? AND record_id=?").bind(type,id).first();
  if(metadata){
   scope=String(metadata.audience_scope||scope).toUpperCase();
   churchId=metadata.anchor_church_id||churchId;
  }
 }
 if(!["CHURCH","ALL","OTHERS"].includes(scope))throw new Error("The content audience is invalid. Edit and save its audience before notifying users.");
 if(scope==="CHURCH"){
  const church=await env.DB.prepare("SELECT id FROM churches WHERE id=? AND is_active=1 AND is_system=0").bind(churchId||"").first();
  if(!church)throw new Error("The content is not linked to an active church.");
 }
 const screen=type==="media"?(String(item.media_type||"").toUpperCase()==="AUDIOBOOK"?"audiobooks":"videos"):source.screen;
 const title=clean(item.title||item.name||item.quote_text||item.reference,120)||"New church content";
 return {item,audience_scope:scope,church_id:scope==="CHURCH"?churchId:null,screen,title};
}

async function auth(r,e){let t=(r.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");if(!t)return null;return e.DB.prepare("SELECT u.id,u.name,u.email,COALESCE(a.role,u.role) role FROM sessions s JOIN users u ON u.id=s.user_id LEFT JOIN admin_accounts a ON a.user_id=u.id WHERE s.token_hash=? AND s.expires_at>? AND u.is_active=1 AND (a.user_id IS NULL OR a.is_active=1)").bind(await th(t),new Date().toISOString()).first()}

const SYSTEM_CHURCH_ID="__zion_independent__";
async function appAuth(req,env){
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\\s+/i,"");
 if(!token)return null;
 return env.DB.prepare("SELECT u.id,CASE WHEN u.church_id=? THEN NULL ELSE u.church_id END church_id,(u.church_id=?) is_independent,u.name,u.email,u.phone,u.status FROM app_sessions s JOIN app_users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>? AND u.status='ACTIVE'")
  .bind(SYSTEM_CHURCH_ID,SYSTEM_CHURCH_ID,await th(token),new Date().toISOString()).first();
}
async function makeAppSession(env,userId){
 const token=enc(crypto.getRandomValues(new Uint8Array(32)));
 const expiresAt=new Date(Date.now()+30*24*60*60*1000).toISOString();
 await env.DB.prepare("INSERT INTO app_sessions(id,user_id,token_hash,expires_at,last_seen_at) VALUES(?,?,?,?,?)")
  .bind(uid(),userId,await th(token),expiresAt,new Date().toISOString()).run();
 return {token,expiresAt};
}
export default {async fetch(req,env){let origin=req.headers.get("Origin")||"",h=cors(origin,env);if(req.method==="OPTIONS")return new Response(null,{status:204,headers:h});if(origin&&!allowedOrigins(env).has(origin))return out({error:"Origin not allowed"},403,h);try{let url=new URL(req.url),p=url.pathname,ip=req.headers.get("CF-Connecting-IP")||"";
if(p==="/api/health")return out({ok:true},200,h);

if(p==="/api/app/register"&&req.method==="POST"){
 const b=await req.json(),requestedChurch=clean(b.church_id,64),name=clean(b.name,100),email=clean(b.email,190).toLowerCase(),phone=clean(b.phone,40),password=String(b.password||"");
 if(name.length<2||! /^\S+@\S+\.\S+$/.test(email)||password.length<10)return out({error:"Enter your name, a valid email and a password of at least 10 characters. Choosing a church is optional."},400,h);
 if(requestedChurch){const church=await env.DB.prepare("SELECT id FROM churches WHERE id=? AND is_active=1 AND is_system=0").bind(requestedChurch).first();if(!church)return out({error:"The selected church is not active."},404,h)}
 const churchId=requestedChurch||SYSTEM_CHURCH_ID;
 const emailHash=await th(email),requesterHash=ip?await th(ip):"";
 const limits=await env.DB.prepare("SELECT COUNT(*) AS n FROM app_auth_attempts WHERE (email_hash=? OR (?<>'' AND requester_hash=?)) AND created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 hour')").bind(emailHash,requesterHash,requesterHash).first();
 if(Number(limits?.n||0)>=8)return out({error:"Too many account attempts. Please try again later."},429,h);
 const exists=await env.DB.prepare("SELECT id FROM app_users WHERE email=?").bind(email).first();
 if(exists){await env.DB.prepare("INSERT INTO app_auth_attempts(id,email_hash,requester_hash,succeeded) VALUES(?,?,?,0)").bind(uid(),emailHash,requesterHash||null).run();return out({error:"An account already exists for this email. Sign in instead."},409,h)}
 const userId=uid();
 try{await env.DB.prepare("INSERT INTO app_users(id,church_id,name,email,phone,password_hash) VALUES(?,?,?,?,?,?)").bind(userId,churchId,name,email,phone||null,await hash(password)).run()}
 catch{return out({error:"Account could not be created. Check your details and try again."},400,h)}
 await env.DB.prepare("INSERT INTO app_auth_attempts(id,email_hash,requester_hash,succeeded) VALUES(?,?,?,1)").bind(uid(),emailHash,requesterHash||null).run();
 const session=await makeAppSession(env,userId);
 return out({ok:true,token:session.token,expiresAt:session.expiresAt,user:{id:userId,church_id:requestedChurch||null,is_independent:!requestedChurch,name,email,phone}},201,h);
}
if(p==="/api/app/login"&&req.method==="POST"){
 const b=await req.json(),email=clean(b.email,190).toLowerCase(),password=String(b.password||"");
 if(!/^\S+@\S+\.\S+$/.test(email)||!password)return out({error:"Enter your email and password."},400,h);
 const emailHash=await th(email),requesterHash=ip?await th(ip):"";
 const limits=await env.DB.prepare("SELECT COUNT(*) AS n FROM app_auth_attempts WHERE (email_hash=? OR (?<>'' AND requester_hash=?)) AND succeeded=0 AND created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 hour')").bind(emailHash,requesterHash,requesterHash).first();
 if(Number(limits?.n||0)>=8)return out({error:"Too many sign-in attempts. Please try again later."},429,h);
 const user=await env.DB.prepare("SELECT id,church_id,name,email,phone,password_hash,status FROM app_users WHERE email=?").bind(email).first();
 const valid=Boolean(user&&user.status==="ACTIVE"&&await check(password,user.password_hash));
 await env.DB.prepare("INSERT INTO app_auth_attempts(id,email_hash,requester_hash,succeeded) VALUES(?,?,?,?)").bind(uid(),emailHash,requesterHash||null,valid?1:0).run();
 if(!valid)return out({error:"Invalid email or password."},401,h);
 await env.DB.prepare("UPDATE app_users SET last_login_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(user.id).run();
 const session=await makeAppSession(env,user.id);
 return out({ok:true,token:session.token,expiresAt:session.expiresAt,user:{id:user.id,church_id:user.church_id===SYSTEM_CHURCH_ID?null:user.church_id,is_independent:user.church_id===SYSTEM_CHURCH_ID,name:user.name,email:user.email,phone:user.phone}},200,h);
}
if(p==="/api/app/me"&&(req.method==="GET"||req.method==="PATCH")){
 const member=await appAuth(req,env);if(!member)return out({error:"Please sign in to your Zion account."},401,h);
 if(req.method==="GET")return out({user:member},200,h);
 const b=await req.json(),name=clean(b.name,100),phone=clean(b.phone,40);
 if(name.length<2)return out({error:"Enter a name with at least two characters."},400,h);
 await env.DB.prepare("UPDATE app_users SET name=?,phone=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(name,phone||null,member.id).run();
 return out({ok:true,user:{...member,name,phone}},200,h);
}
if(p==="/api/app/logout"&&req.method==="POST"){
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
 if(token)await env.DB.prepare("DELETE FROM app_sessions WHERE token_hash=?").bind(await th(token)).run();
 return out({ok:true},200,h);
}
if(p==="/api/public/bible/translations"&&req.method==="GET"){
 const result=await env.DB.prepare("SELECT id,code,name,language,license_name,license_url,copyright_notice,offline_download_allowed FROM bible_translations WHERE status='PUBLISHED' ORDER BY language,name").all();
 return out({translations:result.results||[]},200,h);
}
if(p==="/api/public/bible/books"&&req.method==="GET"){
 const translationId=clean(url.searchParams.get("translation_id"),64);
 const translation=await env.DB.prepare("SELECT id FROM bible_translations WHERE id=? AND status='PUBLISHED'").bind(translationId).first();
 if(!translation)return out({error:"Choose a published Bible translation."},404,h);
 const result=await env.DB.prepare("SELECT id,book_order,name,abbreviation,chapter_count FROM bible_books WHERE translation_id=? ORDER BY book_order").bind(translationId).all();
 return out({books:result.results||[]},200,h);
}
if(p==="/api/public/bible/chapter"&&req.method==="GET"){
 const translationId=clean(url.searchParams.get("translation_id"),64),bookId=clean(url.searchParams.get("book_id"),64),chapter=Math.max(1,Math.min(200,Number(url.searchParams.get("chapter"))||1));
 const translation=await env.DB.prepare("SELECT id,name,code,language,license_name,license_url,copyright_notice FROM bible_translations WHERE id=? AND status='PUBLISHED'").bind(translationId).first();
 if(!translation)return out({error:"This Bible translation is not published."},404,h);
 const book=await env.DB.prepare("SELECT id,name,book_order FROM bible_books WHERE id=? AND translation_id=?").bind(bookId,translationId).first();
 if(!book)return out({error:"The selected Bible book was not found."},404,h);
 const verses=await env.DB.prepare("SELECT id,chapter_number,verse_number,verse_text FROM bible_verses WHERE translation_id=? AND book_id=? AND chapter_number=? ORDER BY verse_number").bind(translationId,bookId,chapter).all();
 return out({translation,book,chapter,verses:verses.results||[]},200,h);
}
if(p==="/api/public/bible/download"&&req.method==="GET"){
 const translationId=clean(url.searchParams.get("translation_id"),64),offset=Math.max(0,Number(url.searchParams.get("offset"))||0),limit=Math.max(1,Math.min(500,Number(url.searchParams.get("limit"))||300));
 const translation=await env.DB.prepare("SELECT id,code,name,language,license_name,license_url,copyright_notice,offline_download_allowed FROM bible_translations WHERE id=? AND status='PUBLISHED'").bind(translationId).first();
 if(!translation)return out({error:"This Bible translation is not published."},404,h);
 if(Number(translation.offline_download_allowed)!==1)return out({error:"The publisher has not enabled offline downloads for this translation."},403,h);
 const totalRow=await env.DB.prepare("SELECT COUNT(*) AS n FROM bible_verses WHERE translation_id=?").bind(translationId).first();
 const rows=await env.DB.prepare("SELECT v.id,v.book_id,b.book_order,b.name AS book_name,v.chapter_number,v.verse_number,v.verse_text FROM bible_verses v JOIN bible_books b ON b.id=v.book_id WHERE v.translation_id=? ORDER BY b.book_order,v.chapter_number,v.verse_number LIMIT ? OFFSET ?").bind(translationId,limit,offset).all();
 const nextOffset=offset+(rows.results||[]).length,total=Number(totalRow?.n||0);
 return out({translation,verses:rows.results||[],total,next_offset:nextOffset<total?nextOffset:null,complete:nextOffset>=total},200,h);
}
if(p==="/api/public/donation-settings"&&req.method==="GET"){
 const audience=String(url.searchParams.get("audience")||"CHURCH").toUpperCase(),requestedChurch=clean(url.searchParams.get("church_id"),64);
 if(audience==="ALL"){
  const rows=await env.DB.prepare("SELECT d.upi_vpa,d.payee_name,d.donation_note,d.suggested_amounts_json,c.id church_id,c.name church_name FROM donation_settings d JOIN churches c ON c.id=d.church_id WHERE d.status='ACTIVE' AND c.is_active=1 AND c.is_system=0 ORDER BY c.name").all();
  const donations=(rows.results||[]).map(row=>{let amounts=[];try{amounts=JSON.parse(row.suggested_amounts_json||"[]")}catch{}return {...row,suggested_amounts:amounts}});
  return out({configured:donations.length>0,audience_scope:"ALL",donations},200,h);
 }
 const churchId=audience==="OTHERS"?SYSTEM_CHURCH_ID:requestedChurch;
 if(!churchId)return out({configured:false},200,h);
 const row=await env.DB.prepare("SELECT upi_vpa,payee_name,donation_note,suggested_amounts_json FROM donation_settings WHERE church_id=? AND status='ACTIVE'").bind(churchId).first();
 if(!row)return out({configured:false,audience_scope:audience},200,h);
 let amounts=[];try{amounts=JSON.parse(row.suggested_amounts_json||"[]")}catch{}
 return out({configured:true,audience_scope:audience,upi_vpa:row.upi_vpa,payee_name:row.payee_name,donation_note:row.donation_note,suggested_amounts:amounts},200,h);
}
if(p==="/api/public/churches"&&req.method==="GET"){
 let rows=await env.DB.prepare("SELECT id,name,code,city,state,country,address_line1,address_line2,postal_code,website,latitude,longitude FROM churches WHERE is_active=1 AND is_system=0 ORDER BY name COLLATE NOCASE LIMIT 250").all();
 return out({churches:rows.results||[]},200,h);
}

if(p==="/api/public/push-config"&&req.method==="GET")return out(pushClientConfig(env),200,h);
if(p==="/api/push/register"&&req.method==="POST"){
 const b=await req.json(),requestedChurch=clean(b.church_id,64),scope=String(b.audience_scope|| (requestedChurch?"CHURCH":"OTHERS")).toUpperCase(),pushToken=clean(b.token,4096),platform=clean(b.platform,10).toLowerCase()||"web";
 if(pushToken.length<40)return out({error:"Provide a valid push registration token."},400,h);
 if(!["web","android","ios"].includes(platform))return out({error:"Unsupported push platform."},400,h);
 if(!["CHURCH","OTHERS"].includes(scope))return out({error:"Choose a church or Others audience to register this device."},400,h);
 let churchId=SYSTEM_CHURCH_ID;
 if(scope==="CHURCH"){
  if(!requestedChurch)return out({error:"Choose a church for this device."},400,h);
  const church=await env.DB.prepare("SELECT id FROM churches WHERE id=? AND is_active=1 AND is_system=0").bind(requestedChurch).first();
  if(!church)return out({error:"The selected church is not active."},404,h);
  churchId=requestedChurch;
 }
 await env.DB.prepare("INSERT INTO push_subscriptions(token,church_id,platform,audience_scope) VALUES(?,?,?,?) ON CONFLICT(token) DO UPDATE SET church_id=excluded.church_id,platform=excluded.platform,audience_scope=excluded.audience_scope,is_active=1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now'),last_seen_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(pushToken,churchId,platform,scope).run();
 return out({ok:true,church_id:scope==="OTHERS"?null:churchId,audience_scope:scope},200,h);
}
if(p==="/api/push/unregister"&&req.method==="POST"){
 const b=await req.json(),pushToken=clean(b.token,4096);if(pushToken)await env.DB.prepare("DELETE FROM push_subscriptions WHERE token=?").bind(pushToken).run();return out({ok:true},200,h);
}
if(p==="/api/public/content"&&req.method==="GET"){
 const type=clean(url.searchParams.get("type"),24).toLowerCase(),requestedChurch=clean(url.searchParams.get("church_id"),64),q=clean(url.searchParams.get("q"),100),language=clean(url.searchParams.get("language"),30);
 const audience=String(url.searchParams.get("audience")|| (requestedChurch?"CHURCH":"ALL")).toUpperCase();
 if(!["CHURCH","ALL","OTHERS"].includes(audience))return out({error:"Choose Church, All churches or Others."},400,h);
 if(audience==="CHURCH"&&!requestedChurch)return out({error:"Choose a church to view church-specific content."},400,h);
 const config={
  songs:{sheet:"Songs",table:"songs",kind:"songs",fields:["id","church_id","title","language","lyrics","audio_url","video_url","status","created_at","audience_scope"],search:"title"},
  quotes:{sheet:"Quotes",table:null,kind:"quotes",fields:["id","church_id","quote_text","author","language","status","created_at","audience_scope"],search:"quote_text"},
  events:{sheet:"Events",table:"events",kind:"events",fields:["id","church_id","title","description","start_at","end_at","venue","status","created_at","audience_scope"],search:"title"},
  verses:{table:"daily_verses",kind:"verses",fields:["id","church_id","verse_date","reference","text","language","status","created_at","audience_scope"],search:"reference"},
  quizzes:{table:"quizzes",kind:"quizzes",fields:["id","church_id","title","activity_type","description","question_text","answer_options","game_style","starts_at","ends_at","status","created_at","audience_scope"],search:"title"},
  groups:{table:"groups_data",kind:"groups",fields:["id","church_id","name","description","meeting_day","meeting_time","is_active","created_at","audience_scope"],search:"name"},
  audiobooks:{table:"media_library",kind:"audiobooks",mediaType:"AUDIOBOOK",fields:["id","church_id","title","media_type","description","author","language","cover_image_url","media_url","external_url","duration_seconds","status","created_at","audience_scope"],search:"title"},
  videos:{table:"media_library",kind:"videos",mediaType:"VIDEO",fields:["id","church_id","title","media_type","description","author","language","cover_image_url","media_url","external_url","duration_seconds","status","created_at","audience_scope"],search:"title"}
 };
 const item=config[type];if(!item)return out({error:"Choose songs, quotes, events, verses, quizzes, groups, audiobooks or videos."},400,h);
 const limit=Math.max(1,Math.min(100,Number(url.searchParams.get("limit"))||50));
 const acceptsAudience=(scope,churchId)=>{
  const normalized=String(scope||"CHURCH").toUpperCase();
  if(audience==="ALL")return normalized==="ALL"||normalized==="CHURCH";
  if(audience==="OTHERS")return normalized==="ALL"||normalized==="OTHERS";
  return normalized==="ALL"||(normalized==="CHURCH"&&String(churchId||"")===requestedChurch);
 };
 let rows=[];
 if(item.sheet&&sheetsEnabled(env)){
  try{
   const d=await sheetsCall(env,"list",{table:item.sheet,q,sort_by:type==="events"?"start_at":"title",direction:"asc",limit:1000});
   const metadata=await env.DB.prepare("SELECT record_id,audience_scope,anchor_church_id FROM content_audiences WHERE record_type=?").bind(item.kind).all();
   const scopeById=new Map((metadata.results||[]).map(x=>[String(x.record_id),x]));
   rows=(d.items||[]).filter(x=>{
    const saved=scopeById.get(String(x.id));
    const scope=saved?.audience_scope||"CHURCH";
    const church=saved?.anchor_church_id||x.church_id;
    return acceptsAudience(scope,church)&&(!language||String(x.language||"")===language);
   }).map(x=>({...x,audience_scope:scopeById.get(String(x.id))?.audience_scope||"CHURCH",church_id:(scopeById.get(String(x.id))?.audience_scope||"CHURCH")==="CHURCH"?x.church_id:null}));
  }catch(err){return out({error:err.message||"Published content is temporarily unavailable"},503,h)}
 }else{
  if(!item.table)return out({items:[],total:0,type,storage:"sheets_pending"},200,h);
  let sql="SELECT "+item.fields.join(",")+" FROM "+item.table+" WHERE "+(type==="groups"?"is_active=1":"status='PUBLISHED'"),args=[];
  if(audience==="CHURCH") {sql+=" AND (audience_scope='ALL' OR (audience_scope='CHURCH' AND church_id=?))";args.push(requestedChurch)}
  else if(audience==="ALL")sql+=" AND audience_scope IN ('CHURCH','ALL')";
  else sql+=" AND audience_scope IN ('OTHERS','ALL')";
  if(item.mediaType){sql+=" AND media_type=?";args.push(item.mediaType)}
  if(language&&type!=="events"&&type!=="groups"){sql+=" AND language=?";args.push(language)}
  if(q){sql+=" AND "+item.search+" LIKE ?";args.push("%"+q+"%")}
  if(type==="quizzes"){sql+=" AND (starts_at IS NULL OR starts_at<=?) AND (ends_at IS NULL OR ends_at>=?)";args.push(new Date().toISOString(),new Date().toISOString())}
  sql+=" ORDER BY "+(type==="events"?"start_at":type==="verses"?"verse_date":"created_at")+" DESC LIMIT ?";args.push(limit);
  const result=await env.DB.prepare(sql).bind(...args).all();rows=result.results||[];
 }
 const safe=rows.filter(x=>type==="groups"?Number(x.is_active)!==0:String(x.status||"").toUpperCase()==="PUBLISHED").map(x=>{
  const record=Object.fromEntries(item.fields.map(k=>[k,x[k]??null]));
  if(record.church_id===SYSTEM_CHURCH_ID)record.church_id=null;
  if(type==="quizzes")record.answer_options=String(x.answer_options||"").split(/\r?\n/).map(v=>v.trim()).filter(Boolean);
  return record;
 });
 if(type==="quizzes"){
  for(const record of safe){
   const questionRows=await env.DB.prepare("SELECT id,position,question_text,question_type,answer_options,points,explanation FROM quiz_questions WHERE quiz_id=? ORDER BY position").bind(record.id).all();
   if(questionRows.results&&questionRows.results.length){
    record.questions=questionRows.results.map(q=>{
     let options=[];try{options=JSON.parse(q.answer_options||"[]")}catch{options=String(q.answer_options||"").split(/\r?\n/).filter(Boolean)}
     return {id:q.id,position:q.position,question_text:q.question_text,question_type:q.question_type,answer_options:options,points:q.points,explanation:q.explanation};
    });
   }else if(record.question_text)record.questions=[{id:record.id+"_legacy",position:1,question_text:record.question_text,question_type:record.activity_type==="ANSWER"?"TEXT":"MCQ",answer_options:record.answer_options||[],points:1,explanation:null}];
   else record.questions=[];
  }
 }
 return out({items:safe,total:safe.length,type,audience},200,h);
}
if(p==="/api/public/prayer-requests"&&req.method==="POST"){
 const b=await req.json(),requestedChurch=clean(b.church_id,64),requestText=clean(b.request_text,1500),displayName=clean(b.display_name,80),requesterEmail=clean(b.requester_email||b.email,190).toLowerCase(),requesterPhone=clean(b.requester_phone||b.phone,40),requesterCity=clean(b.requester_city||b.city,100),category=String(clean(b.category,32)||"OTHER").toUpperCase(),urgency=String(clean(b.urgency,16)||"NORMAL").toUpperCase(),preferredContact=String(clean(b.preferred_contact,16)||"NONE").toUpperCase(),scope=requestedChurch?"CHURCH":"OTHERS";
 if(requestText.length<10)return out({error:"Enter a prayer request of at least 10 characters."},400,h);
 if(requesterEmail&&!/^\S+@\S+\.\S+$/.test(requesterEmail))return out({error:"Enter a valid email address or leave it blank."},400,h);
 if(!["HEALTH","FAMILY","WORK_STUDY","FINANCIAL","SPIRITUAL","THANKSGIVING","OTHER"].includes(category))return out({error:"Choose a valid prayer request category."},400,h);
 if(!["NORMAL","URGENT"].includes(urgency))return out({error:"Choose Normal or Urgent priority."},400,h);
 if(!["NONE","EMAIL","PHONE","WHATSAPP"].includes(preferredContact))return out({error:"Choose a valid contact preference."},400,h);
 if(preferredContact==="EMAIL"&&!requesterEmail)return out({error:"Enter your email to request an email response."},400,h);
 if(["PHONE","WHATSAPP"].includes(preferredContact)&&!requesterPhone)return out({error:"Enter your phone number for the selected contact preference."},400,h);
 let churchId=SYSTEM_CHURCH_ID;
 if(requestedChurch){const church=await env.DB.prepare("SELECT id FROM churches WHERE id=? AND is_active=1 AND is_system=0").bind(requestedChurch).first();if(!church)return out({error:"The selected church is not active."},404,h);churchId=requestedChurch;}
 const requesterHash=ip?await th(ip):null;
 if(requesterHash){
  const recent=await env.DB.prepare("SELECT COUNT(*) AS n FROM prayer_requests WHERE requester_hash=? AND created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 hour')").bind(requesterHash).first();
  if(Number(recent?.n||0)>=3)return out({error:"For safety, this device can submit up to three prayer requests per hour. Please try again later."},429,h);
 }
 const id=uid(),isPrivate=b.is_private===false?0:1;
 await env.DB.prepare("INSERT INTO prayer_requests(id,church_id,display_name,request_text,is_private,status,requester_hash,audience_scope,requester_email,requester_phone,requester_city,category,urgency,preferred_contact) VALUES(?,?,?,?,?,'PENDING',?,?,?,?,?,?,?,?)")
  .bind(id,churchId,displayName||null,requestText,isPrivate,requesterHash,scope,requesterEmail||null,requesterPhone||null,requesterCity||null,category,urgency,preferredContact).run();
 return out({ok:true,id,status:"PENDING",audience_scope:scope,message:requestedChurch?"Your prayer request was sent to the selected church prayer team.":"Your prayer request was received by the Zion prayer team."},201,h);
}

const quizSubmit=p.match(/^\/api\/public\/quizzes\/([0-9a-f-]+)\/submit$/i);
if(quizSubmit&&req.method==="POST"){
 const b=await req.json(),participantName=clean(b.participant_name,80),answers=Array.isArray(b.answers)?b.answers:[];
 const quiz=await env.DB.prepare("SELECT id,church_id,status,starts_at,ends_at,question_text,answer_options,correct_answer,activity_type FROM quizzes WHERE id=?").bind(quizSubmit[1]).first();
 if(!quiz||String(quiz.status).toUpperCase()!=="PUBLISHED")return out({error:"This quiz is not available."},404,h);
 const now=new Date().toISOString();
 if(quiz.starts_at&&quiz.starts_at>now)return out({error:"This quiz has not started yet."},409,h);
 if(quiz.ends_at&&quiz.ends_at<now)return out({error:"This quiz is closed."},410,h);
 const requesterHash=ip?await th(ip):null;
 if(requesterHash){
  const recent=await env.DB.prepare("SELECT COUNT(*) AS n FROM quiz_submissions WHERE quiz_id=? AND requester_hash=? AND submitted_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 hour')").bind(quiz.id,requesterHash).first();
  if(Number(recent?.n||0)>=20)return out({error:"This device has reached the quiz attempt limit. Try again later."},429,h);
 }
 let questionRows=await env.DB.prepare("SELECT id,position,question_text,question_type,answer_options,correct_answer,points,explanation FROM quiz_questions WHERE quiz_id=? ORDER BY position").bind(quiz.id).all();
 let questions=questionRows.results||[];
 const legacy=questions.length===0;
 if(legacy&&quiz.question_text){
  let options=[];try{options=JSON.parse(quiz.answer_options||"[]")}catch{options=String(quiz.answer_options||"").split(/\r?\n/).map(x=>x.trim()).filter(Boolean)}
  questions=[{id:quiz.id+"_legacy",position:1,question_text:quiz.question_text,question_type:quiz.activity_type==="ANSWER"?"TEXT":"MCQ",answer_options:JSON.stringify(options),correct_answer:quiz.correct_answer,points:1}];
 }
 if(!questions.length)return out({error:"This quiz has no questions yet."},409,h);
 const submitted=answers.length?answers:[{question_id:questions[0].id,answer:b.answer}];
 if(submitted.length!==questions.length)return out({error:"Answer every question before submitting."},400,h);
 if(answers.length){
  const submittedIds=submitted.map(x=>String(x.question_id||""));
  if(new Set(submittedIds).size!==questions.length||questions.some(q=>!submittedIds.includes(String(q.id))))
   return out({error:"Submit exactly one answer for every quiz question."},400,h);
 }
 const normalize=value=>clean(String(value||""),1200).toLocaleLowerCase().replace(/^[a-d][.)]\s*/,"").replace(/\s+/g," ").trim();
 let score=0,maxScore=0,correctCount=0;
 for(let index=0;index<questions.length;index++){
  const q=questions[index],sent=submitted.find(x=>String(x.question_id||"")===String(q.id))||submitted[index],value=clean(sent?.answer,1200);
  if(!value)return out({error:"Answer every question before submitting."},400,h);
  const correct=normalize(value)===normalize(q.correct_answer),points=Math.max(1,Number(q.points)||1);
  maxScore+=points;if(correct){score+=points;correctCount++;}
 }
 const member=await appAuth(req,env),submissionId=uid();
 await env.DB.prepare("INSERT INTO quiz_submissions(id,quiz_id,church_id,app_user_id,participant_name,score,max_score,requester_hash) VALUES(?,?,?,?,?,?,?,?)")
  .bind(submissionId,quiz.id,quiz.church_id,member?.id||null,member?.name||participantName||null,score,maxScore,requesterHash).run();
 if(!legacy){
  await env.DB.batch(questions.map((q,index)=>{
   const sent=submitted.find(x=>String(x.question_id||"")===String(q.id))||submitted[index],value=clean(sent?.answer,1200),correct=normalize(value)===normalize(q.correct_answer),points=Math.max(1,Number(q.points)||1);
   return env.DB.prepare("INSERT INTO quiz_submission_answers(id,submission_id,question_id,answer_text,is_correct,points_awarded) VALUES(?,?,?,?,?,?)")
    .bind(uid(),submissionId,q.id,value,correct?1:0,correct?points:0);
  }));
 }else{
  const value=clean(submitted[0]?.answer||b.answer,1200),correct=score===maxScore;
  await env.DB.prepare("INSERT INTO quiz_attempts(id,quiz_id,church_id,participant_name,answer_text,is_correct,requester_hash) VALUES(?,?,?,?,?,?,?)")
   .bind(uid(),quiz.id,quiz.church_id,member?.name||participantName||null,value,correct?1:0,requesterHash).run();
 }
 return out({ok:true,submission_id:submissionId,correct:score===maxScore,score,max_score:maxScore,correct_count:correctCount,total_questions:questions.length,feedback:"Your answers have been checked."},200,h);
}
if(p==="/api/setup"&&req.method==="POST"){if(!env.BOOTSTRAP_TOKEN||req.headers.get("X-Bootstrap-Token")!==env.BOOTSTRAP_TOKEN)return out({error:"Unauthorized"},401,h);let c=await env.DB.prepare("SELECT COUNT(*) n FROM users").first();if(c.n)return out({error:"Setup already completed"},409,h);let b=await req.json(),name=clean(b.name,100),email=clean(b.email,190).toLowerCase(),password=String(b.password||"");if(name.length<2||!/^\S+@\S+\.\S+$/.test(email)||password.length<12)return out({error:"Enter a valid name, email and password of at least 12 characters"},400,h);let id=uid();await env.DB.prepare("INSERT INTO users(id,name,email,password_hash) VALUES(?,?,?,?)").bind(id,name,email,await hash(password)).run();await audit(env,{id},"CREATE","user",id,{email},ip);return out({ok:true,message:"Admin created; delete BOOTSTRAP_TOKEN now"},201,h)}
if(p==="/api/login"&&req.method==="POST"){
 const b=await req.json(),email=clean(b.email,190).toLowerCase(),password=String(b.password||"");
 if(!/^\\S+@\\S+\\.\\S+$/.test(email)||!password)return out({error:"Enter your email and password."},400,h);
 const emailHash=await th(email),requesterHash=ip?await th(ip):"";
 const limits=await env.DB.prepare("SELECT COUNT(*) AS n FROM app_auth_attempts WHERE (email_hash=? OR (?<>'' AND requester_hash=?)) AND succeeded=0 AND created_at>=strftime('%Y-%m-%dT%H:%M:%fZ','now','-1 hour')").bind(emailHash,requesterHash,requesterHash).first();
 if(Number(limits?.n||0)>=8)return out({error:"Too many sign-in attempts. Please try again later."},429,h);
 const user=await env.DB.prepare("SELECT u.id,u.name,u.email,COALESCE(a.role,u.role) role,u.password_hash FROM users u LEFT JOIN admin_accounts a ON a.user_id=u.id WHERE u.email=? AND u.is_active=1 AND (a.user_id IS NULL OR a.is_active=1)").bind(email).first();
 const valid=Boolean(user&&await check(password,user.password_hash));
 await env.DB.prepare("INSERT INTO app_auth_attempts(id,email_hash,requester_hash,succeeded) VALUES(?,?,?,?)").bind(uid(),emailHash,requesterHash||null,valid?1:0).run();
 if(!valid)return out({error:"Invalid email or password"},401,h);
 const token=enc(crypto.getRandomValues(new Uint8Array(32))),expiresAt=new Date(Date.now()+28800000).toISOString();
 await env.DB.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").bind(uid(),user.id,await th(token),expiresAt).run();
 return out({token,user:{id:user.id,name:user.name,email:user.email,role:user.role},expiresAt},200,h);
}
let u=await auth(req,env);if(!u)return out({error:"Authentication required"},401,h);

if(p==="/api/admin/bible/translations"&&req.method==="POST"){
 if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);
 const b=await req.json(),code=clean(b.code,32).toUpperCase(),name=clean(b.name,120),language=clean(b.language,40),licenseName=clean(b.license_name,160),licenseUrl=clean(b.license_url,500),copyrightNotice=clean(b.copyright_notice,500);
 if(!/^[A-Z0-9_-]{2,32}$/.test(code)||name.length<2||!language||!licenseName)return out({error:"Provide a translation code, name, language and licence name."},400,h);
 const offline=b.offline_download_allowed===true;
 let existing=await env.DB.prepare("SELECT id FROM bible_translations WHERE code=?").bind(code).first(),id=existing?.id||uid();
 if(existing)await env.DB.prepare("UPDATE bible_translations SET name=?,language=?,license_name=?,license_url=?,copyright_notice=?,offline_download_allowed=?,status='DRAFT',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(name,language,licenseName,licenseUrl||null,copyrightNotice||null,offline?1:0,id).run();
 else await env.DB.prepare("INSERT INTO bible_translations(id,code,name,language,license_name,license_url,copyright_notice,offline_download_allowed,status) VALUES(?,?,?,?,?,?,?,?, 'DRAFT')").bind(id,code,name,language,licenseName,licenseUrl||null,copyrightNotice||null,offline?1:0).run();
 return out({ok:true,translation_id:id},200,h);
}
if(p==="/api/admin/bible/books"&&req.method==="POST"){
 if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);
 const b=await req.json(),translationId=clean(b.translation_id,64),books=Array.isArray(b.books)?b.books:[];
 const translation=await env.DB.prepare("SELECT id FROM bible_translations WHERE id=?").bind(translationId).first();
 if(!translation||!books.length||books.length>100)return out({error:"Choose a translation and supply up to 100 books."},400,h);
 const ids=[];
 for(const book of books){
  const bookOrder=Number(book?.book_order),bookName=clean(book?.name,80),chapters=Math.max(1,Math.min(200,Number(book?.chapter_count)||1));
  if(!Number.isInteger(bookOrder)||bookOrder<1||!bookName)return out({error:"Every book needs an order number and name."},400,h);
  const existing=await env.DB.prepare("SELECT id FROM bible_books WHERE translation_id=? AND (book_order=? OR name=?)").bind(translationId,bookOrder,bookName).first();
  const id=existing?.id||uid();
  await env.DB.prepare("INSERT INTO bible_books(id,translation_id,book_order,name,abbreviation,chapter_count) VALUES(?,?,?,?,?,?) ON CONFLICT(translation_id,book_order) DO UPDATE SET name=excluded.name,abbreviation=excluded.abbreviation,chapter_count=excluded.chapter_count").bind(id,translationId,bookOrder,bookName,clean(book.abbreviation,20)||null,chapters).run();
  const saved=await env.DB.prepare("SELECT id FROM bible_books WHERE translation_id=? AND book_order=?").bind(translationId,bookOrder).first();
  ids.push({book_order:bookOrder,book_id:saved.id,name:bookName});
 }
 return out({ok:true,books:ids},200,h);
}
if(p==="/api/admin/bible/verses/import"&&req.method==="POST"){
 if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);
 const b=await req.json(),translationId=clean(b.translation_id,64),bookId=clean(b.book_id,64),verses=Array.isArray(b.verses)?b.verses:[];
 const book=await env.DB.prepare("SELECT id FROM bible_books WHERE id=? AND translation_id=?").bind(bookId,translationId).first();
 if(!book||!verses.length||verses.length>500)return out({error:"Choose a valid book and send between 1 and 500 verses per batch."},400,h);
 const statements=[];
 for(const v of verses){
  const chapter=Number(v.chapter_number),verse=Number(v.verse_number),verseText=clean(v.verse_text,3000);
  if(!Number.isInteger(chapter)||chapter<1||!Number.isInteger(verse)||verse<1||!verseText)return out({error:"Every verse needs a chapter, verse number and text."},400,h);
  statements.push(env.DB.prepare("INSERT INTO bible_verses(id,translation_id,book_id,chapter_number,verse_number,verse_text) VALUES(?,?,?,?,?,?) ON CONFLICT(book_id,chapter_number,verse_number) DO UPDATE SET verse_text=excluded.verse_text").bind(uid(),translationId,bookId,chapter,verse,verseText));
 }
 await env.DB.batch(statements);
 return out({ok:true,imported:verses.length},200,h);
}
const biblePublish=p.match(/^\/api\/admin\/bible\/translations\/([0-9a-f-]+)\/publish$/i);
if(biblePublish&&req.method==="POST"){
 if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);
 const translation=await env.DB.prepare("SELECT id,license_name FROM bible_translations WHERE id=?").bind(biblePublish[1]).first();
 if(!translation)return out({error:"Translation not found."},404,h);
 const books=await env.DB.prepare("SELECT COUNT(*) AS n FROM bible_books WHERE translation_id=?").bind(translation.id).first();
 const verses=await env.DB.prepare("SELECT COUNT(*) AS n FROM bible_verses WHERE translation_id=?").bind(translation.id).first();
 if(!Number(books?.n)||!Number(verses?.n))return out({error:"Import books and verses before publishing."},409,h);
 await env.DB.prepare("UPDATE bible_translations SET status='PUBLISHED',updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(translation.id).run();
 return out({ok:true,books:Number(books.n),verses:Number(verses.n)},200,h);
}

if(p==="/api/storage/status"&&req.method==="GET"){
 if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);
 const configured=Boolean(env.SHEETS_API_URL&&env.SHEETS_API_SECRET);
 if(!configured)return out({configured:false,featureEnabled:sheetsEnabled(env),message:"Add SHEETS_API_URL and SHEETS_API_SECRET to the Worker."},200,h);
 try{
  const d=await sheetsCall(env,"list",{table:"Members",limit:1});
  return out({configured:true,connected:true,featureEnabled:sheetsEnabled(env),memberRowsAvailable:Number(d.total)||0,message:"Google Sheets bridge responded successfully. Live Sheets storage remains "+(sheetsEnabled(env)?"enabled":"disabled")+"."},200,h);
 }catch(err){return out({configured:true,connected:false,featureEnabled:sheetsEnabled(env),message:err.message||"Google Sheets bridge test failed"},200,h)}
}
if(p==="/api/logout"&&req.method==="POST"){let t=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");await env.DB.prepare("DELETE FROM sessions WHERE token_hash=?").bind(await th(t)).run();return out({ok:true},200,h)}
let attendanceRoute=p.match(/^\/api\/attendance\/([0-9a-f-]+)\/records$/i);
if(p==="/api/attendance"&&req.method==="GET"){
 let churchId=url.searchParams.get("church_id");if(!churchId)return out({error:"Choose a church"},400,h);
 if(u.role!=="MAIN_ADMIN"){let perm=await env.DB.prepare("SELECT (can_view OR can_create) allowed FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='attendance'").bind(u.id,churchId).first();if(!perm?.allowed)return out({error:"Access denied"},403,h)}
 if(sheetsEnabled(env)){try{const d=await sheetsCall(env,"attendanceSessions",{church_id:churchId});return out({sessions:d.sessions||[]},200,h)}catch(err){return out({error:err.message||"Google Sheets storage unavailable"},503,h)}}
 let rows=await env.DB.prepare("SELECT s.*,COUNT(r.id) marked_count FROM attendance_sessions s LEFT JOIN attendance_records r ON r.session_id=s.id WHERE s.church_id=? GROUP BY s.id ORDER BY s.session_date DESC,s.created_at DESC LIMIT 100").bind(churchId).all();return out({sessions:rows.results},200,h)
}
if(p==="/api/attendance"&&req.method==="POST"){
 let b=await req.json(),churchId=clean(b.church_id,64),title=clean(b.title,120),date=clean(b.session_date,20);if(!churchId||!title||!/^\d{4}-\d{2}-\d{2}$/.test(date))return out({error:"Church, session title and valid date are required"},400,h);
 if(u.role!=="MAIN_ADMIN"){let perm=await env.DB.prepare("SELECT can_create FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='attendance'").bind(u.id,churchId).first();if(!perm?.can_create)return out({error:"You cannot create attendance sessions for this church"},403,h)}
 let id=uid();if(sheetsEnabled(env)){try{await sheetsCall(env,"create",{table:"Attendance_Sessions",record:{id,church_id:churchId,title,session_date:date,service_name:clean(b.service_name,80),created_by:u.id,created_at:new Date().toISOString()}});await audit(env,u,"CREATE","attendance_session",id,{church_id:churchId,session_date:date},ip);return out({ok:true,id},201,h)}catch(err){return out({error:err.message||"Attendance session could not be saved"},503,h)}}
 await env.DB.prepare("INSERT INTO attendance_sessions(id,church_id,title,session_date,service_name,created_by) VALUES(?,?,?,?,?,?)").bind(id,churchId,title,date,clean(b.service_name,80)||null,u.id).run();await audit(env,u,"CREATE","attendance_session",id,{church_id:churchId,session_date:date},ip);return out({ok:true,id},201,h)
}
if(attendanceRoute&&req.method==="GET"){
 if(sheetsEnabled(env)){try{const d=await sheetsCall(env,"attendanceDetails",{session_id:attendanceRoute[1]});const s=d.session;if(!s)return out({error:"Session not found"},404,h);if(u.role!=="MAIN_ADMIN"){let perm=await env.DB.prepare("SELECT (can_view OR can_create) allowed FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='attendance'").bind(u.id,s.church_id).first();if(!perm?.allowed)return out({error:"Access denied"},403,h)}return out({session:s,members:d.members||[]},200,h)}catch(err){return out({error:err.message||"Google Sheets storage unavailable"},503,h)}}
 let s=await env.DB.prepare("SELECT * FROM attendance_sessions WHERE id=?").bind(attendanceRoute[1]).first();if(!s)return out({error:"Session not found"},404,h);
 if(u.role!=="MAIN_ADMIN"){let perm=await env.DB.prepare("SELECT (can_view OR can_create) allowed FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='attendance'").bind(u.id,s.church_id).first();if(!perm?.allowed)return out({error:"Access denied"},403,h)}
 let rows=await env.DB.prepare("SELECT m.id member_id,m.member_code,m.name,m.phone,COALESCE(r.status,'') status,r.reason FROM members m LEFT JOIN attendance_records r ON r.member_id=m.id AND r.session_id=? WHERE m.church_id=? AND m.status='ACTIVE' ORDER BY m.name COLLATE NOCASE").bind(s.id,s.church_id).all();return out({session:s,members:rows.results},200,h)
}
if(attendanceRoute&&req.method==="POST"){
 if(sheetsEnabled(env)){try{const d=await sheetsCall(env,"get",{table:"Attendance_Sessions",id:attendanceRoute[1]});const s=d.item;if(!s)return out({error:"Session not found"},404,h);if(u.role!=="MAIN_ADMIN"){let perm=await env.DB.prepare("SELECT can_create FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='attendance'").bind(u.id,s.church_id).first();if(!perm?.can_create)return out({error:"You cannot mark attendance for this church"},403,h)}const b=await req.json(),items=Array.isArray(b.records)?b.records:[];if(!items.length||items.length>1000)return out({error:"Provide between 1 and 1000 attendance records"},400,h);const saved=await sheetsCall(env,"saveAttendance",{session_id:s.id,records:items.map(x=>({...x,marked_by:u.id}))});await audit(env,u,"MARK_ATTENDANCE","attendance_session",s.id,{records_saved:saved.saved||0},ip);return out({ok:true,saved:saved.saved||0},200,h)}catch(err){return out({error:err.message||"Attendance could not be saved"},503,h)}}
 let s=await env.DB.prepare("SELECT * FROM attendance_sessions WHERE id=?").bind(attendanceRoute[1]).first();if(!s)return out({error:"Session not found"},404,h);
 if(u.role!=="MAIN_ADMIN"){let perm=await env.DB.prepare("SELECT can_create FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='attendance'").bind(u.id,s.church_id).first();if(!perm?.can_create)return out({error:"You cannot mark attendance for this church"},403,h)}
 let b=await req.json(),items=Array.isArray(b.records)?b.records:[];if(!items.length||items.length>1000)return out({error:"Provide between 1 and 1000 attendance records"},400,h);
 let valid=["PRESENT","ABSENT","LATE","EARLY_OUT","HALF_DAY","ON_LEAVE"],saved=0;
 for(const item of items){if(!valid.includes(item.status))continue;let member=await env.DB.prepare("SELECT id FROM members WHERE id=? AND church_id=? AND status='ACTIVE'").bind(item.member_id,s.church_id).first();if(!member)continue;await env.DB.prepare("INSERT INTO attendance_records(id,session_id,member_id,status,reason,marked_by) VALUES(?,?,?,?,?,?) ON CONFLICT(session_id,member_id) DO UPDATE SET status=excluded.status,reason=excluded.reason,marked_by=excluded.marked_by").bind(uid(),s.id,member.id,item.status,clean(item.reason,300)||null,u.id).run();saved++}
 await audit(env,u,"MARK_ATTENDANCE","attendance_session",s.id,{records_saved:saved},ip);return out({ok:true,saved},200,h)
}
let memberIdRoute=p.match(/^\/api\/members\/([0-9a-f-]+)$/i);
if(p==="/api/members"&&req.method==="GET"){
 let churchId=url.searchParams.get("church_id"),q=clean(url.searchParams.get("q"),100);
 if(u.role!=="MAIN_ADMIN"){if(!churchId)return out({error:"Choose an assigned church"},403,h);let perm=await env.DB.prepare("SELECT can_view FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='members'").bind(u.id,churchId).first();if(!perm?.can_view)return out({error:"Access denied"},403,h)}
 if(sheetsEnabled(env)){try{const d=await sheetsCall(env,"list",{table:"Members",filters:churchId&&churchId!=="*"?{church_id:churchId}:{},q,sort_by:"name",limit:500});return out({members:d.items||[]},200,h)}catch(err){return out({error:err.message||"Google Sheets storage unavailable"},503,h)}}
 let sql="SELECT id,church_id,member_code,name,email,phone,gender,date_of_birth,address,city,status,joined_at,created_at FROM members WHERE (name LIKE ? OR member_code LIKE ? OR email LIKE ? OR phone LIKE ?)",args=["%"+q+"%","%"+q+"%","%"+q+"%","%"+q+"%"];
 if(churchId&&churchId!=="*"){sql+=" AND church_id=?";args.push(churchId)}
 if(u.role!=="MAIN_ADMIN"){sql+=" AND church_id=?";args.push(churchId)}
 sql+=" ORDER BY name COLLATE NOCASE LIMIT 500";let rows=await env.DB.prepare(sql).bind(...args).all();return out({members:rows.results},200,h)
}
if(p==="/api/members"&&req.method==="POST"){
 let b=await req.json(),churchId=clean(b.church_id,64),name=clean(b.name,120),code=clean(b.member_code,32).toUpperCase();
 if(!churchId||name.length<2)return out({error:"Church and member name are required"},400,h);
 if(u.role!=="MAIN_ADMIN"){let perm=await env.DB.prepare("SELECT can_create FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='members'").bind(u.id,churchId).first();if(!perm?.can_create)return out({error:"You cannot add members to this church"},403,h)}
 if(!code)code="MEM-"+crypto.randomUUID().slice(0,8).toUpperCase();
 if(sheetsEnabled(env)){let id=uid(),now=new Date().toISOString(),record={id,church_id:churchId,member_code:code,name,email:clean(b.email,190),phone:clean(b.phone,40),gender:clean(b.gender,20),date_of_birth:clean(b.date_of_birth,20),address:clean(b.address,300),city:clean(b.city,100),status:["ACTIVE","INACTIVE"].includes(b.status)?b.status:"ACTIVE",joined_at:clean(b.joined_at,20),created_at:now,updated_at:now};try{await sheetsCall(env,"create",{table:"Members",record});await audit(env,u,"CREATE","member",id,{church_id:churchId,member_code:code,name},ip);return out({ok:true,id,member_code:code},201,h)}catch(err){return out({error:err.message||"Member could not be saved"},409,h)}}
 let dup=await env.DB.prepare("SELECT id FROM members WHERE church_id=? AND (member_code=? OR (?<>'' AND email=?) OR (?<>'' AND phone=?))").bind(churchId,code,clean(b.email,190),clean(b.email,190),clean(b.phone,40),clean(b.phone,40)).first();
 if(dup)return out({error:"A member with this code, email or phone already exists in this church"},409,h);
 let id=uid();try{await env.DB.prepare("INSERT INTO members(id,church_id,member_code,name,email,phone,gender,date_of_birth,address,city,status,joined_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").bind(id,churchId,code,name,clean(b.email,190)||null,clean(b.phone,40)||null,clean(b.gender,20)||null,clean(b.date_of_birth,20)||null,clean(b.address,300)||null,clean(b.city,100)||null,["ACTIVE","INACTIVE"].includes(b.status)?b.status:"ACTIVE",clean(b.joined_at,20)||null).run()}catch{return out({error:"Member could not be saved. Check the member code and details."},400,h)}
 await audit(env,u,"CREATE","member",id,{church_id:churchId,member_code:code,name},ip);return out({ok:true,id,member_code:code},201,h)
}
if(memberIdRoute&&req.method==="PUT"){
 let old;if(sheetsEnabled(env)){try{old=(await sheetsCall(env,"get",{table:"Members",id:memberIdRoute[1]})).item}catch(err){return out({error:err.message||"Google Sheets storage unavailable"},503,h)}}else old=await env.DB.prepare("SELECT * FROM members WHERE id=?").bind(memberIdRoute[1]).first();if(!old)return out({error:"Member not found"},404,h);
 if(u.role!=="MAIN_ADMIN"){let perm=await env.DB.prepare("SELECT can_edit FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='members'").bind(u.id,old.church_id).first();if(!perm?.can_edit)return out({error:"You cannot edit this member"},403,h)}
 let b=await req.json(),name=clean(b.name,120);if(name.length<2)return out({error:"Member name is required"},400,h);
 let email=clean(b.email,190),phone=clean(b.phone,40),code=clean(b.member_code,32).toUpperCase()||old.member_code;
 if(sheetsEnabled(env)){const record={member_code:code,name,email,phone,gender:clean(b.gender,20),date_of_birth:clean(b.date_of_birth,20),address:clean(b.address,300),city:clean(b.city,100),status:["ACTIVE","INACTIVE"].includes(b.status)?b.status:old.status,joined_at:clean(b.joined_at,20)};try{await sheetsCall(env,"update",{table:"Members",id:old.id,record});await audit(env,u,"UPDATE","member",old.id,{before:{name:old.name,status:old.status},after:{name,status:record.status}},ip);return out({ok:true},200,h)}catch(err){return out({error:err.message||"Member could not be updated"},409,h)}}
 let dup=await env.DB.prepare("SELECT id FROM members WHERE church_id=? AND id<>? AND (member_code=? OR (?<>'' AND email=?) OR (?<>'' AND phone=?))").bind(old.church_id,old.id,code,email,email,phone,phone).first();if(dup)return out({error:"Another member already uses this code, email or phone"},409,h);
 await env.DB.prepare("UPDATE members SET member_code=?,name=?,email=?,phone=?,gender=?,date_of_birth=?,address=?,city=?,status=?,joined_at=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(code,name,email||null,phone||null,clean(b.gender,20)||null,clean(b.date_of_birth,20)||null,clean(b.address,300)||null,clean(b.city,100)||null,["ACTIVE","INACTIVE"].includes(b.status)?b.status:old.status,clean(b.joined_at,20)||null,old.id).run();
 await audit(env,u,"UPDATE","member",old.id,{before:{name:old.name,status:old.status},after:{name,status:b.status||old.status}},ip);return out({ok:true},200,h)
}
if(memberIdRoute&&req.method==="PATCH"){
 let old;if(sheetsEnabled(env)){try{old=(await sheetsCall(env,"get",{table:"Members",id:memberIdRoute[1]})).item}catch(err){return out({error:err.message||"Google Sheets storage unavailable"},503,h)}}else old=await env.DB.prepare("SELECT id,church_id,status FROM members WHERE id=?").bind(memberIdRoute[1]).first();if(!old)return out({error:"Member not found"},404,h);
 if(u.role!=="MAIN_ADMIN"){let perm=await env.DB.prepare("SELECT can_edit FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='members'").bind(u.id,old.church_id).first();if(!perm?.can_edit)return out({error:"You cannot change this member"},403,h)}
 let b=await req.json();if(!["ACTIVE","INACTIVE"].includes(b.status))return out({error:"Choose ACTIVE or INACTIVE"},400,h);
 if(sheetsEnabled(env)){try{await sheetsCall(env,"update",{table:"Members",id:old.id,record:{status:b.status}});await audit(env,u,b.status==="ACTIVE"?"ACTIVATE":"DEACTIVATE","member",old.id,{before:old.status,after:b.status},ip);return out({ok:true},200,h)}catch(err){return out({error:err.message||"Member could not be updated"},409,h)}}
 await env.DB.prepare("UPDATE members SET status=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(b.status,old.id).run();await audit(env,u,b.status==="ACTIVE"?"ACTIVATE":"DEACTIVATE","member",old.id,{before:old.status,after:b.status},ip);return out({ok:true},200,h)
}
if(p==="/api/me"&&req.method==="GET"){let perms=await env.DB.prepare("SELECT church_id,module_key,can_view,can_create,can_edit,can_delete FROM admin_assignments WHERE user_id=?").bind(u.id).all();return out({user:u,permissions:perms.results},200,h)}
if(p==="/api/admins"&&req.method==="GET"){if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);let rows=await env.DB.prepare("SELECT u.id,u.name,u.email,u.is_active,a.member_id,a.created_at FROM users u JOIN admin_accounts a ON a.user_id=u.id WHERE a.role='SMALL_ADMIN' ORDER BY u.name").all();return out({admins:rows.results},200,h)}
if(p==="/api/admins/from-member"&&req.method==="POST"){
 if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);
 const b=await req.json(),memberId=clean(b.member_id,64),password=String(b.password||"");
 if(!memberId)return out({error:"Choose a member from the Members directory"},400,h);
 let member=null;
 try{
  if(sheetsEnabled(env)){const d=await sheetsCall(env,"get",{table:"Members",id:memberId});member=d.item||null}
  else member=await env.DB.prepare("SELECT id,church_id,member_code,name,email,status FROM members WHERE id=?").bind(memberId).first();
 }catch(err){return out({error:err.message||"Could not read the member profile"},503,h)}
 if(!member)return out({error:"Member was not found. Refresh the Members directory and try again."},404,h);
 if(String(member.status||"ACTIVE").toUpperCase()!=="ACTIVE")return out({error:"Only active members can be assigned admin access"},400,h);
 const name=clean(member.name,100),email=clean(member.email,190).toLowerCase();
 if(name.length<2||!/^\S+@\S+\.\S+$/.test(email))return out({error:"This member needs a valid email address. Update the member record first."},400,h);
 const assignments=Array.isArray(b.assignments)?b.assignments:[];
 const validModules=new Set(["dashboard","members","groups","attendance","events","songs","quotes","verses","quizzes","tests","finance","reports","notifications","settings","media","prayer_requests","donations"]),seen=new Set();
 if(!assignments.length||assignments.length>100)return out({error:"Choose a role and a valid church scope"},400,h);
 for(const a of assignments){
  if(!a.church_id||!validModules.has(a.module_key))return out({error:"The selected role contains an invalid church or module"},400,h);
  const key=a.church_id+"|"+a.module_key;if(seen.has(key))return out({error:"The selected role contains a duplicate permission"},400,h);seen.add(key);
  const ch=await env.DB.prepare("SELECT id FROM churches WHERE id=? AND is_active=1").bind(a.church_id).first();if(!ch)return out({error:"A selected church is no longer active"},400,h);
 }
 const existing=await env.DB.prepare("SELECT u.id,u.is_active,COALESCE(a.role,u.role) role,a.member_id linked_member_id FROM users u LEFT JOIN admin_accounts a ON a.user_id=u.id WHERE u.email=?").bind(email).first();
 if(existing&&existing.role!=="SMALL_ADMIN")return out({error:"A Main Admin login already uses this member's email address. Update the member's email before assigning admin access."},409,h);
 if(existing&&existing.is_active===0)return out({error:"This admin sign-in is inactive. Activate it in the administrator list before changing its access."},409,h);
 if(existing&&existing.linked_member_id&&existing.linked_member_id!==memberId)return out({error:"This email is already connected to another member profile."},409,h);
 const linked=await env.DB.prepare("SELECT user_id FROM admin_accounts WHERE member_id=?").bind(memberId).first();
 if(linked&&(!existing||linked.user_id!==existing.id))return out({error:"This member already has an administrator login."},409,h);
 if(!existing&&password.length<12)return out({error:"Create a sign-in password with at least 12 characters."},400,h);
 const id=existing?.id||uid();
 const prior=await env.DB.prepare("SELECT * FROM admin_assignments WHERE user_id=?").bind(id).all();
 const statements=[];
 if(!existing){
  statements.push(env.DB.prepare("INSERT INTO users(id,name,email,password_hash) VALUES(?,?,?,?)").bind(id,name,email,await hash(password)));
  statements.push(env.DB.prepare("INSERT INTO admin_accounts(user_id,role,member_id,created_by) VALUES(?,'SMALL_ADMIN',?,?)").bind(id,memberId,u.id));
 }else{
  statements.push(env.DB.prepare("UPDATE admin_accounts SET member_id=COALESCE(member_id,?),updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE user_id=?").bind(memberId,id));
 }
 statements.push(env.DB.prepare("DELETE FROM admin_assignments WHERE user_id=?").bind(id));
 for(const old of prior.results||[]){
  statements.push(env.DB.prepare("INSERT INTO permission_history(id,actor_user_id,target_user_id,church_id,module_key,action,before_json,after_json) VALUES(?,?,?,?,?,'REVOKE',?,NULL)").bind(uid(),u.id,id,old.church_id,old.module_key,JSON.stringify(old)));
 }
 for(const a of assignments){
  statements.push(env.DB.prepare("INSERT INTO admin_assignments(id,user_id,church_id,module_key,can_view,can_create,can_edit,can_delete) VALUES(?,?,?,?,?,?,?,?)").bind(uid(),id,a.church_id,a.module_key,a.can_view?1:0,a.can_create?1:0,a.can_edit?1:0,a.can_delete?1:0));
  statements.push(env.DB.prepare("INSERT INTO permission_history(id,actor_user_id,target_user_id,church_id,module_key,action,after_json) VALUES(?,?,?,?,?,'GRANT',?)").bind(uid(),u.id,id,a.church_id,a.module_key,JSON.stringify(a)));
 }
 try{await env.DB.batch(statements)}catch(err){return out({error:"The admin account or permissions could not be saved. Refresh and try again."},409,h)}
 await audit(env,u,existing?"UPDATE":"CREATE","small_admin",id,{member_id:memberId,email},ip);
 return out({ok:true,id,member_id:memberId,reused_account:!!existing},existing?200:201,h)
}
if(p==="/api/admins"&&req.method==="POST"){if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);let b=await req.json(),name=clean(b.name,100),email=clean(b.email,190).toLowerCase(),password=String(b.password||"");if(name.length<2||!/^\S+@\S+\.\S+$/.test(email)||password.length<12)return out({error:"Enter name, valid email and a password of at least 12 characters"},400,h);let id=uid();try{await env.DB.prepare("INSERT INTO users(id,name,email,password_hash) VALUES(?,?,?,?)").bind(id,name,email,await hash(password)).run();await env.DB.prepare("INSERT INTO admin_accounts(user_id,role,created_by) VALUES(?,'SMALL_ADMIN',?)").bind(id,u.id).run()}catch{return out({error:"Email already exists or account could not be created"},409,h)}let assignments=Array.isArray(b.assignments)?b.assignments:[];for(const a of assignments){if(!a.church_id||!a.module_key)continue;await env.DB.prepare("INSERT INTO admin_assignments(id,user_id,church_id,module_key,can_view,can_create,can_edit,can_delete) VALUES(?,?,?,?,?,?,?,?)").bind(uid(),id,a.church_id,a.module_key,a.can_view?1:0,a.can_create?1:0,a.can_edit?1:0,a.can_delete?1:0).run();await env.DB.prepare("INSERT INTO permission_history(id,actor_user_id,target_user_id,church_id,module_key,action,after_json) VALUES(?,?,?,?,?,'GRANT',?)").bind(uid(),u.id,id,a.church_id,a.module_key,JSON.stringify(a)).run()}await audit(env,u,"CREATE","small_admin",id,{email},ip);return out({ok:true,id},201,h)}
let adminEdit=p.match(/^\/api\/admins\/([0-9a-f-]+)$/i);if(adminEdit&&req.method==="PATCH"){if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);let b=await req.json();if(typeof b.is_active!=="boolean")return out({error:"is_active must be true or false"},400,h);let target=await env.DB.prepare("SELECT user_id FROM admin_accounts WHERE user_id=?").bind(adminEdit[1]).first();if(!target)return out({error:"Small Admin not found"},404,h);await env.DB.prepare("UPDATE users SET is_active=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(b.is_active?1:0,target.user_id).run();if(!b.is_active)await env.DB.prepare("DELETE FROM sessions WHERE user_id=?").bind(target.user_id).run();await audit(env,u,b.is_active?"ACTIVATE":"DEACTIVATE","small_admin",target.user_id,{},ip);return out({ok:true},200,h)}
if(p==="/api/admins/permissions"&&req.method==="POST"){if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);let b=await req.json();if(!b.user_id||!b.church_id||!b.module_key)return out({error:"Admin, church and module are required"},400,h);let target=await env.DB.prepare("SELECT user_id FROM admin_accounts WHERE user_id=? AND is_active=1").bind(b.user_id).first();if(!target)return out({error:"Active Small Admin not found"},404,h);let church=await env.DB.prepare("SELECT id FROM churches WHERE id=?").bind(b.church_id).first();if(!church)return out({error:"Church not found"},404,h);let prior=await env.DB.prepare("SELECT * FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key=?").bind(b.user_id,b.church_id,b.module_key).first();await env.DB.prepare("INSERT INTO admin_assignments(id,user_id,church_id,module_key,can_view,can_create,can_edit,can_delete) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(user_id,church_id,module_key) DO UPDATE SET can_view=excluded.can_view,can_create=excluded.can_create,can_edit=excluded.can_edit,can_delete=excluded.can_delete").bind(uid(),b.user_id,b.church_id,b.module_key,b.can_view?1:0,b.can_create?1:0,b.can_edit?1:0,b.can_delete?1:0).run();await env.DB.prepare("INSERT INTO permission_history(id,actor_user_id,target_user_id,church_id,module_key,action,before_json,after_json) VALUES(?,?,?,?,?,'SET',?,?)").bind(uid(),u.id,b.user_id,b.church_id,b.module_key,prior?JSON.stringify(prior):null,JSON.stringify(b)).run();await audit(env,u,"PERMISSION_CHANGE","admin_assignment",b.user_id,{church_id:b.church_id,module_key:b.module_key},ip);return out({ok:true},200,h)}
let adminPermRoute=p.match(/^\/api\/admins\/([0-9a-f-]+)\/permissions$/i);
if(adminPermRoute&&req.method==="GET"){
 if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);
 let target=await env.DB.prepare("SELECT user_id FROM admin_accounts WHERE user_id=?").bind(adminPermRoute[1]).first();if(!target)return out({error:"Small Admin not found"},404,h);
 let rows=await env.DB.prepare("SELECT a.id,a.church_id,c.name church_name,a.module_key,a.can_view,a.can_create,a.can_edit,a.can_delete FROM admin_assignments a JOIN churches c ON c.id=a.church_id WHERE a.user_id=? ORDER BY c.name,a.module_key").bind(target.user_id).all();return out({assignments:rows.results},200,h)
}
if(adminPermRoute&&req.method==="PUT"){
 if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);
 let target=await env.DB.prepare("SELECT user_id FROM admin_accounts WHERE user_id=?").bind(adminPermRoute[1]).first();if(!target)return out({error:"Small Admin not found"},404,h);
 let b=await req.json(),items=Array.isArray(b.assignments)?b.assignments:[];if(items.length>100)return out({error:"Too many assignments"},400,h);
 const validModules=new Set(["dashboard","members","groups","attendance","events","songs","quotes","verses","quizzes","tests","finance","reports","notifications","settings","media","prayer_requests","donations"]);
 for(const a of items){if(!a.church_id||!validModules.has(a.module_key))return out({error:"Each permission needs a valid church and module"},400,h);let ch=await env.DB.prepare("SELECT id FROM churches WHERE id=?").bind(a.church_id).first();if(!ch)return out({error:"A selected church does not exist"},400,h)}
 let old=await env.DB.prepare("SELECT * FROM admin_assignments WHERE user_id=?").bind(target.user_id).all();
 let stmts=[env.DB.prepare("DELETE FROM admin_assignments WHERE user_id=?").bind(target.user_id)];
 for(const prior of old.results){stmts.push(env.DB.prepare("INSERT INTO permission_history(id,actor_user_id,target_user_id,church_id,module_key,action,before_json,after_json) VALUES(?,?,?,?,?,'REVOKE',?,NULL)").bind(uid(),u.id,target.user_id,prior.church_id,prior.module_key,JSON.stringify(prior)))}
 for(const a of items){stmts.push(env.DB.prepare("INSERT INTO admin_assignments(id,user_id,church_id,module_key,can_view,can_create,can_edit,can_delete) VALUES(?,?,?,?,?,?,?,?)").bind(uid(),target.user_id,a.church_id,a.module_key,a.can_view?1:0,a.can_create?1:0,a.can_edit?1:0,a.can_delete?1:0));stmts.push(env.DB.prepare("INSERT INTO permission_history(id,actor_user_id,target_user_id,church_id,module_key,action,before_json,after_json) VALUES(?,?,?,?,?,'REPLACE',?,?)").bind(uid(),u.id,target.user_id,a.church_id,a.module_key,null,JSON.stringify(a)))}
 try{await env.DB.batch(stmts)}catch{return out({error:"Permissions could not be saved; no changes were confirmed"},400,h)}
 await audit(env,u,"REPLACE_PERMISSIONS","small_admin",target.user_id,{previous_count:old.results.length,new_count:items.length},ip);return out({ok:true,count:items.length},200,h)
}

let contentNotifyRoute=p.match(/^\/api\/modules\/(events|songs|quotes|verses|quizzes|groups|media)\/([0-9a-f-]+)\/notify$/i);
if(contentNotifyRoute&&req.method==="POST"){
 const type=contentNotifyRoute[1].toLowerCase(),recordId=contentNotifyRoute[2];
 let resolved;
 try{resolved=await getNotificationContent(env,type,recordId);}
 catch(err){return out({error:err.message||"Published content could not be checked."},400,h)}
 const {audience_scope:scope,church_id:churchId,screen,title}=resolved;
 if(u.role!=="MAIN_ADMIN"){
  if(scope!=="CHURCH")return out({error:"Small Admins can notify only the selected church audience."},403,h);
  const contentPermission=await env.DB.prepare("SELECT can_view FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key=?").bind(u.id,churchId,type).first();
  const notifyPermission=await env.DB.prepare("SELECT can_create FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='notifications'").bind(u.id,churchId).first();
  if(!contentPermission?.can_view||!notifyPermission?.can_create)return out({error:"You need content viewing and notification creation permission for this church."},403,h);
 }
 const body=await req.json().catch(()=>({}));
 const message=clean(body.message,1000)||"New content has been shared with you. Tap to open it in Zion.";
 const id=uid(),record={id,church_id:churchId,title,message,recipient_scope:scope,target_screen:screen,target_item_id:recordId,target_item_title:title};
 if(u.role!=="MAIN_ADMIN"){
  try{
   await env.DB.prepare("INSERT INTO notification_requests(id,church_id,title,message,audience,status,requested_by,recipient_scope,target_screen,target_item_id,target_item_title) VALUES(?,?,?,?,?,'PENDING',?,?,?,?,?)")
    .bind(id,churchId,title,message,"CHURCH",u.id,scope,screen,recordId,title).run();
  }catch(err){return out({error:"Notification request could not be saved."},400,h)}
  await audit(env,u,"REQUEST_CONTENT_NOTIFICATION",type,recordId,{church_id:churchId,recipient_scope:scope,target_screen:screen,notification_id:id},ip);
  return out({ok:true,id,status:"PENDING",recipient_scope:scope,target_screen:screen,message:"Notification request sent to Main Admin for approval."},201,h);
 }
 try{
  await env.DB.prepare("INSERT INTO notification_requests(id,church_id,title,message,audience,status,requested_by,approved_by,recipient_scope,target_screen,target_item_id,target_item_title) VALUES(?,?,?,?,?,'SENDING',?,?, ?,?,?,?)")
   .bind(id,churchId,title,message,scope,u.id,u.id,scope,screen,recordId,title).run();
 }catch(err){return out({error:"Notification could not be prepared."},400,h)}
 try{
  const delivery=await dispatchPush(env,record),sentAt=new Date().toISOString();
  await env.DB.prepare("UPDATE notification_requests SET status=?,sent_count=?,failed_count=?,sent_at=?,delivery_error=? WHERE id=?")
   .bind(delivery.status,delivery.sent,delivery.failed,sentAt,delivery.failed?"Some devices could not receive the notification.":null,id).run();
  await audit(env,u,"NOTIFY_CONTENT",type,recordId,{notification_id:id,recipient_scope:scope,sent_count:delivery.sent,failed_count:delivery.failed,sent_at:sentAt},ip);
  return out({ok:true,id,...delivery,recipient_scope:scope,target_screen:screen,sent_at:sentAt},200,h);
 }catch(err){
  await env.DB.prepare("UPDATE notification_requests SET status='DELIVERY_FAILED',delivery_error=? WHERE id=?").bind(clean(err.message,500),id).run();
  return out({error:err.message||"FCM notification delivery failed. Check Firebase sender settings."},503,h);
 }
}
if(p==="/api/notifications/send"&&req.method==="POST"){
 const b=await req.json(),requestedChurch=clean(b.church_id,64),rawScope=String(b.recipient_scope|| (requestedChurch==="*"?"ALL":requestedChurch?"CHURCH":"ALL")).toUpperCase(),scope=rawScope,title=clean(b.title,120),message=clean(b.message,1000),screen=clean(b.target_screen,20).toLowerCase(),itemId=clean(b.target_item_id,100);
 if(!["CHURCH","ALL","OTHERS"].includes(scope)||!title||!message)return out({error:"Choose one church, All users or Others, then enter a notification title and message."},400,h);
 if(!["home","events","songs","quotes","quizzes","audiobooks","videos","verses","groups"].includes(screen))return out({error:"Choose a valid destination screen."},400,h);
 if(scope==="ALL"||scope==="OTHERS"){
  if(u.role!=="MAIN_ADMIN")return out({error:"Only Main Admin can send notifications to All users or Others."},403,h);
  if(itemId)return out({error:"Specific published items can only be linked to one church notification."},400,h);
 }else{
  if(!requestedChurch||requestedChurch==="*")return out({error:"Choose one church for this notification."},400,h);
  const church=await env.DB.prepare("SELECT id FROM churches WHERE id=? AND is_active=1 AND is_system=0").bind(requestedChurch).first();
  if(!church)return out({error:"The selected church is not active."},404,h);
  if(u.role!=="MAIN_ADMIN"){
   const permission=await env.DB.prepare("SELECT can_create FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='notifications'").bind(u.id,requestedChurch).first();
   if(!permission?.can_create)return out({error:"You do not have permission to create notification requests for this church."},403,h);
  }
 }
 const storedChurch=scope==="CHURCH"?requestedChurch:null;
 let targetTitle=null;if(itemId){try{targetTitle=(await resolveNotificationItem(env,requestedChurch,screen,itemId)).title}catch(err){return out({error:err.message||"The selected destination is unavailable."},400,h)}}
 const id=uid(),record={id,church_id:storedChurch,title,message,recipient_scope:scope,target_screen:screen,target_item_id:itemId||null,target_item_title:targetTitle};
 if(u.role!=="MAIN_ADMIN"){
  await env.DB.prepare("INSERT INTO notification_requests(id,church_id,title,message,audience,status,requested_by,recipient_scope,target_screen,target_item_id,target_item_title) VALUES(?,?,?,?,?,'PENDING',?,?,?,?,?)").bind(id,storedChurch,title,message,"CHURCH",u.id,scope,screen,itemId||null,targetTitle).run();
  await audit(env,u,"REQUEST_NOTIFICATION","notification_request",id,{church_id:storedChurch,recipient_scope:scope,target_screen:screen,target_item_id:itemId||null},ip);
  return out({ok:true,id,status:"PENDING",message:"Request sent to Main Admin for approval."},201,h);
 }
 try{
  await env.DB.prepare("INSERT INTO notification_requests(id,church_id,title,message,audience,status,requested_by,approved_by,recipient_scope,target_screen,target_item_id,target_item_title) VALUES(?,?,?,?,?,'SENDING',?,?, ?,?,?,?)").bind(id,storedChurch,title,message,scope==="CHURCH"?"CHURCH":"ALL",u.id,u.id,scope,screen,itemId||null,targetTitle).run();
 }catch(err){return out({error:"Notification could not be prepared."},400,h)}
 try{
  const delivery=await dispatchPush(env,record),sentAt=new Date().toISOString();
  await env.DB.prepare("UPDATE notification_requests SET status=?,sent_count=?,failed_count=?,sent_at=?,delivery_error=? WHERE id=?").bind(delivery.status,delivery.sent,delivery.failed,sentAt,delivery.failed?"Some devices could not receive the notification.":null,id).run();
  await audit(env,u,"SEND_NOTIFICATION","notification_request",id,{recipient_scope:scope,church_id:storedChurch,target_screen:screen,sent_count:delivery.sent,failed_count:delivery.failed,sent_at:sentAt},ip);
  return out({ok:true,id,...delivery,sent_at:sentAt,recipient_scope:scope},200,h);
 }catch(err){
  await env.DB.prepare("UPDATE notification_requests SET status='DELIVERY_FAILED',delivery_error=? WHERE id=?").bind(clean(err.message,500),id).run();
  return out({error:err.message||"FCM notification delivery failed. Check Firebase sender settings."},503,h);
 }
}
if(p==="/api/notifications"&&req.method==="GET"){
 if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);
 let rows=await env.DB.prepare("SELECT n.*,c.name church_name,u.name requester_name FROM notification_requests n LEFT JOIN churches c ON c.id=n.church_id LEFT JOIN users u ON u.id=n.requested_by ORDER BY CASE n.status WHEN 'PENDING' THEN 0 ELSE 1 END,n.created_at DESC LIMIT 250").all();return out({notifications:rows.results},200,h)
}
let notificationReview=p.match(/^\/api\/notifications\/([0-9a-f-]+)\/review$/i);
if(notificationReview&&req.method==="POST"){
 if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);
 let b=await req.json(),requestedStatus=["APPROVED","REJECTED"].includes(b.status)?b.status:"";if(!requestedStatus)return out({error:"Choose approve or reject"},400,h);
 let n=await env.DB.prepare("SELECT * FROM notification_requests WHERE id=? AND status='PENDING'").bind(notificationReview[1]).first();if(!n)return out({error:"Pending notification request not found"},404,h);
 let delivery={status:"REJECTED",sent:0,failed:0},finalStatus="REJECTED";
 if(requestedStatus==="APPROVED"){
  try{delivery=await dispatchPush(env,{recipient_scope:n.recipient_scope||"CHURCH",church_id:n.church_id,title:n.title,message:n.message,target_screen:n.target_screen||"home",target_item_id:n.target_item_id||null});}
  catch(err){return out({error:err.message||"FCM delivery failed. This request remains pending so it can be retried after Firebase is configured."},503,h)}
  finalStatus=delivery.status;
  const sentAt=new Date().toISOString();
  delivery.sent_at=sentAt;
  await env.DB.prepare("UPDATE notification_requests SET status=?,approved_by=?,sent_count=?,failed_count=?,sent_at=?,delivery_error=? WHERE id=?").bind(finalStatus,u.id,delivery.sent,delivery.failed,sentAt,delivery.failed?"Some devices could not receive the notification.":null,n.id).run();
 }else{
  await env.DB.prepare("UPDATE notification_requests SET status='REJECTED',approved_by=? WHERE id=?").bind(u.id,n.id).run();
 }
 await env.DB.prepare("INSERT INTO approvals(id,church_id,request_type,request_id,status,requested_by,reviewed_by,review_note,reviewed_at) VALUES(?,?, 'NOTIFICATION',?,?,?,?,?,strftime('%Y-%m-%dT%H:%M:%fZ','now'))").bind(uid(),n.church_id,n.id,requestedStatus,n.requested_by,u.id,clean(b.review_note,500)||null).run();
 await audit(env,u,"NOTIFICATION_"+requestedStatus,"notification_request",n.id,{review_note:clean(b.review_note,500),sent_count:delivery.sent,failed_count:delivery.failed,sent_at:delivery.sent_at||null},ip);
 return out({ok:true,status:finalStatus,delivery},200,h);
}
if(p==="/api/transfers"&&req.method==="GET"){
 if(sheetsEnabled(env)){try{let rows;if(u.role==="MAIN_ADMIN")rows=await env.DB.prepare("SELECT * FROM member_transfers ORDER BY created_at DESC LIMIT 250").all();else rows=await env.DB.prepare("SELECT * FROM member_transfers WHERE (from_church_id IN(SELECT church_id FROM admin_assignments WHERE user_id=? AND module_key='members' AND can_view=1) OR to_church_id IN(SELECT church_id FROM admin_assignments WHERE user_id=? AND module_key='members' AND can_view=1)) ORDER BY created_at DESC LIMIT 250").bind(u.id,u.id).all();const list=rows.results||[],ids=[...new Set(list.map(x=>x.member_id))],memberRows=ids.length?(await sheetsCall(env,"getMany",{table:"Members",ids})).items||[]:[],churchRows=(await env.DB.prepare("SELECT id,name FROM churches").all()).results||[],membersById=Object.fromEntries(memberRows.map(x=>[x.id,x])),churchesById=Object.fromEntries(churchRows.map(x=>[x.id,x.name]));return out({transfers:list.map(x=>({...x,member_name:membersById[x.member_id]?.name||"Unknown member",from_church_name:churchesById[x.from_church_id]||"",to_church_name:churchesById[x.to_church_id]||""}))},200,h)}catch(err){return out({error:err.message||"Transfer records could not be loaded"},503,h)}}
 let rows;if(u.role==="MAIN_ADMIN")rows=await env.DB.prepare("SELECT t.*,m.name member_name,fc.name from_church_name,tc.name to_church_name FROM member_transfers t JOIN members m ON m.id=t.member_id JOIN churches fc ON fc.id=t.from_church_id JOIN churches tc ON tc.id=t.to_church_id ORDER BY t.created_at DESC LIMIT 250").all();
 else rows=await env.DB.prepare("SELECT t.*,m.name member_name,fc.name from_church_name,tc.name to_church_name FROM member_transfers t JOIN members m ON m.id=t.member_id JOIN churches fc ON fc.id=t.from_church_id JOIN churches tc ON tc.id=t.to_church_id WHERE (t.from_church_id IN(SELECT church_id FROM admin_assignments WHERE user_id=? AND module_key='members' AND can_view=1) OR t.to_church_id IN(SELECT church_id FROM admin_assignments WHERE user_id=? AND module_key='members' AND can_view=1)) ORDER BY t.created_at DESC LIMIT 250").bind(u.id,u.id).all();return out({transfers:rows.results},200,h)
}
if(p==="/api/transfers"&&req.method==="POST"){
 let b=await req.json(),member,to=clean(b.to_church_id,64);if(sheetsEnabled(env)){try{member=(await sheetsCall(env,"get",{table:"Members",id:clean(b.member_id,64)})).item}catch(err){return out({error:err.message||"Google Sheets storage unavailable"},503,h)}}else member=await env.DB.prepare("SELECT id,church_id,status FROM members WHERE id=? AND status='ACTIVE'").bind(clean(b.member_id,64)).first();if(member&&String(member.status||"ACTIVE").toUpperCase()!=="ACTIVE")member=null;
 if(!member||!to||member.church_id===to)return out({error:"Choose a valid member and a different receiving church"},400,h);
 if(u.role!=="MAIN_ADMIN"){let perm=await env.DB.prepare("SELECT can_edit FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='members'").bind(u.id,member.church_id).first();if(!perm?.can_edit)return out({error:"You cannot request transfers for this member"},403,h)}
 let dest=await env.DB.prepare("SELECT id FROM churches WHERE id=? AND is_active=1").bind(to).first();if(!dest)return out({error:"Receiving church is unavailable"},400,h);
 let pending=await env.DB.prepare("SELECT id FROM member_transfers WHERE member_id=? AND status='PENDING'").bind(member.id).first();if(pending)return out({error:"This member already has a pending transfer"},409,h);
 let id=uid();await env.DB.prepare("INSERT INTO member_transfers(id,member_id,from_church_id,to_church_id,reason,requested_by) VALUES(?,?,?,?,?,?)").bind(id,member.id,member.church_id,to,clean(b.reason,500)||null,u.id).run();await audit(env,u,"REQUEST_TRANSFER","member_transfer",id,{from_church_id:member.church_id,to_church_id:to},ip);return out({ok:true,id,status:"PENDING"},201,h)
}
let transferReview=p.match(/^\/api\/transfers\/([0-9a-f-]+)\/review$/i);
if(transferReview&&req.method==="POST"){
 let b=await req.json(),t=await env.DB.prepare("SELECT * FROM member_transfers WHERE id=? AND status='PENDING'").bind(transferReview[1]).first();if(!t)return out({error:"Pending transfer not found"},404,h);
 if(u.role!=="MAIN_ADMIN"){let perm=await env.DB.prepare("SELECT can_edit FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='members'").bind(u.id,t.to_church_id).first();if(!perm?.can_edit)return out({error:"Only receiving church members admin or Main Admin can review"},403,h)}
 let status=["APPROVED","REJECTED"].includes(b.status)?b.status:"";if(!status)return out({error:"Choose approve or reject"},400,h);
 if(status==="APPROVED"){let current;if(sheetsEnabled(env)){try{current=(await sheetsCall(env,"get",{table:"Members",id:t.member_id})).item}catch(err){return out({error:err.message||"Google Sheets storage unavailable"},503,h)}}else current=await env.DB.prepare("SELECT church_id FROM members WHERE id=?").bind(t.member_id).first();if(!current||current.church_id!==t.from_church_id)return out({error:"Member church changed; transfer is no longer valid"},409,h);if(sheetsEnabled(env)){try{await sheetsCall(env,"moveMember",{id:t.member_id,to_church_id:t.to_church_id})}catch(err){return out({error:err.message||"Member transfer could not be applied"},409,h)}}else await env.DB.prepare("UPDATE members SET church_id=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(t.to_church_id,t.member_id).run()}
 await env.DB.prepare("UPDATE member_transfers SET status=?,approved_by=? WHERE id=?").bind(status,u.id,t.id).run();await audit(env,u,"TRANSFER_"+status,"member_transfer",t.id,{member_id:t.member_id,from:t.from_church_id,to:t.to_church_id},ip);return out({ok:true,status},200,h)
}
if(p==="/api/access-requests"&&req.method==="GET"){if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);let rows=await env.DB.prepare("SELECT r.*,u.name user_name,u.email,c.name church_name FROM access_requests r JOIN users u ON u.id=r.user_id JOIN churches c ON c.id=r.church_id ORDER BY CASE r.status WHEN 'PENDING' THEN 0 ELSE 1 END,r.created_at DESC LIMIT 250").all();return out({requests:rows.results},200,h)}
if(p==="/api/access-requests"&&req.method==="POST"){let b=await req.json();if(!b.church_id||!b.module_key)return out({error:"Church and module are required"},400,h);let existing=await env.DB.prepare("SELECT id FROM access_requests WHERE user_id=? AND church_id=? AND module_key=? AND status='PENDING'").bind(u.id,b.church_id,b.module_key).first();if(existing)return out({error:"A request is already pending"},409,h);let id=uid();await env.DB.prepare("INSERT INTO access_requests(id,user_id,church_id,module_key,reason) VALUES(?,?,?,?,?)").bind(id,u.id,b.church_id,clean(b.module_key,40),clean(b.reason,500)||null).run();await audit(env,u,"REQUEST_ACCESS","access_request",id,{church_id:b.church_id,module_key:b.module_key},ip);return out({ok:true,id},201,h)}
let review=p.match(/^\/api\/access-requests\/([0-9a-f-]+)\/review$/i);if(review&&req.method==="POST"){if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);let b=await req.json(),status=b.status==="APPROVED"?"APPROVED":b.status==="REJECTED"?"REJECTED":"";if(!status)return out({error:"Choose approve or reject"},400,h);let r=await env.DB.prepare("SELECT * FROM access_requests WHERE id=? AND status='PENDING'").bind(review[1]).first();if(!r)return out({error:"Pending request not found"},404,h);await env.DB.prepare("UPDATE access_requests SET status=?,reviewed_by=?,review_note=?,reviewed_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(status,u.id,clean(b.review_note,500)||null,r.id).run();if(status==="APPROVED"){let actions=JSON.parse(r.requested_actions||'["view"]');await env.DB.prepare("INSERT INTO admin_assignments(id,user_id,church_id,module_key,can_view,can_create,can_edit,can_delete) VALUES(?,?,?,?,?,?,?,?) ON CONFLICT(user_id,church_id,module_key) DO UPDATE SET can_view=excluded.can_view").bind(uid(),r.user_id,r.church_id,r.module_key,1,actions.includes("create")?1:0,actions.includes("edit")?1:0,actions.includes("delete")?1:0).run()}await audit(env,u,status,"access_request",r.id,{review_note:b.review_note||null},ip);return out({ok:true,status},200,h)}

if(p==="/api/dashboard"&&req.method==="GET"){if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);let stats=await env.DB.prepare("SELECT (SELECT COUNT(*) FROM churches WHERE is_system=0) totalChurches,(SELECT COUNT(*) FROM churches WHERE is_active=1 AND is_system=0) activeChurches,(SELECT COUNT(*) FROM churches WHERE is_active=0 AND is_system=0) inactiveChurches,(SELECT COUNT(*) FROM members WHERE status='ACTIVE') totalMembers,(SELECT COUNT(*) FROM admin_accounts a JOIN users u ON u.id=a.user_id WHERE a.role='SMALL_ADMIN' AND a.is_active=1 AND u.is_active=1) activeSmallAdmins,(SELECT COUNT(*) FROM access_requests WHERE status='PENDING') pendingAccessRequests,(SELECT COUNT(*) FROM member_transfers WHERE status='PENDING') pendingTransfers,(SELECT COUNT(*) FROM notification_requests WHERE status='PENDING') pendingNotifications").first(),a=await env.DB.prepare("SELECT action,entity_type,created_at FROM audit_logs ORDER BY created_at DESC LIMIT 8").all();if(sheetsEnabled(env)){try{const d=await sheetsCall(env,"list",{table:"Members",filters:{status:"ACTIVE"},limit:1});stats.totalMembers=d.total||0}catch(err){return out({error:err.message||"Member totals could not be loaded"},503,h)}}return out({stats,recentActivity:a.results},200,h)}
if(p==="/api/churches"&&req.method==="GET"){let q=clean(url.searchParams.get("q"),100),s=url.searchParams.get("status"),sql="SELECT id,name,code,email,phone,city,state,country,is_active,created_at FROM churches WHERE is_system=0 AND (name LIKE ? OR code LIKE ? OR city LIKE ?)",args=["%"+q+"%","%"+q+"%","%"+q+"%"];if(u.role!=="MAIN_ADMIN"){sql+=" AND id IN (SELECT church_id FROM admin_assignments WHERE user_id=? AND (can_view=1 OR can_create=1 OR can_edit=1))";args.push(u.id)}if(s==="active"||s==="inactive"){sql+=" AND is_active=?";args.push(s==="active"?1:0)}sql+=" ORDER BY name COLLATE NOCASE LIMIT 250";let r=await env.DB.prepare(sql).bind(...args).all();return out({churches:r.results},200,h)}
if(p==="/api/churches"&&req.method==="POST"){if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);let b=await req.json(),name=clean(b.name,120),code=clean(b.code,24).toUpperCase();if(name.length<2||!/^[A-Z0-9_-]{2,24}$/.test(code))return out({error:"Enter a church name and unique code (2–24 letters/numbers)"},400,h);let id=uid();try{await env.DB.prepare("INSERT INTO churches(id,name,code,email,phone,city,state,country,is_active,created_by,updated_by) VALUES(?,?,?,?,?,?,?,?,?,?,?)").bind(id,name,code,clean(b.email,190)||null,clean(b.phone,40)||null,clean(b.city,100)||null,clean(b.state,100)||null,clean(b.country,80)||"India",b.is_active===false?0:1,u.id,u.id).run()}catch{return out({error:"Could not create church; its code may already exist"},409,h)}await audit(env,u,"CREATE","church",id,{name,code},ip);return out({ok:true,id},201,h)}
let m=p.match(/^\/api\/churches\/([0-9a-f-]+)$/i);if(m&&req.method==="PUT"){if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);let b=await req.json(),name=clean(b.name,120),code=clean(b.code,24).toUpperCase();if(name.length<2||!/^[A-Z0-9_-]{2,24}$/.test(code))return out({error:"Enter a valid name and code"},400,h);try{let r=await env.DB.prepare("UPDATE churches SET name=?,code=?,email=?,phone=?,city=?,state=?,country=?,is_active=?,updated_by=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(name,code,clean(b.email,190)||null,clean(b.phone,40)||null,clean(b.city,100)||null,clean(b.state,100)||null,clean(b.country,80)||"India",b.is_active===false?0:1,u.id,m[1]).run();if(!r.meta.changes)return out({error:"Church not found"},404,h)}catch{return out({error:"Could not update church; its code may already exist"},409,h)}await audit(env,u,"UPDATE","church",m[1],{name,code},ip);return out({ok:true},200,h)}

const moduleDefs={
members:{table:"members",fields:["church_id","member_code","name","email","phone","gender","date_of_birth","address","city","status","joined_at"]},
groups:{table:"groups_data",fields:["church_id","audience_scope","name","description","leader_member_id","meeting_day","meeting_time","is_active"]},
attendance:{table:"attendance_sessions",fields:["church_id","title","session_date","service_name"]},
events:{table:"events",fields:["church_id","audience_scope","title","description","start_at","end_at","venue","status"]},
songs:{table:"songs",fields:["church_id","audience_scope","title","language","lyrics","audio_url","video_url","status"]},
quotes:{table:"quotes",fields:["church_id","audience_scope","quote_text","author","language","status"]},
verses:{table:"daily_verses",fields:["church_id","audience_scope","verse_date","reference","text","language","status"]},
quizzes:{table:"quizzes",fields:["church_id","audience_scope","title","activity_type","description","question_text","answer_options","correct_answer","game_style","status","starts_at","ends_at"]},
donations:{table:"donation_settings",fields:["church_id","upi_vpa","payee_name","donation_note","suggested_amounts_json","status"]},
 media:{table:"media_library",fields:["church_id","audience_scope","title","media_type","description","author","language","cover_image_url","media_url","external_url","duration_seconds","status"]},
 prayer_requests:{table:"prayer_requests",fields:["church_id","display_name","request_text","requester_email","requester_phone","requester_city","category","urgency","preferred_contact","is_private","status","review_note"]},
finance:{table:"finance_entries",fields:["church_id","entry_type","category","amount_minor","currency","entry_date","description","event_id"]},
notifications:{table:"notification_requests",fields:["church_id","title","message","recipient_scope","target_screen","target_item_id","target_item_title","status","sent_count","failed_count"]},
approvals:{table:"approvals",fields:["church_id","request_type","request_id","review_note"]},
transfers:{table:"member_transfers",fields:["member_id","from_church_id","to_church_id","reason"]},
assignments:{table:"admin_assignments",fields:["user_id","church_id","module_key","can_view","can_create","can_edit","can_delete"]}
};
const sheetsModuleTables={events:"Events",songs:"Songs",quotes:"Quotes"};
const audienceModules=new Set(["groups","events","songs","quotes","verses","quizzes","media"]);
async function getSheetContentAudience(type,records){
 const ids=records.map(x=>String(x.id||"")).filter(Boolean);
 if(!ids.length)return new Map();
 const rows=await env.DB.prepare("SELECT record_id,audience_scope,anchor_church_id FROM content_audiences WHERE record_type=?").bind(type).all();
 return new Map((rows.results||[]).filter(x=>ids.includes(String(x.record_id))).map(x=>[String(x.record_id),x]));
}
if(p==="/api/finance/events"&&req.method==="GET"){
 const churchId=url.searchParams.get("church_id")||"";
 if(!churchId)return out({error:"Choose a church to load its events"},400,h);
 const allChurches=churchId==="*";
 if(allChurches&&u.role!=="MAIN_ADMIN")return out({error:"Only Main Admin can view finance across all churches."},403,h);
 if(!allChurches&&u.role!=="MAIN_ADMIN"){
  const perm=await env.DB.prepare("SELECT can_view,can_create FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key='finance'").bind(u.id,churchId).first();
  if(!perm||!(perm.can_view||perm.can_create))return out({error:"Access denied for this church's finance records"},403,h);
 }
 const totalsSql="SELECT COUNT(*) AS entry_count,COALESCE(SUM(CASE WHEN entry_type='INCOME' THEN amount_minor ELSE 0 END),0) income_minor,COALESCE(SUM(CASE WHEN entry_type='EXPENSE' THEN amount_minor ELSE 0 END),0) expense_minor,COALESCE(SUM(CASE WHEN (event_id IS NULL OR event_id='') AND entry_type='INCOME' THEN amount_minor ELSE 0 END),0) general_income_minor,COALESCE(SUM(CASE WHEN (event_id IS NULL OR event_id='') AND entry_type='EXPENSE' THEN amount_minor ELSE 0 END),0) general_expense_minor,SUM(CASE WHEN event_id IS NULL OR event_id='' THEN 1 ELSE 0 END) general_count FROM finance_entries";
 const totalRow=allChurches?await env.DB.prepare(totalsSql).first():await env.DB.prepare(totalsSql+" WHERE church_id=?").bind(churchId).first();
 const totals={
  entry_count:Number(totalRow?.entry_count||0),
  income_minor:Number(totalRow?.income_minor||0),
  expense_minor:Number(totalRow?.expense_minor||0),
  balance_minor:Number(totalRow?.income_minor||0)-Number(totalRow?.expense_minor||0),
  general_count:Number(totalRow?.general_count||0),
  general_income_minor:Number(totalRow?.general_income_minor||0),
  general_expense_minor:Number(totalRow?.general_expense_minor||0),
  general_balance_minor:Number(totalRow?.general_income_minor||0)-Number(totalRow?.general_expense_minor||0)
 };
 const churchRows=await env.DB.prepare("SELECT id,name FROM churches WHERE is_system=0").all();
 const churchNames=new Map((churchRows.results||[]).map(x=>[String(x.id),x.name||""]));
 if(sheetsEnabled(env)){
  try{
   const d=await sheetsCall(env,"list",{table:"Events",filters:allChurches?{}:{church_id:churchId},sort_by:"start_at",direction:"desc",limit:500});
   const items=(d.items||[]).filter(x=>["PUBLISHED","DRAFT","ACTIVE","COMPLETED","ARCHIVED"].includes(String(x.status||"").toUpperCase())).map(x=>({id:x.id,title:x.title,start_at:x.start_at||null,end_at:x.end_at||null,church_id:x.church_id||null,church_name:churchNames.get(String(x.church_id||""))||""}));
   const sumsSql="SELECT event_id,SUM(CASE WHEN entry_type='INCOME' THEN amount_minor ELSE 0 END) income_minor,SUM(CASE WHEN entry_type='EXPENSE' THEN amount_minor ELSE 0 END) expense_minor FROM finance_entries WHERE event_id IS NOT NULL AND event_id<>''"+(allChurches?"":" AND church_id=?")+" GROUP BY event_id";
   const sums=allChurches?await env.DB.prepare(sumsSql).all():await env.DB.prepare(sumsSql).bind(churchId).all();
   const byEvent=new Map((sums.results||[]).map(x=>[String(x.event_id),x]));
   const enriched=items.map(event=>{const sum=byEvent.get(String(event.id))||{};const income=Number(sum.income_minor||0),expense=Number(sum.expense_minor||0),endMs=Date.parse(event.end_at||"");return {...event,income_minor:income,expense_minor:expense,balance_minor:income-expense,event_ended:Number.isFinite(endMs)&&Date.now()>=endMs};});
   return out({items:enriched,totals},200,h);
  }catch(err){return out({error:err.message||"Could not load events from Google Sheets"},503,h)}
 }
 const eventsSql="SELECT e.id,e.title,e.start_at,e.end_at,e.church_id,c.name church_name FROM events e LEFT JOIN churches c ON c.id=e.church_id WHERE e.status IN ('PUBLISHED','DRAFT','ACTIVE','COMPLETED','ARCHIVED')"+(allChurches?"":" AND e.church_id=?")+" ORDER BY e.start_at DESC LIMIT 500";
 const rows=allChurches?await env.DB.prepare(eventsSql).all():await env.DB.prepare(eventsSql).bind(churchId).all();
 const sumsSql="SELECT event_id,SUM(CASE WHEN entry_type='INCOME' THEN amount_minor ELSE 0 END) income_minor,SUM(CASE WHEN entry_type='EXPENSE' THEN amount_minor ELSE 0 END) expense_minor FROM finance_entries WHERE event_id IS NOT NULL AND event_id<>''"+(allChurches?"":" AND church_id=?")+" GROUP BY event_id";
 const sums=allChurches?await env.DB.prepare(sumsSql).all():await env.DB.prepare(sumsSql).bind(churchId).all();
 const byEvent=new Map((sums.results||[]).map(x=>[String(x.event_id),x]));
 const items=(rows.results||[]).map(event=>{const sum=byEvent.get(String(event.id))||{};const income=Number(sum.income_minor||0),expense=Number(sum.expense_minor||0),endMs=Date.parse(event.end_at||"");return {...event,income_minor:income,expense_minor:expense,balance_minor:income-expense,event_ended:Number.isFinite(endMs)&&Date.now()>=endMs};});
 return out({items,totals},200,h);
}

let mm=p.match(/^\/api\/modules\/([a-z]+)$/);
if(mm&&moduleDefs[mm[1]]){
 const key=mm[1],def=moduleDefs[key];
 if(key==="donations"&&u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);
 let scopedChurch=null;
 if(u.role!=="MAIN_ADMIN"){
  if(["assignments","approvals"].includes(key))return out({error:"Access denied"},403,h);
  scopedChurch=url.searchParams.get("church_id");
  if(req.method==="POST"){
   const body=await req.clone().json().catch(()=>({}));
   if(audienceModules.has(key)&&String(body.audience_scope||"CHURCH").toUpperCase()!=="CHURCH")return out({error:"Small Admins can publish only to their assigned church."},403,h);
   scopedChurch=body.church_id||body.from_church_id||scopedChurch;
  }
  if(!scopedChurch)return out({error:"Choose an assigned church"},403,h);
  const permission=await env.DB.prepare("SELECT can_view,can_create FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key=?").bind(u.id,scopedChurch,key).first();
  if(!permission||!(req.method==="GET"?permission.can_view:permission.can_create))return out({error:"Access denied for this church or module"},403,h);
 }
 if(req.method==="GET"){
  const requested=url.searchParams.get("church_id")|| (u.role!=="MAIN_ADMIN"?scopedChurch:null);
  let rows;
  if(sheetsModuleTables[key]&&sheetsEnabled(env)){
   try{
    const d=await sheetsCall(env,"list",{table:sheetsModuleTables[key],limit:1000,sort_by:"created_at",direction:"desc"});
    const metadata=await env.DB.prepare("SELECT record_id,audience_scope,anchor_church_id FROM content_audiences WHERE record_type=?").bind(key).all();
    const map=new Map((metadata.results||[]).map(x=>[String(x.record_id),x]));
    let items=(d.items||[]).map(item=>{
     const meta=map.get(String(item.id)),scope=String(meta?.audience_scope||"CHURCH").toUpperCase();
     const churchId=scope==="CHURCH"?(meta?.anchor_church_id||item.church_id):null;
     return {...item,audience_scope:scope,church_id:churchId};
    });
    if(requested&&requested!=="*")items=items.filter(item=>item.audience_scope==="ALL"||(item.audience_scope==="CHURCH"&&String(item.church_id)===String(requested)));
    if(u.role!=="MAIN_ADMIN")items=items.filter(item=>item.audience_scope==="ALL"||(item.audience_scope==="CHURCH"&&String(item.church_id)===String(scopedChurch)));
    return out({items:items.slice(0,200)},200,h);
   }catch(err){return out({error:err.message||"Google Sheets storage unavailable"},503,h)}
  }
  if(key==="quotes"&&!sheetsEnabled(env))return out({error:"Quotes storage is not configured yet"},503,h);
  if(key==="transfers"){
   if(u.role==="MAIN_ADMIN"&&requested&&requested!=="*")rows=await env.DB.prepare("SELECT * FROM "+def.table+" WHERE from_church_id=? OR to_church_id=? ORDER BY created_at DESC LIMIT 200").bind(requested,requested).all();
   else if(u.role==="MAIN_ADMIN")rows=await env.DB.prepare("SELECT * FROM "+def.table+" ORDER BY created_at DESC LIMIT 200").all();
   else rows=await env.DB.prepare("SELECT * FROM "+def.table+" WHERE from_church_id=? OR to_church_id=? ORDER BY created_at DESC LIMIT 200").bind(scopedChurch,scopedChurch).all();
  }else if(key==="finance"&&u.role==="MAIN_ADMIN"&&requested&&requested!=="*")rows=await env.DB.prepare("SELECT f.*,e.title AS event_title FROM finance_entries f LEFT JOIN events e ON e.id=f.event_id WHERE f.church_id=? ORDER BY f.created_at DESC LIMIT 200").bind(requested).all();
  else if(key==="finance"&&u.role==="MAIN_ADMIN")rows=await env.DB.prepare("SELECT f.*,e.title AS event_title FROM finance_entries f LEFT JOIN events e ON e.id=f.event_id ORDER BY f.created_at DESC LIMIT 200").all();
  else if(key==="finance")rows=await env.DB.prepare("SELECT f.*,e.title AS event_title FROM finance_entries f LEFT JOIN events e ON e.id=f.event_id WHERE f.church_id=? ORDER BY f.created_at DESC LIMIT 200").bind(scopedChurch).all();
  else if(key==="prayer_requests"&&u.role==="MAIN_ADMIN"&&requested&&requested!=="*")rows=await env.DB.prepare("SELECT * FROM prayer_requests WHERE church_id=? OR church_id=? ORDER BY created_at DESC LIMIT 200").bind(requested,SYSTEM_CHURCH_ID).all();
  else if(key==="notifications"&&u.role==="MAIN_ADMIN"&&requested&&requested!=="*")rows=await env.DB.prepare("SELECT * FROM notification_requests WHERE church_id=? OR recipient_scope='ALL' ORDER BY created_at DESC LIMIT 200").bind(requested).all();
  else if(u.role==="MAIN_ADMIN"&&requested&&requested!=="*"&&audienceModules.has(key))rows=await env.DB.prepare("SELECT * FROM "+def.table+" WHERE church_id=? OR audience_scope='ALL' ORDER BY created_at DESC LIMIT 200").bind(requested).all();
  else if(u.role==="MAIN_ADMIN"&&requested&&requested!=="*")rows=await env.DB.prepare("SELECT * FROM "+def.table+" WHERE church_id=? ORDER BY created_at DESC LIMIT 200").bind(requested).all();
  else if(u.role==="MAIN_ADMIN")rows=await env.DB.prepare("SELECT * FROM "+def.table+" ORDER BY created_at DESC LIMIT 200").all();
  else if(audienceModules.has(key))rows=await env.DB.prepare("SELECT * FROM "+def.table+" WHERE church_id=? OR audience_scope='ALL' ORDER BY created_at DESC LIMIT 200").bind(scopedChurch).all();
  else rows=await env.DB.prepare("SELECT * FROM "+def.table+" WHERE church_id=? ORDER BY created_at DESC LIMIT 200").bind(scopedChurch).all();
  if(key==="finance"&&sheetsEnabled(env)){
   try{
    const filters=requested&&requested!=="*"?{church_id:requested}:{};
    const eventData=await sheetsCall(env,"list",{table:"Events",filters,limit:500,sort_by:"start_at",direction:"desc"});
    const titles=new Map((eventData.items||[]).map(x=>[String(x.id),x.title||""]));
    rows.results=(rows.results||[]).map(item=>({...item,event_title:item.event_id?titles.get(String(item.event_id))||null:null}));
   }catch(err){return out({error:err.message||"Finance records loaded, but event titles could not be retrieved"},503,h)}
  }
  if(key==="quizzes"){
   for(const quiz of (rows.results||[])){
    const questions=await env.DB.prepare("SELECT id,position,question_text,question_type,answer_options,correct_answer,points,explanation FROM quiz_questions WHERE quiz_id=? ORDER BY position").bind(quiz.id).all();
    quiz.questions=(questions.results||[]).map(q=>{let options=[];try{options=JSON.parse(q.answer_options||"[]")}catch{options=String(q.answer_options||"").split(/\r?\n/).filter(Boolean)}return {...q,answer_options:options}});
   }
  }
  return out({items:rows.results||[]},200,h);
 }
 if(req.method==="POST"){
  if(["members","attendance","transfers","assignments","approvals"].includes(key))return out({error:"Use the dedicated management workflow for this module"},400,h);
  if(key==="quizzes"){
   const b=await req.json(),title=clean(b.title,180),audienceScope=String(b.audience_scope||"CHURCH").toUpperCase(),requestedChurch=clean(b.church_id||scopedChurch,64),questions=Array.isArray(b.questions)?b.questions:[];
   if(!["CHURCH","ALL","OTHERS"].includes(audienceScope))return out({error:"Choose one church, all churches or Others."},400,h);
   if(audienceScope!=="CHURCH"&&u.role!=="MAIN_ADMIN")return out({error:"Only Main Admin can publish to All churches or Others."},403,h);
   const churchId=audienceScope==="CHURCH"?requestedChurch:SYSTEM_CHURCH_ID;
   if(!title||(audienceScope==="CHURCH"&&!churchId)||questions.length<1||questions.length>50)return out({error:"A quiz needs a title, audience and between 1 and 50 questions."},400,h);
   if(audienceScope==="CHURCH"){const church=await env.DB.prepare("SELECT id FROM churches WHERE id=? AND is_active=1 AND is_system=0").bind(churchId).first();if(!church)return out({error:"Choose an active church."},400,h)}
   const checked=[];
   for(let i=0;i<questions.length;i++){
    const q=questions[i]||{},questionText=clean(q.question_text||q.question,2000),type=String(q.question_type||"MCQ").toUpperCase();
    const options=Array.isArray(q.answer_options)?q.answer_options.map(x=>clean(String(x),200)).filter(Boolean):[];
    const correct=clean(q.correct_answer,500),points=Math.max(1,Math.min(100,Number(q.points)||1));
    if(!questionText||!["MCQ","TRUE_FALSE","TEXT"].includes(type)||!correct)return out({error:"Question "+(i+1)+" needs text, a supported type and a correct answer."},400,h);
    if(type==="MCQ"&&options.length<2)return out({error:"Question "+(i+1)+" needs at least two answer choices."},400,h);
    if(type==="TRUE_FALSE"&&options.length===0)options.push("True","False");
    if(type==="TRUE_FALSE"&&options.length!==2)return out({error:"True/False questions need exactly two choices."},400,h);
    if(type==="TRUE_FALSE"&&!options.some(x=>x.toLowerCase()===correct.toLowerCase()))return out({error:"The correct answer must be True or False."},400,h);
    if(type==="MCQ"&&!options.some(x=>x.toLowerCase()===correct.toLowerCase()||x.toLowerCase().startsWith(correct.toLowerCase()+". ")))return out({error:"The correct answer for question "+(i+1)+" must match one of its choices."},400,h);
    checked.push({questionText,type,options,correct,points,explanation:clean(q.explanation,1000)});
   }
   const id=uid(),first=checked[0],starts=clean(b.starts_at,40),ends=clean(b.ends_at,40),status=["DRAFT","PUBLISHED","ARCHIVED"].includes(String(b.status).toUpperCase())?String(b.status).toUpperCase():"DRAFT";
   try{
    await env.DB.prepare("INSERT INTO quizzes(id,church_id,audience_scope,title,activity_type,description,question_text,answer_options,correct_answer,game_style,status,starts_at,ends_at) VALUES(?,?,?,?,'MULTI',?,?,?,?,?,?,?,?)")
     .bind(id,churchId,audienceScope,title,clean(b.description,2000)||null,first.questionText,first.options.join("\n"),first.correct,null,status,starts||null,ends||null).run();
    await env.DB.batch(checked.map((q,index)=>env.DB.prepare("INSERT INTO quiz_questions(id,quiz_id,position,question_text,question_type,answer_options,correct_answer,points,explanation) VALUES(?,?,?,?,?,?,?,?,?)")
     .bind(uid(),id,index+1,q.questionText,q.type,JSON.stringify(q.options),q.correct,q.points,q.explanation||null)));
   }catch(err){return out({error:"The quiz could not be saved. Check the audience, questions and choices."},400,h)}
   await audit(env,u,"CREATE","quiz",id,{questions:checked.length,audience_scope:audienceScope},ip);
   return out({ok:true,id,question_count:checked.length,audience_scope:audienceScope},201,h);
  }
  if(key==="donations"){
   if(u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);
   const b=await req.json(),audienceScope=String(b.audience_scope||"CHURCH").toUpperCase(),requestedChurch=clean(b.church_id,64),vpa=clean(b.upi_vpa,128),payee=clean(b.payee_name,100);
   if(!["CHURCH","ALL","OTHERS"].includes(audienceScope)||!/^[-A-Za-z0-9._]{2,128}@[A-Za-z0-9.-]{2,64}$/.test(vpa)||payee.length<2)return out({error:"Choose an audience, enter a valid UPI ID and payee name."},400,h);
   if(audienceScope==="CHURCH"){const church=await env.DB.prepare("SELECT id FROM churches WHERE id=? AND is_active=1 AND is_system=0").bind(requestedChurch).first();if(!church)return out({error:"Choose an active church."},400,h)}
   const churchIds=audienceScope==="CHURCH"?[requestedChurch]:audienceScope==="OTHERS"?[SYSTEM_CHURCH_ID]:[...(await env.DB.prepare("SELECT id FROM churches WHERE is_active=1 AND is_system=0").all()).results.map(x=>x.id),SYSTEM_CHURCH_ID];
   const amounts=Array.isArray(b.suggested_amounts)?b.suggested_amounts.map(Number).filter(x=>Number.isInteger(x)&&x>=1&&x<=100000):[100,200,500,1000];
   const statements=[];
   for(const churchId of churchIds){
    const existing=await env.DB.prepare("SELECT id FROM donation_settings WHERE church_id=?").bind(churchId).first();
    if(existing)statements.push(env.DB.prepare("UPDATE donation_settings SET upi_vpa=?,payee_name=?,donation_note=?,suggested_amounts_json=?,status=?,updated_by=?,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id=?").bind(vpa,payee,clean(b.donation_note,120)||"Donation to Zion Gospel Ministries",JSON.stringify(amounts),b.status==="INACTIVE"?"INACTIVE":"ACTIVE",u.id,existing.id));
    else statements.push(env.DB.prepare("INSERT INTO donation_settings(id,church_id,upi_vpa,payee_name,donation_note,suggested_amounts_json,status,updated_by) VALUES(?,?,?,?,?,?,?,?)").bind(uid(),churchId,vpa,payee,clean(b.donation_note,120)||"Donation to Zion Gospel Ministries",JSON.stringify(amounts),b.status==="INACTIVE"?"INACTIVE":"ACTIVE",u.id));
   }
   if(statements.length)await env.DB.batch(statements);
   await audit(env,u,"UPDATE","donation_settings",audienceScope==="CHURCH"?requestedChurch:audienceScope,{upi_vpa:vpa,audience_scope:audienceScope},ip);
   return out({ok:true,saved:churchIds.length,audience_scope:audienceScope},200,h);
  }
  const b=await req.json(),isAudienceModule=audienceModules.has(key),audienceScope=isAudienceModule?String(b.audience_scope||"CHURCH").toUpperCase():"CHURCH";
  if(isAudienceModule){
   if(!["CHURCH","ALL","OTHERS"].includes(audienceScope))return out({error:"Choose one church, all churches or Others."},400,h);
   if(audienceScope!=="CHURCH"&&u.role!=="MAIN_ADMIN")return out({error:"Only Main Admin can publish to All churches or Others."},403,h);
   if(audienceScope==="CHURCH"){
    const churchId=clean(b.church_id||scopedChurch,64),church=await env.DB.prepare("SELECT id FROM churches WHERE id=? AND is_active=1 AND is_system=0").bind(churchId).first();
    if(!church)return out({error:"Choose an active church."},400,h);
    b.church_id=churchId;
   }else b.church_id=SYSTEM_CHURCH_ID;
   b.audience_scope=audienceScope;
  }
  if(["members","attendance","finance"].includes(key)&&!b.church_id)return out({error:"Select a church"},400,h);
  if(key==="finance"){
   const entryType=String(b.entry_type||"").toUpperCase(),eventId=clean(b.event_id,100),churchId=clean(b.church_id,64);
   if(!["INCOME","EXPENSE"].includes(entryType))return out({error:"Choose Income or Expense."},400,h);
   const validation=financeValidation({amount_minor:b.amount_minor,category:b.category,entry_date:b.entry_date,currency:b.currency||"INR"});
   if(validation)return out({error:validation},400,h);
   if(eventId){
    let event=null;
    try{
     if(sheetsEnabled(env)){const record=await sheetsCall(env,"get",{table:"Events",id:eventId});event=record.item||null;}
     else event=await env.DB.prepare("SELECT id,church_id,title,end_at FROM events WHERE id=?").bind(eventId).first();
    }catch(err){return out({error:err.message||"The linked event could not be checked."},503,h)}
    if(!event||String(event.church_id)!==churchId)return out({error:"Choose an event belonging to this church."},400,h);
    if(entryType==="EXPENSE"){
     const eventEnd=Date.parse(event.end_at||"");
     if(!Number.isFinite(eventEnd))return out({error:"Set the event end date and time before uploading its expenses."},400,h);
     if(Date.now()<eventEnd)return out({error:"Event expenses can be entered only after the event has ended. You can record the money received now."},409,h);
    }
   }
  }
  if(sheetsModuleTables[key]&&sheetsEnabled(env)){
   const keys=def.fields.filter(k=>Object.prototype.hasOwnProperty.call(b,k)),id=uid(),record={id};
   for(const k of keys)if(k!=="audience_scope")record[k]=b[k]===""?null:b[k];
   if(key==="events"||key==="quotes")record.created_by=u.id;
   try{
    await sheetsCall(env,"create",{table:sheetsModuleTables[key],record});
    if(isAudienceModule)await env.DB.prepare("INSERT INTO content_audiences(record_type,record_id,audience_scope,anchor_church_id,created_by) VALUES(?,?,?,?,?) ON CONFLICT(record_type,record_id) DO UPDATE SET audience_scope=excluded.audience_scope,anchor_church_id=excluded.anchor_church_id,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(key,id,audienceScope,audienceScope==="CHURCH"?record.church_id:null,u.id).run();
    await audit(env,u,"CREATE",key,id,{audience_scope:audienceScope},ip);
    return out({ok:true,id,audience_scope:audienceScope},201,h);
   }catch(err){return out({error:err.message||"Record could not be saved"},400,h)}
  }
  if(key==="quotes"&&!sheetsEnabled(env))return out({error:"Quotes storage is not configured yet"},503,h);
  const keys=def.fields.filter(k=>Object.prototype.hasOwnProperty.call(b,k));
  if(!keys.length)return out({error:"Enter module data"},400,h);
  const id=uid(),cols=["id",...keys],vals=[id,...keys.map(k=>b[k]===""?null:k==="amount_minor"||k.startsWith("can_")?Number(b[k]):b[k])];
  if(key==="events"||key==="finance"){cols.push("created_by");vals.push(u.id)}
  if(key==="notifications"){cols.push("requested_by");vals.push(u.id)}
  if(key==="media"){cols.push("created_by");vals.push(u.id)}
  try{await env.DB.prepare("INSERT INTO "+def.table+"("+cols.join(",")+") VALUES("+cols.map(()=>"?").join(",")+")").bind(...vals).run()}
  catch(err){return out({error:"Could not save this record. Check required fields and linked records."},400,h)}
  await audit(env,u,"CREATE",key,id,{module:key,audience_scope:audienceScope},ip);
  return out({ok:true,id,audience_scope:audienceScope},201,h);
 }
}

let moduleRecordRoute=p.match(/^\/api\/modules\/([a-z]+)\/([0-9a-f-]+)$/i);
if(moduleRecordRoute&&req.method==="PATCH"&&moduleDefs[moduleRecordRoute[1]]){
 const key=moduleRecordRoute[1],def=moduleDefs[key];
 if(key==="donations"&&u.role!=="MAIN_ADMIN")return out({error:"Main Admin only"},403,h);
 if(["members","attendance","transfers","assignments","approvals"].includes(key))return out({error:"Use the dedicated management workflow for this module"},400,h);
 let old;if(sheetsModuleTables[key]&&sheetsEnabled(env)){try{old=(await sheetsCall(env,"get",{table:sheetsModuleTables[key],id:moduleRecordRoute[2]})).item}catch(err){return out({error:err.message||"Google Sheets storage unavailable"},503,h)}}else if(key==="quotes")return out({error:"Quotes storage is not configured yet"},503,h);else old=await env.DB.prepare("SELECT * FROM "+def.table+" WHERE id=?").bind(moduleRecordRoute[2]).first();if(!old)return out({error:"Record not found"},404,h);
 if(u.role!=="MAIN_ADMIN"){let permission=await env.DB.prepare("SELECT can_edit FROM admin_assignments WHERE user_id=? AND church_id=? AND module_key=?").bind(u.id,old.church_id,key).first();if(!permission?.can_edit)return out({error:"You cannot edit this module record"},403,h)}
 let b=await req.json(),keys=def.fields.filter(k=>Object.prototype.hasOwnProperty.call(b,k));

 if(key==="finance"){
  const entryType=String(b.entry_type||old.entry_type||"").toUpperCase(),eventId=clean(b.event_id!==undefined?b.event_id:old.event_id,100),churchId=clean(b.church_id||old.church_id,64);
  if(!["INCOME","EXPENSE"].includes(entryType))return out({error:"Choose Income or Expense."},400,h);
  const validation=financeValidation({amount_minor:b.amount_minor!==undefined?b.amount_minor:old.amount_minor,category:b.category!==undefined?b.category:old.category,entry_date:b.entry_date!==undefined?b.entry_date:old.entry_date,currency:b.currency!==undefined?b.currency:old.currency});
  if(validation)return out({error:validation},400,h);
  if(entryType==="EXPENSE"&&eventId){
   let event=null;
   try{
    if(sheetsEnabled(env)){const record=await sheetsCall(env,"get",{table:"Events",id:eventId});event=record.item||null;}
    else event=await env.DB.prepare("SELECT id,church_id,title,end_at FROM events WHERE id=?").bind(eventId).first();
   }catch(err){return out({error:err.message||"The linked event could not be checked."},503,h)}
   if(!event||String(event.church_id)!==churchId)return out({error:"Choose an event belonging to this church."},400,h);
   const eventEnd=Date.parse(event.end_at||"");
   if(!Number.isFinite(eventEnd))return out({error:"Set the event end date and time before saving its expenses."},400,h);
   if(Date.now()<eventEnd)return out({error:"Event expenses can be changed only after the event has ended."},409,h);
  }
 }

 if(key==="quizzes"&&Array.isArray(b.questions)){
  const title=clean(b.title,180),questions=Array.isArray(b.questions)?b.questions:[],audienceScope=String(b.audience_scope||old.audience_scope||"CHURCH").toUpperCase();
  if(!["CHURCH","ALL","OTHERS"].includes(audienceScope))return out({error:"Choose one church, all churches or Others."},400,h);
  if(audienceScope!=="CHURCH"&&u.role!=="MAIN_ADMIN")return out({error:"Only Main Admin can publish to All churches or Others."},403,h);
  let nextChurch=audienceScope==="CHURCH"?clean(b.church_id||old.church_id,64):SYSTEM_CHURCH_ID;
  if(audienceScope==="CHURCH"){const church=await env.DB.prepare("SELECT id FROM churches WHERE id=? AND is_active=1 AND is_system=0").bind(nextChurch).first();if(!church)return out({error:"Choose an active church."},400,h)}
  if(!title||questions.length<1||questions.length>50)return out({error:"A quiz needs a title and between 1 and 50 questions."},400,h);
  const checked=[];
  for(let i=0;i<questions.length;i++){
   const q=questions[i]||{},questionText=clean(q.question_text||q.question,2000),type=String(q.question_type||"MCQ").toUpperCase();
   const options=Array.isArray(q.answer_options)?q.answer_options.map(x=>clean(String(x),200)).filter(Boolean):[];
   const correct=clean(q.correct_answer,500),points=Math.max(1,Math.min(100,Number(q.points)||1));
   if(!questionText||!["MCQ","TRUE_FALSE","TEXT"].includes(type)||!correct)return out({error:"Question "+(i+1)+" needs text, a supported type and a correct answer."},400,h);
   if(type==="MCQ"&&options.length<2)return out({error:"Question "+(i+1)+" needs at least two choices."},400,h);
   if(type==="MCQ"&&!options.some(x=>x.toLowerCase()===correct.toLowerCase()||x.toLowerCase().startsWith(correct.toLowerCase()+". ")))return out({error:"The correct answer for question "+(i+1)+" must match one of its choices."},400,h);
   if(type==="TRUE_FALSE"&&options.length===0)options.push("True","False");
   if(type==="TRUE_FALSE"&&(options.length!==2||!options.some(x=>x.toLowerCase()===correct.toLowerCase())))return out({error:"True/False questions need the True and False choices and one exact correct answer."},400,h);
   checked.push({questionText,type,options,correct,points,explanation:clean(q.explanation,1000)});
  }
  const first=checked[0],status=["DRAFT","PUBLISHED","ARCHIVED"].includes(String(b.status||old.status).toUpperCase())?String(b.status||old.status).toUpperCase():old.status;
  try{
   await env.DB.prepare("UPDATE quizzes SET church_id=?,audience_scope=?,title=?,activity_type='MULTI',description=?,question_text=?,answer_options=?,correct_answer=?,status=?,starts_at=?,ends_at=? WHERE id=?")
    .bind(nextChurch,audienceScope,title,clean(b.description,2000)||null,first.questionText,first.options.join("\n"),first.correct,status,clean(b.starts_at,40)||null,clean(b.ends_at,40)||null,old.id).run();
   await env.DB.prepare("DELETE FROM quiz_questions WHERE quiz_id=?").bind(old.id).run();
   await env.DB.batch(checked.map((q,index)=>env.DB.prepare("INSERT INTO quiz_questions(id,quiz_id,position,question_text,question_type,answer_options,correct_answer,points,explanation) VALUES(?,?,?,?,?,?,?,?,?)")
    .bind(uid(),old.id,index+1,q.questionText,q.type,JSON.stringify(q.options),q.correct,q.points,q.explanation||null)));
  }catch(err){return out({error:"The quiz could not be updated. Check its questions and choices."},400,h)}
  await audit(env,u,"UPDATE","quiz",old.id,{questions:checked.length,audience_scope:audienceScope},ip);
  return out({ok:true,question_count:checked.length,audience_scope:audienceScope},200,h);
 }
 if(!keys.length)return out({error:"No editable fields supplied"},400,h);
 let nextChurch=old.church_id,scope=String(old.audience_scope||"CHURCH").toUpperCase();
 if(audienceModules.has(key)){
  scope=String(b.audience_scope||scope||"CHURCH").toUpperCase();
  if(!["CHURCH","ALL","OTHERS"].includes(scope))return out({error:"Choose one church, all churches or Others."},400,h);
  if(scope!=="CHURCH"&&u.role!=="MAIN_ADMIN")return out({error:"Only Main Admin can change content to All churches or Others."},403,h);
  if(scope==="CHURCH"){
   nextChurch=clean(b.church_id||old.church_id,64);
   const church=await env.DB.prepare("SELECT id FROM churches WHERE id=? AND is_active=1 AND is_system=0").bind(nextChurch).first();
   if(!church)return out({error:"Choose an active church."},400,h);
  }else nextChurch=SYSTEM_CHURCH_ID;
  b.church_id=nextChurch;b.audience_scope=scope;
  keys=def.fields.filter(k=>Object.prototype.hasOwnProperty.call(b,k));
 }else if(b.church_id&&b.church_id!==old.church_id)return out({error:"Moving records between churches is not allowed here"},400,h);
 if(sheetsModuleTables[key]&&sheetsEnabled(env)){
  const record={};for(const k of keys)if(k!=="audience_scope")record[k]=b[k]===""?null:b[k];
  try{
   await sheetsCall(env,"update",{table:sheetsModuleTables[key],id:old.id,record});
   if(audienceModules.has(key))await env.DB.prepare("INSERT INTO content_audiences(record_type,record_id,audience_scope,anchor_church_id,created_by) VALUES(?,?,?,?,?) ON CONFLICT(record_type,record_id) DO UPDATE SET audience_scope=excluded.audience_scope,anchor_church_id=excluded.anchor_church_id,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')").bind(key,old.id,scope,scope==="CHURCH"?nextChurch:null,u.id).run();
   await audit(env,u,"UPDATE",key,old.id,{changed_fields:keys,audience_scope:scope},ip);
   return out({ok:true,audience_scope:scope},200,h);
  }catch(err){return out({error:err.message||"Record could not be updated"},400,h)}
 }
 let vals=keys.map(k=>b[k]===""?null:k==="amount_minor"||k.startsWith("can_")?Number(b[k]):b[k]);
 try{await env.DB.prepare("UPDATE "+def.table+" SET "+keys.map(k=>k+"=?").join(",")+" WHERE id=?").bind(...vals,old.id).run()}catch{return out({error:"Record could not be updated. Check required fields."},400,h)}
 await audit(env,u,"UPDATE",key,old.id,{changed_fields:keys,audience_scope:scope},ip);
 return out({ok:true,audience_scope:scope},200,h)
}
return out({error:"Not found"},404,h)}catch(error){console.error("Zion API request failed",error);return out({error:"A server error occurred while processing this request. Please retry."},500,h);}}};