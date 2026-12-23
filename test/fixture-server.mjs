import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {emptyCompany} from '../lib/company-schema.mjs';

export const TEST_PASSWORD='TEST_ONLY_LOGIN_PASSWORD_123456789';
export const TEST_SESSION_SECRET='TEST_ONLY_SESSION_SECRET_123456789012345';
export const TEST_CRON_SECRET='TEST_ONLY_CRON_SECRET_123456789012345678';
export async function startFixture({configured=true,seed=false}={}){
  let profile=seed?{id:'whomedia',profile:emptyCompany(),revision:1,updated_at:new Date().toISOString()}:null;
  const workspace=new Map();
  const attempts=new Map();let limitDenied=false,storageFailed=false;const requests=[];
  const backend=http.createServer(async(req,res)=>{
    let text='';for await(const chunk of req)text+=chunk;const body=text?JSON.parse(text):{};
    const url=new URL(req.url,'http://fixture.local');requests.push({path:url.pathname,method:req.method});
    const send=(value,status=200)=>{res.writeHead(status,{'Content-Type':'application/json'});res.end(JSON.stringify(value));};
    if(url.pathname.endsWith('/rpc/reserve_internal_login_attempt')){
      if(storageFailed)return send({code:'TEST_STORAGE_FAILURE',message:'test failure'},500);
      const n=(attempts.get(body.p_bucket)||0)+1;attempts.set(body.p_bucket,n);return send(!limitDenied&&n<=body.p_limit);
    }
    if(url.pathname.endsWith('/rpc/acquire_prespec_collection'))return send(null);
    if(url.pathname.endsWith('/company_profiles')){
      if(storageFailed)return send({message:'test storage failure'},500);
      if(req.method==='POST'){
        if(profile)return send({code:'23505',message:'test duplicate'},409);profile=body;
      }
      if(req.method==='PATCH'){
        const revision=Number(url.searchParams.get('revision')?.replace(/^eq\./,''));
        if(!profile||profile.revision!==revision)return send(null);profile={...profile,...body};
      }
      return send(req.method==='GET'?(profile?[profile]:[]):profile);
    }
    if(url.pathname.endsWith('/runs'))return send([]);
    if(url.pathname.endsWith('/rules'))return send([{id:1,name:'키워드 알림',topic:'test-only-fixture',include:['영상'],exclude:[],tags:['servc'],active:true}]);
    if(url.pathname.endsWith('/app_settings')){
      if(url.searchParams.get('key')==='eq.cost_model')return send([]);
      if(req.method==='POST'){workspace.set(body.key,body.value);return send(null)}
      return send([...workspace].map(([key,value])=>({key,value})));
    }
    if(url.pathname.endsWith('/bids'))return send([{key:'TEST-01',title:'교육 영상 제작',files:[],status:'review'}]);
    if(url.pathname.endsWith('/prespecs'))return send([{key:'servc:TEST-SPEC-1',spec_no:'TEST-SPEC-1',kind:'servc',title:'점검용 K-MOOC 온라인 강의 제작',org:'점검대학교',demand_org:'점검대학교',price:1e8,posted_at:'2026-12-23T00:00:00Z',changed_at:null,opinion_close_at:'2026-12-28T09:00:00Z',files:[],linked_bid_numbers:''}]);
    return send({message:'Fixture route not implemented'},404);
  });
  await new Promise(resolve=>backend.listen(0,'127.0.0.1',resolve));
  const probe=net.createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
  const root=path.resolve(import.meta.dirname,'..'),url=`http://127.0.0.1:${port}`;
  const env={...process.env,NEXT_TELEMETRY_DISABLED:'1',SUPABASE_URL:`http://127.0.0.1:${backend.address().port}`,SUPABASE_SERVICE_ROLE_KEY:'TEST_ONLY_SUPABASE_KEY',INTERNAL_LOGIN_PASSWORD:configured?TEST_PASSWORD:'',INTERNAL_SESSION_SECRET:configured?TEST_SESSION_SECRET:'',CRON_SECRET:configured?TEST_CRON_SECRET:''};
  delete env.G2B_API_KEY;delete env.G2B_PRESPEC_API_KEY;delete env.ANTHROPIC_API_KEY;delete env.GEMINI_API_KEY;
  const child=spawn(process.execPath,[path.join(root,'node_modules/next/dist/bin/next'),'start','--hostname','127.0.0.1','--port',String(port)],{cwd:root,env,windowsHide:true,stdio:['ignore','pipe','pipe']});
  let logs='';for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{logs=(logs+chunk.toString()).slice(-12000);});
  const close=async()=>{if(child.exitCode===null){const done=new Promise(resolve=>child.once('exit',resolve));child.kill();await done;}backend.closeAllConnections();await new Promise(resolve=>backend.close(resolve));};
  try{
    let ready=false;
    for(let n=0;n<100;n++){if(child.exitCode!==null)throw new Error('Fixture app exited: '+logs);try{const response=await fetch(url+'/login');if(response.ok){ready=true;break}}catch{}await new Promise(resolve=>setTimeout(resolve,100));}
    if(!ready)throw new Error('Fixture app failed to start: '+logs);
  }catch(error){await close();throw error;}
  return {url,requests,close,setRateLimited:value=>limitDenied=value,setStorageFailed:value=>storageFailed=value,profile:()=>structuredClone(profile),logs:()=>logs};
}
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const fixture=await startFixture({seed:true});console.log('점검 전용 작업실: '+fixture.url);
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await fixture.close();process.exit(0)});
}
