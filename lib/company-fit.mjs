import {keywordFit,budgetTier} from './company-policy.mjs';
import {qualificationCheck} from './company-schema.mjs';
export function companyFit(bid,company,now=new Date()){
  const keywords=keywordFit(bid.title,[bid.org,bid.demand_org].filter(Boolean).join(' ')),budget=budgetTier(bid.price);
  const license=bid.analysis?.keyReview?.license;
  const verifiedLicense=license?.source&&license?.quote&&['모두','택일','단일'].includes(license.relation)&&license.items?.length&&license.items.every(item=>/^\d{4}$/.test(item.code));
  const requirements=Array.isArray(bid.analysis?.companyRequirements)?bid.analysis.companyRequirements:verifiedLicense?[{kind:'licenses',mode:license.relation==='택일'?'any':'all',codes:license.items.map(item=>item.code)}]:null;
  const qualifications=Array.isArray(requirements)?requirements.map(r=>qualificationCheck(r,company,now)):[];
  const dimensions=[{id:'business',maximum:40,score:keywords.excluded.length?0:Math.min(40,(keywords.core.length?25:0)+Math.min(10,keywords.context.length*5)+(keywords.preferredOrganization.length?5:0)),reason:keywords.excluded.length?'제외 키워드 일치':keywords.core.join(', ')||'핵심 키워드 미일치'},
    {id:'budget',maximum:30,score:budget.id==='unknown'?null:({small:10,main:30,challenge:20,consortium:15}[budget.id]),reason:budget.label},
    {id:'qualification',maximum:30,score:qualifications.some(x=>x.status==='unmet')?0:null,reason:qualifications.length?'등록 자격 대조 · 기타 참가자격·실적·인력 별도 확인':'자격 조건·회사 증빙 확인 필요'}];
  const known=dimensions.filter(x=>x.score!==null),knownScore=known.reduce((s,x)=>s+x.score,0),knownMaximum=known.reduce((s,x)=>s+x.maximum,0);
  const blocked=bid.analysis?.gate?.ok===false||qualifications.some(x=>x.status==='unmet')||keywords.excluded.length>0;
  return {keywords,budget,qualifications,dimensions,knownScore,knownMaximum,pending:100-knownMaximum,totalScore:knownMaximum===100?knownScore:null,
    decision:blocked?'불참 검토':budget.id==='consortium'?'컨소시엄 분담 검토':'자격 확인',
    basis:'업무·예산·확인된 자격 기준 선별 점수. 수주 확률 및 정량평가 점수와 별개.',budgetBasis:'저장된 예산·추정가격 기준. 부가세 포함 여부 원문 확인 필요'};
}
