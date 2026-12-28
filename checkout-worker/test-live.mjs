import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker, {normalizeCart, verifiedState, discountPercent} from './worker-live.mjs';
const root='https://lagravedaddelosvivos.com.ar/api/gravedad-checkout';
const sku='GRV-NOV-MAL-BIK-66-1';
function harness({qty=2,total=23800}={}){
 const sql=new DatabaseSync(':memory:');sql.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
 const db={prepare(query){return {bind(...args){const stmt=sql.prepare(query);return {all:async()=>({results:stmt.all(...args)}),first:async()=>stmt.get(...args)||null,run:async()=>stmt.run(...args)}}}},async batch(stmts){sql.exec('BEGIN');try{for(const stmt of stmts)await stmt.run();sql.exec('COMMIT')}catch(e){sql.exec('ROLLBACK');throw e}}};
 sql.prepare('INSERT INTO inventory VALUES (?,?)').run(sku,3);sql.exec("INSERT INTO delivery_methods(code,label,fee_ars,requires_address,active) VALUES ('pickup','Retiro de prueba',0,0,1)");
 const env={CHECKOUT_MODE:'test',CHECKOUT_TEST_KEY:'mock-test',MP_ACCESS_TOKEN:'TEST-mock',MP_WEBHOOK_SECRET:'demo-secret',MP_MERCHANT_ID:'mock-merchant',CHECKOUT_DB:db};
 const order={requestId:crypto.randomUUID(),cart:[{sku,qty}],email:'test@example.com',name:'Prueba',phone:'1112345678',deliveryCode:'pickup',expectedTotal:total};
 let created, status='created',detail='',paid=0,calls=0;
 globalThis.fetch=async(url,opts)=>{if(url.endsWith('/users/me'))return Response.json({id:'mock-merchant'});if(opts?.method==='POST'){calls++;const p=JSON.parse(opts.body);assert.equal(p.total_amount,total.toFixed(2));assert.equal(opts.headers['X-Idempotency-Key'],order.requestId);created={id:'ORDTST1234567890123456',checkout_url:'https://www.mercadopago.com.ar/checkout/v1/redirect?test=yes',currency:'ARS',user_id:'mock-merchant',external_reference:p.external_reference,total_amount:p.total_amount};return Response.json(created,{status:201})}return Response.json({...created,status,status_detail:detail,total_paid_amount:paid})};
 const call=(path,body,headers={})=>worker.fetch(new Request(root+path,{method:body?'POST':'GET',headers:{'x-gravedad-test-key':'mock-test','content-type':'application/json','origin':'https://lagravedaddelosvivos.com.ar',...headers},...(body?{body:JSON.stringify(body)}:{})}),env);
 return {env,sql,order,call,get calls(){return calls},setStatus(s,d='',a=0){status=s;detail=d;paid=a}};
}
test('server checkout validation, reservation, duplicate, verified state, webhook and stock safeguards',async()=>{
 const h=harness();
 assert.equal((await h.call('/config')).status,200);
 assert.equal((await h.call('/orders',{...h.order,expectedTotal:1})).status,409);
 assert.equal((await h.call('/orders',{...h.order,cart:[{sku:'NOPE',qty:2}]})).status,400);
 assert.equal(h.calls,0);
 const r=await h.call('/orders',h.order);assert.equal(r.status,201);const v=await r.json();
 assert.equal(h.sql.prepare('SELECT available FROM inventory').get().available,1);
 const repeat=await h.call('/orders',h.order);assert.equal(repeat.status,200);assert.equal((await repeat.json()).ref,v.ref);assert.equal(h.calls,1);
 assert.equal((await h.call('/orders',{...h.order,requestId:crypto.randomUUID()})).status,409);
 assert.equal((await h.call('/webhook?data.id=ORDTST1234567890123456',{})).status,401);
 assert.equal((await (await h.call('/status/'+v.ref)).json()).status,'pending');
 h.setStatus('processed','accredited',23800);
 assert.equal((await (await h.call('/status/'+v.ref)).json()).status,'paid');
 h.setStatus('created');assert.equal((await (await h.call('/status/'+v.ref)).json()).status,'paid');
 assert.equal(h.sql.prepare('SELECT available FROM inventory').get().available,1);
 assert.equal((await h.call('/orders',{...h.order,requestId:crypto.randomUUID()})).status,409);
 const disabled=await worker.fetch(new Request(root+'/config'),{});assert.equal((await disabled.json()).enabled,false);
});
test('failed payment releases reservation once; late paid needs review',async()=>{
 const h=harness();const r=await h.call('/orders',h.order);const v=await r.json();
 h.setStatus('failed');assert.equal((await (await h.call('/status/'+v.ref)).json()).status,'failed');
 assert.equal(h.sql.prepare('SELECT available FROM inventory').get().available,3);
 await h.call('/status/'+v.ref);assert.equal(h.sql.prepare('SELECT available FROM inventory').get().available,3);
 h.setStatus('processed','accredited',23800);assert.equal((await (await h.call('/status/'+v.ref)).json()).status,'review');
 assert.equal(h.sql.prepare('SELECT state FROM orders').get().state,'review');
});
test('validates shipping zones and excludes stockless carts from online payment',async()=>{
 const h=harness();h.sql.exec("UPDATE delivery_methods SET requires_address=1,fee_ars=8000;INSERT INTO delivery_zones VALUES ('pickup','1752');");
 const body={...h.order,address:'Calle de prueba 123',zip:'1000',expectedTotal:31800};
 assert.equal((await h.call('/orders',body)).status,409);
 assert.equal(h.calls,0);
 const cfg=await (await h.call('/config')).json();assert.equal(cfg.available[sku],3);
 h.sql.exec("UPDATE inventory SET available=0");assert.equal((await (await h.call('/config')).json()).enabled,false);
});

test('enforces configured maximum shipment quantity',async()=>{
 const h=harness();h.sql.exec("UPDATE delivery_methods SET max_items=1");
 assert.equal((await h.call('/orders',h.order)).status,409);assert.equal(h.calls,0);
});
test('regional delivery checks province of full CPA and configured fee before order creation',async()=>{
 const h=harness();
 h.sql.exec("UPDATE delivery_methods SET requires_address=1,fee_ars=6000,max_items=4;INSERT INTO delivery_zones VALUES ('pickup','CPA:C');");
 const cfg=await (await h.call('/config')).json();assert.deepEqual(cfg.delivery[0].provinces,['C']);
 const body={...h.order,address:'Dirección de prueba 12',zip:'B1752AAA',expectedTotal:29800};
 assert.equal((await h.call('/orders',body)).status,409);
 assert.equal((await h.call('/orders',{...body,zip:'1752'})).status,400);
 assert.equal((await h.call('/orders',{...body,zip:'C1426BMD',expectedTotal:1})).status,409);
 assert.equal(h.calls,0);
});

test('quantity tiers, mixed audited variants and wholesale quote are server-authoritative',async()=>{
 const other='GRV-KIT-REM-NEG-01-M',unverified='GRV-NOV-ACC-NEG-06-TU';
 const tally=(n)=>normalizeCart([{sku,qty:n}])[0].price;
 for(const [n,percent] of [[1,0],[2,0],[3,10],[5,10],[6,15],[9,15],[10,20],[19,20]]){assert.equal(discountPercent(n),percent);assert.equal(tally(n),Math.round(11900*(100-percent)/100));}
 const mixed=normalizeCart([{sku,qty:2},{sku:other,qty:1},{sku:unverified,qty:2}]);
 assert.equal(mixed.find(x=>x.sku===sku).price,10710);
 assert.equal(mixed.find(x=>x.sku===other).price,14310);
 assert.equal(mixed.find(x=>x.sku===unverified).price,15200);
 assert.equal(normalizeCart([{sku,qty:2},{sku:unverified,qty:1}]).find(x=>x.sku===sku).price,11900);
 assert.throws(()=>normalizeCart([{sku,qty:19},{sku:other,qty:1}]),/cotización mayorista/);
 const h=harness({qty:3,total:32130});h.order.pricingVersion=1;
 const cfg=await(await h.call('/config')).json();
 assert.equal(cfg.quantityDiscount.eligiblePrices['GRV-NOV-MAL-BIK-66'],11900);
 assert.equal(cfg.quantityDiscount.eligiblePrices['GRV-NOV-ACC-NEG-06'],undefined);
 assert.equal((await h.call('/orders',{...h.order,expectedTotal:35700})).status,409);
 assert.equal(h.calls,0);
 const r=await h.call('/orders',h.order);assert.equal(r.status,201);assert.equal((await r.json()).total,32130);
 assert.equal(h.sql.prepare('SELECT price_ars FROM order_items').get().price_ars,10710);
 assert.equal(h.sql.prepare('SELECT available FROM inventory').get().available,0);
});
