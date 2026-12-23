import test from 'node:test';
import assert from 'node:assert/strict';
import {SignJWT} from 'jose';
import {authConfigured,authConfigurationStatus,issueSession,validSession,validCron,sameOrigin} from '../lib/internal-auth.mjs';
const env={INTERNAL_LOGIN_PASSWORD:'TEST_ONLY_PASSWORD_123456789',INTERNAL_SESSION_SECRET:'TEST_ONLY_SESSION_SECRET_123456789012345',CRON_SECRET:'TEST_ONLY_CRON_SECRET_12345678901234567'};

test('authentication configuration diagnostics contain status only',()=>{
  assert.deepEqual(authConfigurationStatus(env),{password:'ready',session:'ready'});
  assert.deepEqual(authConfigurationStatus({INTERNAL_LOGIN_PASSWORD:'short'}),{password:'too_short',session:'missing'});
  assert.deepEqual(authConfigurationStatus({INTERNAL_LOGIN_PASSWORD:'',INTERNAL_SESSION_SECRET:4}),{password:'missing',session:'missing'});
});
test('접근 설정 미완료 시 세션 발급 및 인증 차단',async()=>{assert.equal(authConfigured({}),false);await assert.rejects(()=>issueSession({}));assert.equal(await validSession('anything',{}),false);});
test('서명·발급자·만료·용도가 유효한 내부 세션만 허용',async()=>{
  const token=await issueSession(env);assert.equal(await validSession(token,env),true);assert.equal(await validSession(token+'broken',env),false);
  const expired=await new SignJWT({role:'internal'}).setProtectedHeader({alg:'HS256'}).setSubject('internal').setIssuer('g2b-internal').setAudience('g2b-workspace').setIssuedAt(Math.floor(Date.now()/1000)-100).setExpirationTime(Math.floor(Date.now()/1000)-60).sign(new TextEncoder().encode(env.INTERNAL_SESSION_SECRET));
  assert.equal(await validSession(expired,env),false);assert.equal(await validSession(token,{...env,INTERNAL_SESSION_SECRET:'OTHER_TEST_SECRET_12345678901234567'}),false);
});
test('예약 비밀값은 승인된 수집 경로의 Bearer 요청만 허용',()=>{
  const make=(path,method='POST',header=`Bearer ${env.CRON_SECRET}`)=>new Request('https://internal.example'+path,{method,headers:{authorization:header}});
  assert.equal(validCron(make('/api/prespec/collect'),env),true);assert.equal(validCron(make('/api/analyze-pending'),env),true);assert.equal(validCron(make('/api/reset'),env),false);assert.equal(validCron(make('/api/company'),env),false);assert.equal(validCron(make('/api/collect','DELETE'),env),false);assert.equal(validCron(make('/api/collect?key='+env.CRON_SECRET,'GET',''),env),false);assert.equal(validCron(make('/api/collect'),{}),false);
});
test('동일 출처 쓰기 요청 확인',()=>{assert.equal(sameOrigin(new Request('https://internal.example/api/company',{headers:{origin:'https://internal.example'}})),true);assert.equal(sameOrigin(new Request('https://internal.example/api/company',{headers:{origin:'https://outside.example'}})),false);assert.equal(sameOrigin(new Request('https://internal.example/api/company')),false);});
test('역방향 프록시의 실제 Host·프로토콜과 Origin 대조',()=>{assert.equal(sameOrigin(new Request('http://localhost:3000/api/company',{headers:{host:'internal.example','x-forwarded-proto':'https',origin:'https://internal.example'}})),true);assert.equal(sameOrigin(new Request('http://localhost:3000/api/company',{headers:{host:'internal.example','x-forwarded-proto':'https',origin:'https://outside.example','x-forwarded-host':'outside.example'}})),false);});
