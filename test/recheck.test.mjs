import test from 'node:test';
import assert from 'node:assert/strict';
import {zipSync,strToU8} from 'fflate';
import {lookup,reviewFiles} from '../lib/recheck.mjs';
const company={legalName:'시험회사',staff:[]};
const src=['검수에 따른 수정 횟수는 2회로 함.','품질 검수는 학습목표, 전공용어, 실습 재현성, 교과 연계, 안전성 항목을 기준으로 실시함.','영상은 MP4(H.264 코덱, AAC 오디오) FHD 1920×1080 이상 30fps 이상으로 제작함.'];
const refs=src.map((quote,i)=>({file:'요청서',quote,line:i+1}));
const body='검수 절차 / 수정 2회 / 학습목표·전공용어·실습 재현성·교과 연계·안전성 확인 / MP4 (H.264 영상 및 AAC) 1920 x 1080 30 fps';
async function execute(ppt,doc,ask,drop=false){
 const model={qualitative:[['계획',doc],['요약']],estimate:1,problems:[],report:[]};
 const render=()=>({
  ppt:zipSync({'ppt/slides/slide16.xml':strToU8('<a:t>'+ppt+(drop?'':model.patches?.[16]||'')+'</a:t>')}),
  doc:zipSync({'word/document.xml':strToU8(model.qualitative.flat().map(v=>'<w:p><w:t>'+v+'</w:t></w:p>').join(''))})
 });
 await reviewFiles({model,profile:company,refs,render,ask,deadline:Date.now()+60000,emit:()=>{}});
 return model;
}
test('기반영 세 항목은 지적 0건 허용, 원문 위치 유지',async()=>{
 const m=await execute(body,body,async()=>({findings:[]}));
 assert.equal(m.quality.covered,3);assert.equal(m.quality.open,0);assert.equal(m.quality.ai,'완료');
 assert.equal(m.quality.audit[0].after.ppt.matches[0].page,16);
 assert.equal(m.qualitative.length,2);
});
test('정성 문서만 누락되면 기술 본문을 수정하지 않음',async()=>{
 const m=await execute(body,body.replace('안전성',''));
 assert.equal(m.quality.fixed,1);assert.deepEqual(m.patches,{});
 assert.ok(m.anonymous.flat().join('').includes('안전성'));
});
test('파일 반영 실패는 재검수 보류, 횟수 충돌은 덮어쓰지 않음',async()=>{
 const m=await execute(body.replace('안전성',''),body,null,true);
 assert.equal(m.quality.open,1);
 const x=await execute(body.replace('2회','3회'),body);
 assert.equal(x.quality.open,1);assert.deepEqual(x.patches,{});
});
test('AI 재검수 반려 시 미해결 유지',async()=>{
 const m=await execute(body,body.replace('안전성',''),async q=>q.includes('invalid')?{invalid:[1]}:{findings:[]});
 assert.equal(m.quality.open,1);assert.equal(m.quality.fixed,0);
});
test('부정 표현과 숫자 오인 방지',()=>{
 assert.deepEqual(lookup([{page:1,value:'안전성은 제외, 수정 12회'}],['안전성','수정2회']).missing,['안전성','수정2회']);
});
test('복수 근거가 모인 쪽을 우선 표시',()=>{
 const hits=lookup([{page:5,value:'학습목표'},{page:16,value:'학습목표·교과 연계·안전성'}],['학습목표','교과 연계','안전성']);
 assert.deepEqual(hits.matches.map(x=>x.page),[16]);
});
