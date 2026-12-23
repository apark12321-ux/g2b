import assert from 'node:assert/strict';
import {startFixture,TEST_PASSWORD,TEST_CRON_SECRET} from './fixture-server.mjs';
import {emptyCompany} from '../lib/company-schema.mjs';
let checks=0;
function eq(actual,expected,label){assert.equal(actual,expected,label);checks++;console.log('PASS '+label);}
const fixture=await startFixture();
const post=(route,body,{cookie,origin=fixture.url,bearer}={})=>fetch(fixture.url+route,{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,...(cookie?{Cookie:cookie}:{}),...(bearer?{Authorization:'Bearer '+bearer}:{})},body:JSON.stringify(body),redirect:'manual'});
try{
  const redirect=await fetch(fixture.url+'/company',{redirect:'manual'});eq(new URL(redirect.headers.get('location'),fixture.url).href,fixture.url+'/login','로그인 이동 시 실제 접속 주소 보존');
  const before=fixture.requests.length;
  for(const path of ['/api/bids','/api/company','/api/prespec','/api/reset','/api/collect?key='+TEST_CRON_SECRET])eq((await fetch(fixture.url+path)).status,401,'익명 접근 차단 '+path.split('?')[0]);
  eq((await fetch(fixture.url+'/api/company',{headers:{'x-middleware-subrequest':'middleware:middleware:middleware:middleware:middleware'}})).status,401,'미들웨어 우회 헤더 접근 차단');
  eq(fixture.requests.length,before,'인증 전 회사 저장소 호출 없음');
  eq((await post('/api/auth/login',{password:TEST_PASSWORD},{origin:'https://outside.example'})).status,403,'로그인 외부 출처 차단');
  eq((await post('/api/auth/login',{password:'wrong'})).status,401,'잘못된 비밀번호 차단');
  const login=await post('/api/auth/login',{password:TEST_PASSWORD});eq(login.status,200,'내부 로그인');
  const setCookie=login.headers.get('set-cookie');assert.match(setCookie,/HttpOnly/i);assert.match(setCookie,/SameSite=strict/i);checks+=2;
  const cookie=setCookie.split(';')[0],get=route=>fetch(fixture.url+route,{headers:{Cookie:cookie}});
  eq((await get('/api/reset')).status,405,'GET 초기화 차단');
  const initial=await(await get('/api/company')).json();eq(initial.profile.employeeCount,null,'회사 자료 미확인 기본값');
  const put=(data,origin=fixture.url)=>fetch(fixture.url+'/api/company',{method:'PUT',headers:{Cookie:cookie,Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(data)});
  const company=emptyCompany();company.legalName='점검 법인';
  eq((await put({profile:company,revision:0},'https://outside.example')).status,403,'회사 자료 CSRF 차단');
  eq((await put({profile:company,revision:0})).status,200,'회사 자료 실제 저장 연결');
  eq((await(await get('/api/company')).json()).profile.legalName,'점검 법인','회사 자료 재조회');
  const concurrent=await Promise.all([put({profile:company,revision:1}),put({profile:company,revision:1})]);assert.deepEqual(concurrent.map(x=>x.status).sort(),[200,409]);checks++;
  const invalid={...company,employeeCount:-1};eq((await put({profile:invalid,revision:2})).status,400,'비정상 회사 자료 차단');
  const specs=await(await get('/api/prespec')).json();eq(specs.records[0].budget.id,'main','사전규격 예산 구간 표시');eq(specs.records[0].fit.matched,true,'사전규격 K-MOOC 분류');
  eq((await post('/api/prespec/collect',{}, {bearer:TEST_CRON_SECRET})).status,200,'예약 수집 인증 허용');
  eq((await post('/api/auth/logout',{}, {cookie})).status,200,'로그아웃 쿠키 처리');
  fixture.setRateLimited(true);eq((await post('/api/auth/login',{password:TEST_PASSWORD})).status,429,'저장소 기반 로그인 제한');
  fixture.setRateLimited(false);fixture.setStorageFailed(true);eq((await post('/api/auth/login',{password:TEST_PASSWORD})).status,503,'로그인 제한 저장소 장애 시 접근 차단');
}finally{await fixture.close();}
const unconfigured=await startFixture({configured:false});
try{eq((await fetch(unconfigured.url+'/api/company')).status,503,'접근 비밀값 미설정 차단');eq((await fetch(unconfigured.url+'/api/collect')).status,503,'예약 비밀값 미설정 차단');}finally{await unconfigured.close();}
console.log(`HTTP integration checks: ${checks} passed`);
