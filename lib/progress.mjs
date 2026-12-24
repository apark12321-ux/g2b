export const checks=['참가 자격 및 증빙 유효기간','기관 지정 서식과 서명·날인','익명 처리 및 파일 형식·용량','투찰 금액 및 가격 서류','제출처·마감 시각 및 제출 권한'];
export const steps=['collect','analysis','write','review','submit','results'];
export const names=['공고 수집','공고 분석','제안서 작성','자동 검수·보완','제출 준비','개찰 조회'];
export function summarize(model,mode,zip){
 const q=model.quality||{};
 return {id:crypto.randomUUID(),at:new Date().toISOString(),mode,zip,ai:q.ai,second:q.second,
  covered:q.covered||0,fixed:q.fixed||0,open:q.open||0,total:q.audit?.length||0,problems:model.problems?.length||0};
}
export function status(b,{run,check,result},busy){
 const done=run?.zip&&check?.id===run.id?check.done:[];
 const reviewed=run?.total>0&&run.ai==='완료'&&(run.second==='AI 및 규칙 대조'||(!run.fixed&&run.second==='규칙 대조'));
 const verified=reviewed&&!run.open;
 const ready=verified&&!run.problems&&done.length===checks.length;
 const found=result&&(result.openings||result.awards||result.ranks);
 const analysis=!!b.analysis?.review;
 const labels=['수집 완료',busy?'분석 중':analysis?'분석 완료':'분석 대기',run?run.zip?'ZIP 생성':'초안 확인':'작성 대기',
 !run?'검수 대기':!reviewed?'검수 확인':run.open?run.open+'건 미흡':run.fixed?'보완 '+run.fixed+'건':'대조 완료',
 ready?'점검 완료':done.length+' / '+checks.length+' 확인',
 !result?'미조회':result.partial?'일부 응답':result.awards?'낙찰 공시':found?'개찰 공시':'공시 없음'];
 const ok=[true,analysis&&!busy,!!run,verified,ready,!!found&&!result.partial];
 const next=ok.findIndex(x=>!x);
 return {labels,ok,done,next:next<0?5:next};
}