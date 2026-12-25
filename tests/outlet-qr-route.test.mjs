import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import Module, { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
function load(path, state) {
 const filename=fileURLToPath(new URL(path,import.meta.url));
 const src=ts.transpileModule(readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},fileName:filename}).outputText;
 const mod=new Module(filename),req=createRequire(filename); mod.filename=filename;
 mod.require=name=>{
  if(name==='drizzle-orm')return {sql:(parts,...values)=>({text:parts.join('?'),values})};
  if(name==='@/lib/business-mutation-lock')return {executeVerifiedBusinessMutation:async (_id,_actor,query)=>{state.queries.push(query);return {rows:state.rows}}};
  if(name==='@/db')return {db:{execute:async query=>{state.queries.push(query);return {rows:state.rows}}}};
  if(name==='@/lib/businesses-server')return {getVerifiedBusinessUser:async()=>state.actor};
  if(name==='@/lib/outlet-qr-server')return {qrCanManage:id=>({access:id}),qrHoursJoin:'hours',qrOutletEligible:'eligible',qrWithinHours:'open'};
  if(name==='@/lib/queue-server')return {queueUuid:/^[0-9a-f-]{36}$/i,queueHeaders:{'Cache-Control':'no-store'},queueError:(status,message)=>Response.json({error:message},{status}),trustedQueueRequest:()=>state.trusted};
  return req(name);
 }; mod._compile(src,filename);return mod.exports;
}
const id='00000000-0000-4000-8000-000000000001',outletId='00000000-0000-4000-8000-000000000002',userId='00000000-0000-4000-8000-000000000003';
const ctx={params:Promise.resolve({id,outletId})},request=new Request('http://localhost/');
test('QR management requires a trusted request and verified actor',async()=>{
 const state={trusted:false,actor:{kind:'verified',userId},queries:[],rows:[]},route=load('../src/app/api/businesses/[id]/outlets/[outletId]/qr/route.ts',state);
 assert.equal((await route.POST(request,ctx)).status,403); assert.equal((await route.DELETE(request,ctx)).status,403);assert.equal(state.queries.length,0);
 state.trusted=true;state.actor={kind:'unauthenticated'};assert.equal((await route.POST(request,ctx)).status,404);assert.equal(state.queries.length,0);
 state.actor={kind:'verified',userId};state.rows=[{token:'x'.repeat(43),expiresAt:'2026-01-01'}];assert.equal((await route.POST(request,ctx)).status,200);
 const query=state.queries[0];assert.match(query.text,/ON CONFLICT/);assert.ok(query.values.some(v=>v?.access===userId));assert.ok(query.values.includes('open'));
});
test('scanned links require an active matching QR and never cache redirects',async()=>{
 const state={rows:[],queries:[]},route=load('../src/app/q/[token]/route.ts',state),token='x'.repeat(43);
 let response=await route.GET(request,{params:Promise.resolve({token:'bad'})});assert.match(response.headers.get('location'),/qr-unavailable/);assert.equal(state.queries.length,0);
 response=await route.GET(request,{params:Promise.resolve({token})});assert.match(response.headers.get('location'),/qr-unavailable/);assert.equal(response.headers.get('cache-control'),'no-store');
 state.rows=[{id:outletId}];response=await route.GET(request,{params:Promise.resolve({token})});assert.match(response.headers.get('location'),new RegExp(`/customer/outlet/${outletId}$`));assert.match(state.queries.at(-1).text,/expires_at > now\(\)/);
});
