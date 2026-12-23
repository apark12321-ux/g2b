import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizePrespec,newPrespecCursor,fetchPrespecPage,collectPrespec} from '../lib/prespec.mjs';
const now=new Date('2026-12-23T00:00:00Z');
const item=(no='TEST-SPEC-1')=>({bfSpecRgstNo:no,prdctClsfcNoNm:'대학교 K-MOOC 콘텐츠 제작',asignBdgtAmt:'100,000,000',rgstDt:'2026-12-22 10:00:00',opninRgstClseDt:'2026-12-28 18:00:00',specDocFileUrl1:'https://www.g2b.go.kr/test-document.pdf'});
function memoryStore(){let state=null,locked=false;const records=new Map();return {records,get state(){return structuredClone(state)},fail:false,async acquire(){if(locked)return null;locked=true;return 'owner'},async release(){locked=false},async load(){return structuredClone(state)},async save(rows){if(this.fail)throw new Error('저장 실패');for(const row of rows)records.set(row.key,{...records.get(row.key),...row})},async checkpoint(kind,owner,patch){state=structuredClone(patch)}};}
test('사전규격 번호·KST 일정·첨부·예산 정규화',()=>{const row=normalizePrespec(item());assert.equal(row.key,'servc:TEST-SPEC-1');assert.equal(row.price,1e8);assert.equal(row.opinion_close_at,'2026-12-28T09:00:00.000Z');assert.equal(row.files.length,1);assert.throws(()=>normalizePrespec({}));});
test('7일 조회 범위 및 1시간 중복 구간',()=>{const first=newPrespecCursor(null,now);assert.equal(new Date(first.until)-new Date(first.from),7*864e5);const next=newPrespecCursor({completed_until:'2026-12-22T12:00:00Z'},now);assert.equal(next.from,'2026-12-22T11:00:00.000Z');const old=newPrespecCursor({completed_until:'2026-01-01T00:00:00Z'},now);assert.equal(old.from,first.from);});
test('응답 배열·단일 객체 처리 및 페이지 전체 조회',async()=>{
  let requested;const cursor=newPrespecCursor(null,now);
  const result=await fetchPrespecPage({cursor,key:'TEST/KEY+123=',fetchImpl:async url=>{requested=new URL(url);return Response.json({response:{header:{resultCode:'00'},body:{totalCount:1,items:{item:item()}}}})}});
  assert.equal(result.items.length,1);assert.equal(result.complete,true);assert.equal(requested.searchParams.get('serviceKey'),'TEST/KEY+123=');assert.equal(requested.searchParams.get('inqryBgnDt'),'202612160900');
  const full=await fetchPrespecPage({cursor,key:'TEST',fetchImpl:async()=>Response.json({response:{header:{resultCode:'00'},body:{items:Array.from({length:100},(_,i)=>item(String(i)))}}})});assert.equal(full.complete,false);
});
test('연결·인증 오류 응답에 인증키 및 원문 메시지 미노출',async()=>{
  const secret='TEST_SECRET_VALUE_0123456789',cursor=newPrespecCursor(null,now);
  await assert.rejects(()=>fetchPrespecPage({cursor,key:secret,fetchImpl:async()=>{throw new Error('https://fake/?serviceKey='+secret)}}),error=>!error.message.includes(secret));
  await assert.rejects(()=>fetchPrespecPage({cursor,key:secret,fetchImpl:async()=>Response.json({response:{header:{resultCode:secret,resultMsg:secret}}})}),error=>!error.message.includes(secret));
});
test('페이지 제한 후 동일 시점·다음 페이지 재개와 변경 이력 조회',async()=>{
  const store=memoryStore(),seen=[];
  const fetchPage=async({cursor})=>{seen.push({...cursor});return {items:[item(`SPEC-${cursor.division}-${cursor.page}`)],complete:cursor.division===3||cursor.page===2}};
  const first=await collectPrespec({store,fetchPage,now,maxPages:1});assert.equal(first.complete,false);assert.equal(store.state.cursor.page,2);
  const second=await collectPrespec({store,fetchPage,now:new Date('2026-12-24T00:00:00Z')});assert.equal(second.complete,true);assert.equal(store.state.completed_until,now.toISOString());assert.equal(store.records.size,3);assert.equal(seen[1].until,seen[0].until);assert.deepEqual(seen.map(x=>x.division),[1,1,3]);
});
test('저장 실패 시 조회 진도 유지 및 수집 잠금 해제',async()=>{const store=memoryStore();store.fail=true;await assert.rejects(()=>collectPrespec({store,now,fetchPage:async()=>({items:[item()],complete:true})}),/저장 실패/);assert.equal(store.state,null);assert.equal(await store.acquire(),'owner');});
test('중복 수집 차단 및 기존 메모 보존',async()=>{const store=memoryStore();await store.acquire();const busy=await collectPrespec({store,now});assert.equal(busy.busy,true);await store.release();store.records.set('servc:TEST-SPEC-1',{memo:'사람 검토 기록',status:'review'});await collectPrespec({store,now,fetchPage:async()=>({items:[item()],complete:true})});assert.equal(store.records.get('servc:TEST-SPEC-1').memo,'사람 검토 기록');assert.equal(store.records.get('servc:TEST-SPEC-1').status,'review');});
