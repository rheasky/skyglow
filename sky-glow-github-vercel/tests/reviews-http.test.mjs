import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { spawn } from 'node:child_process';
import sharp from 'sharp';

// Isolated fake storage/auth. Never connects to a real customer database.
test('upload -> pending -> owner approval -> public -> unpublish', async()=>{
 const rows=[]; let uploaded;
 const mock=http.createServer(async(req,res)=>{const url=new URL(req.url,'http://local');const parts=[];for await(const chunk of req)parts.push(chunk);const raw=Buffer.concat(parts);const body=raw.length&&req.headers['content-type']?.includes('application/json')?JSON.parse(raw):{};let result={};
 if(url.pathname==='/auth/v1/user'){if(req.headers.authorization!=='Bearer owner-token'){res.writeHead(401);res.end('{}');return;}result={email:'owner@example.test',email_confirmed_at:'today'};}
 else if(url.pathname.endsWith('/rpc/reserve_customer_review')){rows.push({id:body.submission_id,display_name:body.submission_name,rating:body.submission_rating,comment:body.submission_comment,order_reference:body.submission_reference,photo_path:body.submission_photo,photo_ready:false,verified_purchase:false,status:'pending',created_at:new Date().toISOString()});result=true;}
 else if(url.pathname==='/rest/v1/customer_reviews'){if(req.method==='PATCH'){const row=rows.find(r=>url.searchParams.get('id')==='eq.'+r.id);Object.assign(row,body);result=[row];}else{let found=rows.filter(r=>r.photo_ready);if(url.searchParams.get('status'))found=found.filter(r=>'eq.'+r.status===url.searchParams.get('status'));const fields=url.searchParams.get('select')?.split(',');result=found.map(row=>Object.fromEntries(fields.map(f=>[f,row[f]])));}}
 else if(url.pathname.includes('/object/sign/'))result={signedURL:'/object/sign/customer-reviews/test.jpg?token=test'};
 else if(url.pathname.includes('/storage/v1/object/')){uploaded=raw;result={Key:'test'};}
 else {res.writeHead(404);res.end('{}');return;}
 res.setHeader('Content-Type','application/json');res.end(JSON.stringify(result));});
 await new Promise(r=>mock.listen(0,'127.0.0.1',r));const mockPort=mock.address().port;
 const app=spawn(process.execPath,['node_modules/next/dist/bin/next','start','-p','3245'],{env:{...process.env,SUPABASE_URL:`http://127.0.0.1:${mockPort}`,SUPABASE_SERVICE_ROLE_KEY:'fake-server-only',SUPABASE_ANON_KEY:'fake-anon',REVIEW_ADMIN_EMAILS:'owner@example.test'},stdio:'ignore'});
 const base='http://localhost:3245';try{
 let ready=false;for(let i=0;i<100;i++){try{if((await fetch(base+'/api/reviews')).ok){ready=true;break;}}catch{}await new Promise(r=>setTimeout(r,100));}assert.ok(ready,'test server starts');
 const image=await sharp({create:{width:20,height:20,channels:3,background:'#a77acc'}}).png().toBuffer();
 function form(photo=image,type='image/png'){const f=new FormData();for(const [k,v]of Object.entries({display_name:'Test buyer',comment:'Packaging arrived in good condition.',rating:'4',consent:'yes',order_reference:'PRIVATE-ORDER',status:'approved',verified_purchase:'true'}))f.set(k,v);f.set('photo',new Blob([photo],{type}),'purchase.png');return f;}
 const submit=await fetch(base+'/api/reviews',{method:'POST',headers:{Origin:base},body:form()});assert.equal(submit.status,201);assert.equal(rows[0].status,'pending');assert.equal(rows[0].verified_purchase,false);assert.equal((await sharp(uploaded).metadata()).format,'jpeg');
 assert.deepEqual((await(await fetch(base+'/api/reviews')).json()).reviews,[]);
 const malicious=await fetch(base+'/api/reviews',{method:'POST',headers:{Origin:base},body:form(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"></svg>'))});assert.equal(malicious.status,400);
 const cross=await fetch(base+'/api/reviews',{method:'POST',headers:{Origin:'https://other.test'},body:form()});assert.equal(cross.status,403);
 const update={id:rows[0].id,status:'approved',verified_purchase:true};const denied=await fetch(base+'/api/reviews/moderate',{method:'PATCH',headers:{Origin:base,'Content-Type':'application/json'},body:JSON.stringify(update)});assert.equal(denied.status,401);
 const approved=await fetch(base+'/api/reviews/moderate',{method:'PATCH',headers:{Origin:base,'Content-Type':'application/json',Authorization:'Bearer owner-token'},body:JSON.stringify(update)});assert.equal(approved.status,200);
 const publicRows=(await(await fetch(base+'/api/reviews')).json()).reviews;assert.equal(publicRows.length,1);assert.equal(publicRows[0].verified_purchase,true);assert.equal(publicRows[0].order_reference,undefined);assert.equal(publicRows[0].photo_path,undefined);
 await fetch(base+'/api/reviews/moderate',{method:'PATCH',headers:{Origin:base,'Content-Type':'application/json',Authorization:'Bearer owner-token'},body:JSON.stringify({...update,status:'rejected'})});assert.deepEqual((await(await fetch(base+'/api/reviews')).json()).reviews,[]);
 }finally{app.kill();await new Promise(r=>mock.close(r));}
});
