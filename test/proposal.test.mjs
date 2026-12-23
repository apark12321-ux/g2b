import test from 'node:test';
import assert from 'node:assert/strict';
import {unzipSync,strFromU8,zipSync,strToU8} from 'fflate';
import {emptyCompany} from '../lib/company-schema.mjs';
import {extractRubric} from '../lib/rubric.mjs';
import {plan,mask} from '../lib/proposal.mjs';
import {pack,fillForm} from '../lib/package.mjs';
const bid={key:'TEST-01',title:'교육 영상 제작',price:1e8,close_at:'2030-12-01T01:00:00Z'};
const now=new Date('2029-01-01T00:00:00Z');
const company=emptyCompany();company.legalName='(주)시험기업';company.businessNumber='123-45-67890';
company.staff.push({name:'가나다',role:'감독',proof:{verified:true,source:'fixture',validUntil:'2030-11-30'}});
const r=extractRubric([{name:'요청서',text:'평가 배점표\n영상 제작 (50점)\n사업 실적\n30\n가격 20점\n총점 100점\n제안서 10쪽 이내\n제출 서식 1 신청서\n직접생산 증명서'}]);
test('배점, 분리 셀, 근거 행 및 페이지 제한',()=>{
 assert.deepEqual(r.scores.map(x=>x.points),[50,30,20]);assert.equal(r.scores[1].line,3);assert.equal(r.limits[0].max,10);
});
test('마감 전 만료 인력과 미확정 금액 제외',()=>{
 const m=plan(bid,company,r,{price:1e7,electronic:2e7,confirmed:true},now);
 assert.equal(m.docPrice,null);assert.ok(m.problems.some(x=>x.includes('불일치')));assert.ok(!JSON.stringify(m.quantitative).includes('가나다'));
 assert.equal(plan(bid,company,r,{price:1e7,electronic:1e7,confirmed:true},now).docPrice,1e7);
});
test('마감 경과와 대형 분담 판정',()=>{
 assert.equal(plan(bid,company,r,{},new Date('2031-01-01')).decision,'불참 검토');
 assert.equal(plan({...bid,price:1e9},company,r,{},now).decision,'컨소시엄 분담 검토');
});
test('공백 변형 및 연락처 비식별',()=>{
 assert.equal(mask('시험 기 업 가 나 다 1234567890 a@b.com',company),'[비공개] [비공개] [비공개] [비공개]');
});
test('실제 ZIP과 문서 내부 검수',async()=>{
 const model=plan({...bid,title:'시험기업 가나다 교육 영상 제작'},company,r,{},now);
 const files=unzipSync(await pack(model,company,r));
 for(const name of ['06_익명평가본.docx','07_발표자료.pptx']){
  const content=Object.values(unzipSync(files[name])).map(x=>strFromU8(x)).join('');
  assert.doesNotMatch(content,/시험기업|가나다/);assert.match(content,/비공개/);
 }
 assert.ok(files['08_검수표.docx']);assert.match(strFromU8(files['검수결과.txt']),/원본 증빙 필요/);
});
test('기관 서식 치환, 미확인 유지, XML 이스케이프',()=>{
 const name='word/document.xml',file=zipSync({[name]:strToU8('<p>{{회사명}} {{제안금액}}</p>')});
 const filled=fillForm(file,{'회사명':'A&B'});assert.ok(filled.unfilled);
 assert.equal(strFromU8(unzipSync(filled.bytes)[name]),'<p>A&amp;B {{제안금액}}</p>');
});

test('원문 수량과 성과지표 대응 문안 포함',()=>{
 const rubric=extractRubric([{name:'요청서',text:'연간 250건 내외 숏폼 제작\n제작 성과지표(KPI) 및 보고서'}]);
 const draft=plan(bid,company,rubric,{},now).qualitative.flat().join(' ');
 assert.match(draft,/250건/);assert.match(draft,/목표 대비 실적/);assert.match(draft,/게시 실적/);
});
