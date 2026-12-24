import test from 'node:test';
import assert from 'node:assert/strict';
import {shortlist,proofRules,validateProofs} from '../lib/evidence.mjs';
import {deck} from '../lib/deck.mjs';
import {unzipSync} from 'fflate';
const rule=proofRules('입찰공고일 기준 5년 내 공공기관 및 대학 대상 교육 콘텐츠 개발 용역 수행 1건 당 20,000,000원 이상 실적 2건 이상인 업체\n입찰공고일 기준 최근 5년 내 대학·공공기관·기업 대상 교육콘텐츠 개발 실적 건수');
const sample={id:'test',title:'온라인 강좌',scope:'교육용',client:'가상대학교',completedAt:'2025-02-22',amount:20000000,proof:{source:'시험',verified:true}};
const profile={legalName:'시험사',staff:[],performances:[sample,sample,{...sample,client:'(주)시험'},{...sample,completedAt:'2020-01-01'},{...sample,completedAt:'2026-12-30'},{...sample,title:'홍보 영상'},{...sample,amount:15000000,client:'별도대학'}]};
const selection=shortlist({title:'교육',posted_at:'2026-06-01'},profile,{proofRules:rule},new Date('2026-08-01'));
test('참가자격과 평가 실적 구분 및 기간·중복·홍보 제외',()=>{
 assert.equal(selection.entry,1);assert.equal(selection.review,3);assert.equal(selection.items.length,3);
 assert.equal(validateProofs({work:'abc'}),false);
});
test('공고일 누락 시 자격 판정 보류',()=>{
 assert.equal(shortlist({title:'교육'},profile,{proofRules:rule}).entry,0);
});
test('발표본 증빙 분리 및 사업별 교안',async()=>{
 const model={selection,studio:{spec:{areas:['회계 기초']},title:'회계 교육',org:'기관'},quantitative:[['신용등급 확인 필요'],[],[]],qualitative:[[],['절차','시험','결과'],[]],total:0};
 const r={scores:[],tasks:[]};
 const read=async(blind,lesson=false)=>Object.values(unzipSync(await deck(model,r,profile,blind,lesson))).map(b=>Buffer.from(b).toString()).join('');
 assert.ok((await read(false)).includes('가상대학교'));
 assert.ok(!(await read(true)).includes('가상대학교'));
 const demo=await read(false,true);assert.ok(demo.includes('회계 기초')&&!demo.includes('불량률'));
});
import {extractRubric} from '../lib/rubric.mjs';
test('입찰유의서의 명시적 기술 가격 비율 우선 적용',()=>{
 const r=extractRubric([{name:'요청서',text:'평가항목 및 배점기준 14\n점 수\n100점\n90점\n10점\n업무구성의 적절성 25점'},{name:'유의서',text:'평가 방법 기술 가격 종합평가(기술:가격= 90:10)'}]);
 assert.deepEqual(r.scores.map(x=>x.points),[90,10]);assert.ok(r.details.length);
});
