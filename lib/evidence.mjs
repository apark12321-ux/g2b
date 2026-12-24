import {createHash} from 'node:crypto';
import {proofState} from './company-schema.mjs';
const hashes={work:'b2dc778c4090af67c871fe37dcf6f83d359839b4d05055e444fd922202e122a1',grade:'b298976c1db93139affbb0a94cb5fb05fb278c46db28e2cba259fd0195ac5b55'};
export const validateProofs=v=>Object.entries(hashes).every(([k,d])=>typeof v?.[k]==='string'&&createHash('sha256').update(Buffer.from(v[k],'base64')).digest('hex')===d);
export function proofRules(text){
 const s=text.replace(/\s+/g,' ');
 const eligible=s.match(/(?:입찰)?공고일 기준 (?:최근 )?(\d+)년 (?:이내|내) ([^。]{1,70}?) 대상 교육\s*콘텐츠 개발 용역 수행 1건 당 ([\d,]+)원 이상 실적 (\d+)건 이상/);
 const review=s.match(/(?:입찰)?공고일 기준 (?:최근 )?(\d+)년 (?:이내|내) (.{1,50}?) 대상 교육\s*콘텐츠 개발 실적 건수/);
 const years=s.match(/(?:최근|공고일 기준)\s*(\d+)년\s*(?:이내|내|간).{0,65}실적/);
 return {years:Number(eligible?.[1]||years?.[1])||null,minimum:eligible?Number(eligible[3].replaceAll(',','')):null,required:eligible?Number(eligible[4]):null,clients:eligible?.[2],evaluation:review?.[2],period:Number(review?.[1])||null,clause:eligible?.[0],review:review?.[0]};
}
const kst=d=>new Date(+new Date(d)+32400000).toISOString().slice(0,10);
function since(day,n){
 if(!n)return '';
 const y=Number(day.slice(0,4))-n;
 return y+day.slice(4).replace('-02-29',y%4?'-02-28':'-02-29');
}
export function shortlist(bid,profile,spec,now=new Date()){
 const rule=spec.proofRules||{},day=bid.posted_at?kst(bid.posted_at):null;
 const cutoff=day&&day<kst(now)?day:kst(now);
 const edu=/교육|교과|강의|강좌|이러닝|MOOC|콘텐츠|영상|학습/i.test(bid.title);
 const items=[],seen=new Set();
 const org=(bid.demand_org||bid.org||'').split('대학')[0].trim();
 for(const x of profile.performances){
  if(!x.completedAt||x.completedAt>cutoff||proofState(x.proof,now)!=='verified')continue;
  const id=[x.title,x.client,x.completedAt].join('').replace(/\s/g,'');
  if(seen.has(id))continue;
  seen.add(id);
  const university=/대학/.test(x.client),publicOrg=/공사$|공단$|청$|시청$|도청$/.test(x.client);
  const accepts=s=>!s||Boolean(university&&s.includes('대학')||publicOrg&&s.includes('공공')||!university&&!publicOrg&&s.includes('기업')&&/주식회사|\(주\)|㈜|^NE/.test(x.client));
  const field=x.title+' '+x.scope;
  const related=edu?/교육용|교과서|강의|온라인 강좌|교육콘텐츠/.test(field)&&!/홍보|전시관/.test(x.title):bid.title.split(/\s+/).some(w=>w.length>=3&&field.includes(w));
  if(!related||(!edu&&(rule.review||rule.required)))continue;
  const inRange=n=>!n||!day||x.completedAt>=since(day,n);
  const entry=Boolean(day&&rule.required&&inRange(rule.years)&&accepts(rule.clients)&&x.amount>=rule.minimum);
  const review=Boolean(day&&rule.review&&inRange(rule.period)&&accepts(rule.evaluation));
  if(!(entry||review||(!rule.review&&!rule.required&&inRange(rule.years))))continue;
  const weight=100*entry+20*review+15*university+10*(org.length>=3&&x.client.startsWith(org))+5*(/AI/i.test(bid.title)&&/AI/i.test(field));
  items.push({...x,entry,review,weight});
 }
 items.sort((a,b)=>b.weight-a.weight||b.completedAt.localeCompare(a.completedAt));
 return {day,rule,items,entry:items.filter(x=>x.entry).length,review:items.filter(x=>x.review).length};
}
export function applyProofs(m,selection){
 const {items,rule,entry,review,day}=selection;
 m.selection=selection;
 const status=rule.required&&day?'참가자격 후보 '+entry+'건 / 최소 '+rule.required+'건 · 건당 '+rule.minimum.toLocaleString('ko-KR')+'원 이상':'기간·발주처·금액 요건 원문 대조 필요';
 const score=rule.review&&day?'평가 대상 후보 '+review+'건 · '+rule.evaluation:'유사성 및 평가 인정 여부 확인';
 m.report.push(['수행실적 원문 대조','기준일 '+(day||'공고일 미확인'),rule.clause||status,rule.review||score,status,score]);
 m.quantitative[1]=['공고별 수행실적 및 증빙',status,score,...items.flatMap(x=>[
  (x.entry?'참가 후보 · ':'')+(x.review?'평가 후보 · ':'')+x.title,
  [x.client,x.completedAt,x.amount==null?'금액 확인 필요':x.amount.toLocaleString('ko-KR')+'원',x.scope].join(' / '),
  x.proof.source])];
 if(items.some(x=>x.id.startsWith('sw26-'))){
  m.problems.push('수행실적증명서 원본 열람 기간 30일 경과 · 제출 전 재발급 필요');
  m.quantitative[1].push('기존 증명서는 실적 대조용입니다. 새 증명서 발급 후 제출처와 사업명을 확인하세요.');
 }
 if(!day||!rule.required||entry<rule.required)m.problems.push(status);
 if(items.length)m.problems.push('유사실적 후보의 계약 범위와 발주처 인정 여부 확인');
}
