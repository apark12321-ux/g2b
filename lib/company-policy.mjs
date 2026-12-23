export const TARGET_KEYWORDS=['이러닝','e-러닝','elearning','e-learning','영상 개발','영상 제작','동영상 제작','K-MOOC','KMOOC','MOOC','대학교 온라인 교육 콘텐츠','대학 온라인 강의','온라인 교육 영상','온라인 콘텐츠 개발','온라인 콘텐츠 제작','온라인 강의','온라인 교육','교육 콘텐츠','학습 콘텐츠','강의 영상','교수설계','EBS'];
export const CONTEXT_KEYWORDS=['대학','교과목','원격수업','평생교육','LMS','마이크로러닝','교육청','연수원'];
export const EXCLUDE_KEYWORDS=['CCTV','영상감시','영상정보처리기기','게임','웹툰','행사 대행','인쇄'];
const norm=value=>String(value||'').normalize('NFKC').toLowerCase().replace(/[\s·_\-]+/g,'');
export function keywordFit(title,organization=''){
  const text=norm(title),org=norm(organization);
  const core=TARGET_KEYWORDS.filter(word=>text.includes(norm(word))),context=CONTEXT_KEYWORDS.filter(word=>text.includes(norm(word)));
  const excluded=EXCLUDE_KEYWORDS.filter(word=>text.includes(norm(word)));
  const preferredOrganization=['대학교','대학','국가평생교육진흥원','EBS','교육청','연수원'].filter(word=>org.includes(norm(word)));
  return {matched:core.length>0&&excluded.length===0,core,context,excluded,preferredOrganization};
}
export function budgetTier(value){
  const amount=typeof value==='number'?value:Number(String(value??'').replaceAll(',',''));
  if(!Number.isFinite(amount)||amount<=0)return {id:'unknown',label:'예산 미확인',amount:null,position:'확인 필요'};
  if(amount<30_000_000)return {id:'small',label:'소액 검토',amount,position:'작성 비용 검토'};
  if(amount<=300_000_000)return {id:'main',label:'단독 주력',amount,position:'단독 검토'};
  if(amount<1_000_000_000)return {id:'challenge',label:'단독·주관 도전',amount,position:'실적·인력 정밀 확인'};
  return {id:'consortium',label:'컨소시엄 분담',amount,position:'콘텐츠·영상·홍보 분담 검토'};
}
