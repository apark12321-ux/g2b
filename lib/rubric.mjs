// Source references are extracted-text line numbers, never inferred PDF page numbers.
const types={
  eligibility:/참가\s*자격|입찰\s*자격|업종\s*코드|직접\s*생산|공동\s*수급|실적\s*제한/,
  tasks:/과업|제작|개발|산출물|납품|접근성|저작권|보안|검수|하자|교육과정|콘텐츠|촬영|운영\s*지원/,
  submission:/제출|마감|접수|발표|사본|원본|익명|무기명|분량|페이지|쪽\s*이내|표기\s*금지/,
  forms:/(?:별지|서식|붙임)\s*[\[<【(제 ]*\d|신청서|동의서|확약서|서약서|증명서|증명원|인감증명|사업자등록증|이행각서|사용인감계|위임장|산출내역서|가격제안서/,
};
const score=/^(.{2,120}?)\s*(?:[(:：|·\t ]|\[)\s*(\d{1,3}(?:\.\d+)?)\s*(점)?\s*[\])|]*$/;
export function extractRubric(sources,issues=[]){
 const result={sources:[],issues:[...issues],scores:[],limits:[],...Object.fromEntries(Object.keys(types).map(k=>[k,[]]))};
 const seen=new Set();
 for(const {name,text} of sources){
  if(!text?.trim())continue;
  result.sources.push(name);
  let context=0,previous='';
  const lines=text.split(/\r?\n/);
  for(let i=0;i<lines.length;i++){
   let line=lines[i].trim().replace(/[ \t]+/g,' ');
   if(!line)continue;
   if(/배\s*점|평가\s*(항목|기준|분야|요소|방법|표)/.test(line))context=40;
   else context--;
   const ref={file:name,line:i+1,quote:line.slice(0,480)};
   for(const [key,re] of Object.entries(types)){
    if(!re.test(line)||seen.has(key+line))continue;
    seen.add(key+line);
    if(result[key].length<60)result[key].push(ref);
    else if(result[key].length===60&&!result.issues.includes(key+' 추출 한도 초과'))result.issues.push(key+' 추출 한도 초과');
   }
   for(const m of line.matchAll(/(\d{1,3})\s*(?:쪽|페이지|[pP])\s*(?:이내|이하|미만|제한)/g)){
    if(!/발표|요약|PT/i.test(line))result.limits.push({...ref,max:Number(m[1])-(m[0].includes('미만')?1:0)});
   }
   const split=context>0&&/^\d{1,3}(?:\.\d+)?\s*점?$/.test(line);
   const pair=split?previous+' '+line:line;
   const m=pair.match(score);
   if(m&&(m[3]||context>0)&&Number(m[2])<=100&&/[가-힣a-z]/i.test(m[1])&&!/합계|소계|총점|만점|가점|감점|이상|미만|초과|이하|평점|등급|배점표/.test(m[1])){
    const label=m[1].replace(/^[\d.()\s•○-]+/,'').trim();
    const id=label+'|'+m[2];
    if(!seen.has(id)&&result.scores.length<80){
     seen.add(id);
     result.scores.push({...ref,quote:pair,line:split?i:i+1,label,points:Number(m[2]),kind:/가격/.test(label)?'가격':/정량|실적|경영|신용|인력보유/.test(label)?'정량':'기술'});
    }
   }
   previous=line.slice(0,120);
  }
 }
 return result;
}
export const cite=r=>r.file+' · 추출 '+r.line+'행';
