import test from 'node:test';
import assert from 'node:assert/strict';
import {budgetTier,keywordFit} from '../lib/company-policy.mjs';
import {CompanySchema,emptyCompany,blankProof,qualificationCheck,proofState} from '../lib/company-schema.mjs';
import {companyFit} from '../lib/company-fit.mjs';
import {judge} from '../lib/screen-rules.js';

test('예산 경계값과 미공개 금액 구분',()=>{
  for(const [amount,tier] of [[null,'unknown'],[0,'unknown'],[-1,'unknown'],[NaN,'unknown'],[29_999_999,'small'],[30_000_000,'main'],[300_000_000,'main'],[300_000_001,'challenge'],[999_999_999,'challenge'],[1_000_000_000,'consortium'],['300,000,000','main']])assert.equal(budgetTier(amount).id,tier,String(amount));
});
test('K-MOOC·대학 온라인 강의·EBS 및 제외어 대조',()=>{
  for(const title of ['대학교 K-MOOC 콘텐츠 제작','대학 온라인 강의 촬영','EBS 영상 개발','대학 온라인 교육 콘텐츠'])assert.equal(keywordFit(title,'국가평생교육진흥원').matched,true,title);
  for(const title of ['CCTV 영상 제작','교육 콘텐츠 게임 개발','대학교 웹툰 제작'])assert.equal(keywordFit(title).matched,false,title);
  assert.ok(keywordFit('K-MOOC 교수설계','한국대학교').preferredOrganization.length);
});
test('회사 자료 기본값은 법인명 외 미확인',()=>{const company=CompanySchema.parse(emptyCompany());assert.equal(company.employeeCount,null);assert.equal(company.headquartersRegion,null);assert.deepEqual(company.licenses,[]);assert.equal(company.credit.grade,null);});
test('본사 소재지 미확인 시 서울로 추정한 자동 제외 금지',()=>{assert.equal(judge({apiRegions:['부산'],company:{region:null}}),null);assert.equal(judge({apiRegions:['부산'],company:{region:'서울'}}).ok,false);assert.equal(judge({apiRegions:[],company:{region:null}}).ok,true);});
test('증빙 없는 확인 완료·중복 식별자·비정상 날짜 차단',()=>{
  const company=emptyCompany();company.licenses=[{id:'L1',code:'6527',name:'점검 업종',held:true,proof:{source:'',verified:true,validUntil:null}}];assert.throws(()=>CompanySchema.parse(company));
  company.licenses[0].proof={source:'점검 증빙',verified:true,validUntil:'2026-02-30'};assert.throws(()=>CompanySchema.parse(company));
  company.licenses[0].proof.validUntil=null;company.licenses.push(structuredClone(company.licenses[0]));assert.throws(()=>CompanySchema.parse(company));
});
test('자격 AND·OR 및 유효기간·미보유·미확인 구분',()=>{
  const company=emptyCompany(),now=new Date('2026-12-23T00:00:00Z');
  company.licenses=[{id:'A',code:'6527',name:'점검 업종',held:true,proof:{source:'점검 등록증',verified:true,validUntil:null}},{id:'B',code:'3244',name:'점검 업종',held:false,proof:{source:'점검 대조',verified:true,validUntil:null}}];
  assert.equal(qualificationCheck({kind:'licenses',codes:['6527','3244'],mode:'all'},company,now).status,'unmet');
  assert.equal(qualificationCheck({kind:'licenses',codes:['6527','3244'],mode:'any'},company,now).status,'met');
  assert.equal(qualificationCheck({kind:'licenses',codes:['6527','9999'],mode:'all'},company,now).status,'unknown');
  company.licenses[0].proof.validUntil='2026-12-22';assert.equal(qualificationCheck({kind:'licenses',codes:['6527'],mode:'all'},company,now).status,'unknown');
  assert.equal(proofState({source:'증빙',verified:true,validUntil:'2026-12-23'},now),'verified');
  company.directProduction=[{id:'D',code:'8213160301',name:'점검 품명',held:true,proof:{source:'점검 확인증',verified:true,validUntil:null}}];
  assert.equal(qualificationCheck({kind:'directProduction',codes:['8213160301'],mode:'all'},company,now).status,'unknown');
});
test('일부 등록 자격 확인으로 전체 참가자격 충족 판정 금지',()=>{
  const company=emptyCompany();company.licenses=[{id:'A',code:'6527',name:'점검',held:true,proof:{source:'증빙',verified:true,validUntil:null}}];
  const fit=companyFit({title:'대학교 온라인 강의 제작',price:1e8,analysis:{keyReview:{license:{source:'점검 요청서',quote:'6527 등록',relation:'단일',items:[{code:'6527'}]}}}},company);
  assert.equal(fit.qualifications[0].status,'met');assert.equal(fit.totalScore,null);assert.equal(fit.pending,30);assert.equal(fit.decision,'자격 확인');
  const large=companyFit({title:'온라인 교육 콘텐츠 개발',price:1e9},company);assert.equal(large.decision,'컨소시엄 분담 검토');
});
