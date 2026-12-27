import catalog from './catalog.json' with { type:'json' };
const ORIGIN='https://lagravedaddelosvivos.com.ar', API='https://api.mercadopago.com/v1/orders', PREFIX='/api/gravedad-checkout';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const validMpId=/^(?:ORD|ORDTST)[a-zA-Z0-9]{10,80}$/;
const int=x=>Number.isSafeInteger(x);
const money=x=>Number(x).toFixed(2);
const now=()=>Math.floor(Date.now()/1000);
const enc=new TextEncoder();
class HttpError extends Error{constructor(status,msg){super(msg);this.status=status}}
function check(x,status,msg){if(!x)throw new HttpError(status,msg)}
function response(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'}})}
function mode(env){if(!env.CHECKOUT_DB||!env.MP_ACCESS_TOKEN||!env.MP_WEBHOOK_SECRET)return 'disabled';if(env.CHECKOUT_MODE==='live'&&env.MP_ACCESS_TOKEN.startsWith('APP_USR-')&&env.MP_MERCHANT_ID)return 'live';if(env.CHECKOUT_MODE==='test'&&(env.MP_ACCESS_TOKEN.startsWith('TEST-')||env.MP_ACCESS_TOKEN.startsWith('APP_USR-'))&&env.MP_MERCHANT_ID&&env.CHECKOUT_TEST_KEY)return 'test';return 'disabled'}
function authorized(request,env){const m=mode(env);if(m==='live')return true;return m==='test'&&request.headers.get('x-gravedad-test-key')===env.CHECKOUT_TEST_KEY}
async function jsonBody(request){const ct=request.headers.get('content-type')||'';check(ct.includes('application/json'),415,'Formato inválido.');const text=await request.text();check(text.length<=16384,413,'Pedido demasiado grande.');let b;try{b=JSON.parse(text)}catch{throw new HttpError(400,'Pedido inválido.')}check(b&&typeof b==='object'&&!Array.isArray(b),400,'Pedido inválido.');return b}
function clean(value,max,min=0){check(typeof value==='string',400,'Dato inválido.');const v=value.trim();check(v.length>=min&&v.length<=max,400,'Revisá tus datos.');return v}
export function normalizeCart(input){
 check(Array.isArray(input)&&input.length>0&&input.length<=30,400,'La bolsa está vacía o tiene demasiadas variantes.');
 const m=new Map();
 for(const x of input){check(x&&typeof x==='object'&&typeof x.sku==='string'&&Object.hasOwn(catalog,x.sku)&&int(x.qty)&&x.qty>=1&&x.qty<=20,400,'Prenda, talle o cantidad no válida.');let n=(m.get(x.sku)||0)+x.qty;check(n<=20,400,'Cantidad no válida.');m.set(x.sku,n)}
 return [...m].sort(([a],[b])=>a.localeCompare(b)).map(([sku,qty])=>{const p=catalog[sku];return {sku,qty,price:p.price,title:p.name+' · '+p.color+' · '+p.size}});
}
function inputOrder(b){check(uuid.test(b.requestId||''),400,'Solicitud inválida.');const items=normalizeCart(b.cart);let email=clean(b.email,200,3);check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email),400,'Ingresá un correo válido.');let phone=clean(b.phone,30,6);check(/^[0-9+()\s-]+$/.test(phone),400,'Ingresá un teléfono válido.');return {requestId:b.requestId,items,name:clean(b.name,120,1),email,phone,deliveryCode:clean(b.deliveryCode,40,1),address:clean(b.address??'',250),zip:clean(b.zip??'',15),expectedTotal:b.expectedTotal}}
async function fingerprint(x){const val=JSON.stringify({items:x.items,name:x.name,email:x.email,phone:x.phone,deliveryCode:x.deliveryCode,address:x.address,zip:x.zip,expectedTotal:x.expectedTotal});return [...new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(val)))].map(x=>x.toString(16).padStart(2,'0')).join('')}
async function rows(db,sql,...args){return (await db.prepare(sql).bind(...args).all()).results||[]}
async function first(db,sql,...args){return db.prepare(sql).bind(...args).first()}
async function update(db,sql,...args){return db.prepare(sql).bind(...args).run()}
async function activeDelivery(env){const methods=await rows(env.CHECKOUT_DB,'SELECT code,label,fee_ars,requires_address,max_items FROM delivery_methods WHERE active=1 ORDER BY fee_ars,code');const zones=await rows(env.CHECKOUT_DB,"SELECT delivery_code,postal_prefix FROM delivery_zones WHERE postal_prefix LIKE 'CPA:%'");return methods.map(m=>({...m,provinces:zones.filter(z=>z.delivery_code===m.code).map(z=>z.postal_prefix.slice(4))}));}
async function mpCall(env,path='',options={}){const r=await fetch(API+path,{...options,signal:AbortSignal.timeout(15000),headers:{'Authorization':'Bearer '+env.MP_ACCESS_TOKEN,'Accept':'application/json','Content-Type':'application/json',...(options.headers||{})}});let body;try{body=await r.json()}catch{body=null}return {ok:r.ok,status:r.status,body}}
function checkoutURL(value){try{const u=new URL(value);return u.protocol==='https:'&&['www.mercadopago.com.ar','mercadopago.com.ar'].includes(u.hostname)&&u.pathname.startsWith('/checkout/')?u.href:null}catch{return null}}
async function quote(env,body){
 const x=inputOrder(body);const d=await first(env.CHECKOUT_DB,'SELECT code,label,fee_ars,requires_address,max_items FROM delivery_methods WHERE active=1 AND code=?',x.deliveryCode);
 check(d,409,'Elegí un destino con envío habilitado.');check(d.max_items===null||x.items.reduce((n,i)=>n+i.qty,0)<=d.max_items,409,'Para un pedido de ese tamaño, consultanos el costo de envío por WhatsApp.');
 if(d.requires_address){
  check(x.address.length>=5&&/^(?:[A-Z][1-9]\d{3}[A-Z]{3}|[1-9]\d{3})$/i.test(x.zip),400,'Completá la dirección y el código postal argentino.');
  const zones=await rows(env.CHECKOUT_DB,'SELECT postal_prefix FROM delivery_zones WHERE delivery_code=?',d.code);
  const postal=x.zip.toUpperCase(),regional=zones.some(z=>z.postal_prefix.startsWith('CPA:'));
  if(regional){check(/^[A-Z][1-9]\d{3}[A-Z]{3}$/.test(postal),400,'Ingresá el CPA completo de 8 caracteres para verificar tu región.');check(zones.some(z=>z.postal_prefix==='CPA:'+postal[0]),409,'El código postal corresponde a otra región. Corregí la provincia de destino.')}
  else {const z4=postal.match(/\d{4}/)[0];check(zones.some(z=>z.postal_prefix==='ALL-AR'||z4.startsWith(z.postal_prefix)),409,'El envío no está disponible para ese código postal. Consultanos por WhatsApp.');}
 }
 const subtotal=x.items.reduce((sum,i)=>sum+i.price*i.qty,0);
 check(int(subtotal)&&subtotal>0&&subtotal<10000000,400,'Importe inválido.');
 const total=subtotal+d.fee_ars;check(int(total)&&total>0&&total<=10000000,400,'Importe inválido.');
 check(x.expectedTotal===total,409,'El precio o envío cambió. Revisá el total antes de pagar.');
 return {...x,subtotal,total,delivery:d};
}
export function makePayload(order,items){
 const back=ORIGIN+'/moda/?checkout_ref='+encodeURIComponent(order.ref);
 return {type:'online',processing_mode:'manual',capture_mode:'automatic_async',total_amount:money(order.amount_ars),external_reference:order.ref,payer:{email:order.email},description:'GRAVEDAD · Pedido '+order.ref.slice(0,8),items:[...items.map(i=>({title:i.title,unit_price:money(i.price_ars),quantity:i.qty})),...(order.shipping_ars?[{title:'Envío',unit_price:money(order.shipping_ars),quantity:1}]:[])],config:{online:{success_url:back,failure_url:back,pending_url:back,auto_return:'all'}}};
}
async function createOrder(req,env){
 check(authorized(req,env),503,'El pago directo aún no está habilitado. Podés solicitar un link por WhatsApp.');
 const b=await jsonBody(req),x=await quote(env,b),db=env.CHECKOUT_DB,fp=await fingerprint(x);
 let order=await first(db,'SELECT * FROM orders WHERE request_id=?',x.requestId);
 if(order){check(order.fingerprint===fp,409,'La solicitud cambió. Prepará un nuevo pedido.');check(order.state==='creating'||order.state==='created',409,'Este pedido ya no está disponible para pagar.');if(order.checkout_url)return response({ref:order.ref,checkout_url:order.checkout_url,total:order.amount_ars})}
 else{
  const ref=crypto.randomUUID(),t=now();
  const inserts=[db.prepare('INSERT INTO orders(ref,request_id,fingerprint,state,amount_ars,subtotal_ars,shipping_ars,delivery_code,customer_name,email,phone,address,zip,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(ref,x.requestId,fp,'creating',x.total,x.subtotal,x.delivery.fee_ars,x.delivery.code,x.name,x.email,x.phone,x.address,x.zip,t,t),...x.items.map(i=>db.prepare('INSERT INTO order_items(ref,sku,title,qty,price_ars) VALUES(?,?,?,?,?)').bind(ref,i.sku,i.title,i.qty,i.price))];
  try{await db.batch(inserts)}catch(e){order=await first(db,'SELECT * FROM orders WHERE request_id=?',x.requestId);if(!order)throw new HttpError(409,'No se pudo reservar stock. Consultá disponibilidad por WhatsApp.');check(order.fingerprint===fp,409,'Solicitud duplicada o modificada.')}
  if(!order)order=await first(db,'SELECT * FROM orders WHERE ref=?',ref);
 }
 if(order.checkout_url)return response({ref:order.ref,checkout_url:order.checkout_url,total:order.amount_ars});
 check(order.state==='creating',409,'Pedido no disponible.');
 const items=await rows(db,'SELECT title,qty,price_ars FROM order_items WHERE ref=? ORDER BY sku',order.ref);
 let identity;try{const r=await fetch('https://api.mercadopago.com/users/me',{headers:{Authorization:'Bearer '+env.MP_ACCESS_TOKEN},signal:AbortSignal.timeout(10000)});if(r.ok)identity=await r.json()}catch{}
 check(identity&&String(identity.id)===String(env.MP_MERCHANT_ID),502,'No fue posible verificar la cuenta de Mercado Pago.');
 // Same key and fixed stored payload, even on network retry; never trust browser price.
 let result;try{result=await mpCall(env,'',{method:'POST',headers:{'X-Idempotency-Key':order.request_id},body:JSON.stringify(makePayload(order,items))})}catch{throw new HttpError(503,'Estamos verificando el pedido. Reintentá sin modificar la bolsa.')}
 const mp=result.body,checkout=checkoutURL(mp?.checkout_url);
 if(!result.ok||!validMpId.test(mp?.id||'')||!checkout||mp?.external_reference!==order.ref||mp?.currency!=='ARS'||Number(mp?.total_amount)!==order.amount_ars){
  // Keep uncertain reservations for reconciliation; never mark paid or create a second order.
  if(result.status===400||result.status===401||result.status===403||result.status===422)await update(db,"UPDATE orders SET state='creation_failed',updated_at=? WHERE ref=? AND state='creating' AND mp_id IS NULL",now(),order.ref);
  throw new HttpError(502,'Mercado Pago no pudo iniciar el cobro. Consultanos por WhatsApp.');
 }
 check(String(mp.user_id)===String(env.MP_MERCHANT_ID),502,'No se pudo verificar la cuenta de cobro.');
 await update(db,"UPDATE orders SET mp_id=?,checkout_url=?,state='created',updated_at=? WHERE ref=? AND state='creating'",mp.id,checkout,now(),order.ref);
 const saved=await first(db,'SELECT * FROM orders WHERE ref=?',order.ref);check(saved?.checkout_url,503,'Pedido en verificación.');
 return response({ref:saved.ref,checkout_url:saved.checkout_url,total:saved.amount_ars},201);
}
export function verifiedState(order,mp,merchantId=''){
 if(!mp||mp.id!==order.mp_id||mp.external_reference!==order.ref||mp.currency!=='ARS'||Number(mp.total_amount)!==order.amount_ars||merchantId&&String(mp.user_id)!==String(merchantId))return 'review';
 if(mp.status==='processed'&&mp.status_detail==='accredited'&&Number(mp.total_paid_amount)===order.amount_ars)return 'paid';
 if(mp.status==='processed'&&mp.status_detail==='partially_refunded')return 'partial_refund';
 if(['failed','canceled','expired','refunded'].includes(mp.status))return mp.status;
 return 'pending';
}
async function syncOrder(env,order){
 if(!order?.mp_id)return order;
 const r=await mpCall(env,'/'+encodeURIComponent(order.mp_id));if(!r.ok||!r.body)return order;const s=verifiedState(order,r.body,env.MP_MERCHANT_ID);
 await update(env.CHECKOUT_DB,"UPDATE orders SET state=CASE WHEN stock_released=1 AND ?='paid' THEN 'review' WHEN state IN ('paid','refunded','partial_refund','review') AND ? IN ('pending','failed','canceled','expired') THEN state WHEN state IN ('refunded','partial_refund') AND ?='paid' THEN state ELSE ? END,verified_status=?,verified_detail=?,updated_at=? WHERE ref=?",s,s,s,s,String(r.body.status||'').slice(0,80),String(r.body.status_detail||'').slice(0,80),now(),order.ref);return await first(env.CHECKOUT_DB,'SELECT * FROM orders WHERE ref=?',order.ref);
}
async function status(req,env,ref){check(authorized(req,env),503,'Pago directo no habilitado.');check(uuid.test(ref),404,'Pedido no encontrado.');let order=await first(env.CHECKOUT_DB,'SELECT * FROM orders WHERE ref=?',ref);check(order,404,'Pedido no encontrado.');order=await syncOrder(env,order);return response({ref:order.ref,status:order.state,total:order.amount_ars,currency:'ARS'})}
async function validWebhook(req,env){let id=new URL(req.url).searchParams.get('data.id');const reqId=req.headers.get('x-request-id')||'',sig=req.headers.get('x-signature')||'';if(!id||!validMpId.test(id)||!reqId||sig.length>300)return null;let parts=Object.fromEntries(sig.split(',').map(s=>s.trim().split('=')));if(!/^\d{10,13}$/.test(parts.ts||'')||!/^\p{ASCII_Hex_Digit}{64}$/u.test(parts.v1||''))return null;let ts=Number(parts.ts);if(ts>1e12)ts=Math.floor(ts/1000);if(Math.abs(now()-ts)>900)return null;let key=await crypto.subtle.importKey('raw',enc.encode(env.MP_WEBHOOK_SECRET),{name:'HMAC',hash:'SHA-256'},false,['verify']);let message=enc.encode('id:'+id.toLowerCase()+';request-id:'+reqId+';ts:'+parts.ts+';');let bytes=Uint8Array.from(parts.v1.match(/../g).map(a=>parseInt(a,16)));return await crypto.subtle.verify('HMAC',key,bytes,message)?id:null}
async function webhook(req,env){
 check(mode(env)!=='disabled',503,'Notificaciones no habilitadas.');
 const id=await validWebhook(req,env);check(id,401,'Firma inválida.');
 const order=await first(env.CHECKOUT_DB,'SELECT * FROM orders WHERE mp_id=?',id);if(!order)return response({received:true});await syncOrder(env,order);return response({received:true});
}
export default {
 async fetch(req,env){
  const u=new URL(req.url),pathname=u.pathname;
  try{
   if(!pathname.startsWith(PREFIX+'/'))return env.ASSETS?env.ASSETS.fetch(req):response({error:'Not found'},404);
   if(pathname===PREFIX+'/config'&&req.method==='GET'){
    const enabled=authorized(req,env);const delivery=enabled?await activeDelivery(env):[];const inventory=enabled?await rows(env.CHECKOUT_DB,'SELECT sku,available FROM inventory WHERE available>0'):[];return response({enabled:enabled&&delivery.length>0&&inventory.length>0,delivery,available:Object.fromEntries(inventory.filter(i=>Object.hasOwn(catalog,i.sku)).map(i=>[i.sku,i.available]))});
   }
   if(pathname===PREFIX+'/webhook'&&req.method==='POST')return await webhook(req,env);
   // Same-origin requests only, except signed Mercado Pago webhook.
   if(req.method==='POST')check(req.headers.get('origin')===ORIGIN||mode(env)==='test'&&authorized(req,env),403,'Origen inválido.');
   if(pathname===PREFIX+'/orders'&&req.method==='POST')return await createOrder(req,env);
   if(pathname.startsWith(PREFIX+'/status/')&&req.method==='GET')return await status(req,env,pathname.split('/').at(-1));
   return response({error:'Not found'},404);
  }catch(err){return response({error:err instanceof HttpError?err.message:'No se pudo completar la operación. Consultanos por WhatsApp.'},err instanceof HttpError?err.status:500)}
 },
 async scheduled(_event,env,ctx){if(mode(env)==='disabled')return;ctx.waitUntil((async()=>{const pending=await rows(env.CHECKOUT_DB,"SELECT * FROM orders WHERE state IN ('created','pending','review') AND mp_id IS NOT NULL ORDER BY updated_at LIMIT 40");for(const order of pending){try{await syncOrder(env,order)}catch{}}})())}
};
