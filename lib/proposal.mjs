import {companyFit} from './company-fit.mjs';
import {proofState} from './company-schema.mjs';
import {cite} from './rubric.mjs';
const stages=[
 ['과업 범위 및 착수 계획','총괄 책임자가 요구사항별 대상, 수량, 납품 형식, 승인 담당자를 정리합니다. 착수회의에서 범위와 검수 기준을 확정하고 변경 요청마다 일정과 비용 영향을 기록합니다.','과업 대조표 · 착수 보고서'],
 ['교육 설계 및 원고 개발','교수설계자가 학습 대상과 선수 지식을 분석하고 차시별 목표, 사례, 확인 문제를 연결합니다. 내용 전문가와 원고를 검토한 뒤 화면별 내레이션과 시각 자료를 확정합니다.','차시 설계서 · 스토리보드'],
 ['촬영 및 편집','연출 담당자가 시범 영상을 제작해 강의 화면과 자료 화면의 비율, 음량, 자막 가독성을 검토합니다. 승인된 시안을 기준으로 본편을 편집하고 파일별 수정 이력을 관리합니다.','시범 영상 · 편집본 · 자막 파일'],
 ['품질 및 접근성 검수','검수자가 원고와 최종본의 용어, 수치, 자막 타이밍을 대조합니다. PC와 모바일에서 재생과 탐색을 시험하고 결함별 담당자와 재검사 결과를 기록합니다.','환경별 시험표 · 결함 조치 내역'],
 ['보안 및 권리 관리','자료별 출처, 이용 범위, 허가 기간을 확인한 후 사용합니다. 담당자별 접근 권한을 구분하고 인계 후 보관 대상과 폐기 대상을 구분해 처리 기록을 남깁니다.','권리 대장 · 자료 인수인계서'],
 ['일정 및 납품 관리','착수, 시안 검토, 본 제작, 검수, 인계 순서로 승인 시점을 관리합니다. 지연 위험은 주간 회의에서 우선순위와 대체 일정을 지정하고 납품 목록을 실제 파일과 대조합니다.','공정표 · 납품 목록 · 보완 이력']
];
const money=n=>n==null?'[확인 필요]':n.toLocaleString('ko-KR')+'원';
const field=x=>x==null||x===''?'[확인 필요]':String(x);
export function mask(value,profile){
 let text=String(value).normalize('NFKC');
 const terms=[profile.legalName,profile.legalName.replace(/주식회사|\(주\)|㈜/g,''),profile.businessNumber,...profile.staff.map(s=>s.name)].filter(x=>x?.trim());
 for(const term of terms){
  const pattern=[...term.normalize('NFKC').replace(/[\s-]/g,'')].map(c=>c.replace(/[.*+?^$\x7b\x7d()|[\]\\]/g,'\\$&')).join('[\\s-]*');
  if(pattern)text=text.replace(new RegExp(pattern,'gi'),'[비공개]');
 }
 return text.replace(/[\w.+-]+@[\w.-]+|\d{3}[- ]?\d{2}[- ]?\d{5}|0\d{1,2}[- ]?\d{3,4}[- ]?\d{4}|https?:\/\/\S+/gi,'[비공개]');
}
export function plan(bid,company,r,input={},now=new Date()){
 const fit=companyFit(bid,company,now);
 const problems=[...r.issues], add=s=>problems.push(s);
 const deadline=bid.close_at?new Date(bid.close_at):null;
 const asOf=deadline>now?deadline:now;
 const total=r.scores.reduce((s,x)=>s+x.points,0);
 if(!deadline)add('공고 마감일 미확인');else if(deadline<=now)add('공고 마감 경과');
 if(!r.sources.length)add('원문 판독 불가');
 if(!r.tasks.length)add('과업 범위 미확인');
 if(!r.eligibility.length||!fit.qualifications.length||fit.qualifications.some(q=>q.status!=='met'))add('참가자격 전 항목 대조 필요');
 if(total!==100)add('배점 합계 '+total+'점 · 총점 및 상하위 중복 확인');
 if(!r.forms.length)add('지정 서식 목록 미확인');
 if(!r.submission.length)add('제출 방법·기한 미확인');
 if(!input.approved&&bid.status!=='join')add('참여 승인 대기');
 if(fit.decision==='불참 검토'||bid.status==='pass')add('불참 검토 사유 해소 필요');
 if(fit.budget.id==='consortium')add('10억 이상 · 분담 범위 및 공동수급 협정 확인');
 const current=(row,expiry=false)=>{
  const valid=proofState(row.proof,asOf)==='verified'&&(!expiry||row.proof.validUntil);
  if(!valid)add('미확인·만료·기한 누락 증빙 제외 · '+(row.title||row.role||row.code||'신용등급'));
  return valid;
 };
 const licenses=[...company.licenses.filter(x=>current(x)),...company.directProduction.filter(x=>current(x,true))].filter(x=>x.held===true);
 const staff=company.staff.filter(x=>current(x)), work=company.performances.filter(x=>current(x)&&x.completedAt&&x.completedAt<=new Date(+now+32400000).toISOString().slice(0,10));
 const credit=current(company.credit,true)?company.credit.grade:null;
 if(!company.businessNumber||!licenses.length||!staff.length||!work.length||!credit)add('회사 기본 정보·등록 자격·인력·실적·신용 자료 확인');
 const {price,electronic}=input;
 if(!price||!electronic||!input.confirmed)add('가격 확정 대기');
 if(price&&electronic&&price!==electronic)add('전자투찰 예정액과 가격제안서 불일치');
 if(price&&bid.price&&price>bid.price)add('저장 예산·추정가격 초과 · 부가세 기준 확인');
 const validPrice=price&&input.confirmed&&price===electronic;
 const docPrice=validPrice?price:null;
 const intro=[bid.title,'공고번호  '+bid.key,'수요기관  '+field(bid.demand_org||bid.org)];
 const identity=['상호  '+company.legalName,'사업자등록번호  '+field(company.businessNumber),'소재지  '+field(company.headquartersRegion),'대표자 및 서명  [확인 필요]'];
 const registration=[['입찰참가 신청서',...intro,...identity,'위 사업에 대한 입찰 참가를 신청합니다.','신청일  [확인 필요]'],['등록 자격 및 직접생산',...licenses.map(x=>x.code+'  '+x.name+' · '+field(x.proof.validUntil))]];
 const quantitative=[['사업자 현황',...intro,...identity.slice(0,3),'상시 인력  '+field(company.employeeCount),'신용등급  '+field(credit)],['수행 실적',...work.map(x=>[x.title,x.client,x.completedAt,money(x.amount),x.scope].map(field).join('  /  '))],['참여 후보 인력',...staff.map(x=>[x.role,x.name,'경력 '+field(x.experienceYears)+'년'].map(field).join('  /  '))]];
 const technical=r.scores.filter(x=>x.kind==='기술');
 const sections=stages.filter((_,i)=>![1,2].includes(i)||/교육|영상|콘텐츠|강의|이러닝|MOOC|촬영/i.test(bid.title+r.tasks.map(t=>t.quote).join(' '))).map(([heading,body,out],i)=>{
  const task=r.tasks.find(t=>heading.split(/ 및 | /).some(k=>t.quote.includes(k)))||r.tasks[i];
  return [heading,...(task?['요청 사항  '+task.quote]:[]),body,'산출물  '+out];
 });
 const mapping=technical.map((x,i)=>{
  const match=sections.find(s=>x.label.split(/\s+/).some(w=>w.length>=2&&s.join(' ').includes(w)))||sections[i%sections.length];
  return [x.label+' · '+x.points+'점',match[0],match.at(-1)];
 });
 const scope=r.tasks.filter(x=>/(?:[0-9][\d,]*\s*(?:시간|건|차시|편|회|강|개|분)|KPI|성과지표|보고서|납품기한)/i.test(x.quote)&&x.quote.length>8).sort((a,b)=>Number(/KPI|성과지표|숏폼/.test(b.quote))-Number(/KPI|성과지표|숏폼/.test(a.quote))).slice(0,14);
 const qualitative=[['사업 개요',...intro,fit.budget.id==='consortium'?'공동수급 분담안 · 담당 과업 협의 필요':'수행 범위 및 평가 대응 계획',...scope.slice(0,3).map(t=>t.quote)],...sections,['평가 항목별 수행 계획',...mapping.map(a=>a.join(' / '))]];
 if(scope.length){
  const controls=['과업 수량 및 인수 기준'];
  for(const t of scope){
   controls.push('요청 사항  '+t.quote);
   if(/KPI|성과지표|보고서/i.test(t.quote))controls.push('총괄 책임자는 착수 시 지표별 산식, 목표치와 측정 주기를 협의합니다. 중간·결과보고서에 목표 대비 실적, 미달 원인과 보완 일정을 기록하고 검수 대장을 첨부합니다.');
   else if(/홍보|숏폼/.test(t.quote))controls.push('홍보 담당자는 행사 일정과 강의 공개일에 맞춰 월별 편성표를 작성합니다. 숏폼별 원본 구간, 사용 권리, 자막 검수와 승인 여부를 기록하고 게시 실적을 집계합니다.');
   else controls.push('제작 관리자는 작업별 분량과 완료 기한을 배정합니다. 납품 대장에서 계획과 승인된 실적을 대조하고 차이가 있으면 보완 일정을 제출합니다.');
  }
  qualitative.splice(-1,0,controls);
 }
 const pricing=[['가격제안서',...intro,...identity,'제안 총액  '+money(docPrice),'부가세 적용 여부 및 산출내역  [확인 필요]']];
 const anonymous=qualitative.map(a=>a.map(s=>mask(s,company)));
 const pages=qualitative.reduce((n,a)=>n+a.reduce((sum,t)=>sum+Math.ceil(t.length/38)+1,2),0);
 const estimate=Math.ceil(pages/31);
 const limit=r.limits.length?Math.min(...r.limits.map(x=>x.max)):null;
 if(!limit||estimate>limit)add(limit?'예상 분량 초과 · '+estimate+'쪽 / '+limit+'쪽':'본문 분량 제한 미확인');
 if(!input.key&&!bid.close_at)add('직접 입력 · 공고번호와 수요기관 대조');
 const decision=deadline&&deadline<=now||fit.decision==='불참 검토'||bid.status==='pass'?'불참 검토':fit.budget.id==='consortium'?'컨소시엄 분담 검토':problems.some(p=>/자격|원문|과업/.test(p))?'참여 보류':'참여 검토';
 const refs=Object.fromEntries(['scores','eligibility','tasks','forms','submission'].map(k=>[k,r[k].map(x=>x.quote+'  ['+cite(x)+']')]));
 const evidence=[...licenses,...staff,...work,...(credit?[company.credit]:[])].map(x=>[x.code||x.name||x.title||'신용등급',x.proof.source,x.proof.validUntil||'기한 미기재'].join(' / '));
 const report=[['참여 검토',...intro,decision,fit.budget.label,...fit.dimensions.map(d=>d.reason)],['평가 배점',...refs.scores],['평가 대응표',...r.scores.map(x=>x.label+' · '+x.points+'점 / '+(x.kind==='기술'?mapping.find(a=>a[0]===x.label+' · '+x.points+'점')?.[1]:x.kind+'제안서'))],['참가자격',...refs.eligibility],['요구사항',...refs.tasks],['제출 조건',...refs.submission],['서식 목록',...refs.forms],['증빙 대조',...evidence]];
 return {decision,total,estimate,limit,problems:[...new Set(problems)],registration,quantitative,qualitative,pricing,anonymous,report,refs,docPrice,fit};
}
