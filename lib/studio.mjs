import {z} from 'zod';
export const terms=['사업관리','화면 설계','촬영','편집','그래픽','품질관리','저작권','장비·대관','내용 전문가'];
const qty=z.number().nonnegative().max(10000);
export const rate=z.object({people:qty.int(),units:qty,unitPrice:z.number().int().nonnegative().max(1e9)});
export const basis=z.object({baseHours:qty.positive(),rows:z.array(rate).length(9),source:z.string().min(1).max(120)});
export const params=z.object({hours:qty.positive().optional(),discount:z.number().nonnegative().int().max(1e11).default(0),tax:z.enum(['10','0']).default('10'),rows:z.array(rate).length(9).optional(),format:z.enum(['portrait','landscape']).default('portrait')});
export function requirements(sources){
 const source=sources.find(x=>/제안\s*요청|과업\s*지시/.test(x.name))||sources[0];
 if(!source)return {};
 const lines=source.text.split(/\r?\n/).map((x,i)=>({text:x.trim(),line:i+1})).filter(x=>x.text);
 const text=lines.map(x=>x.text).join('\n');
 const mins=text.match(/총\s*([\d,]+)\s*분/),lessons=text.match(/(?:총\s*|동영상\s*콘텐츠\s*)(\d+)\s*차시/),duration=text.match(/(?:차시당|편당)\s*(\d+)\s*분/);
 const budget=text.match(/(?:용역|사업)\s*(?:예산|금액|비)\s*[:：]?\s*금?\s*([\d,]+)\s*원\s*\(\s*(?:VAT|부가세|부가가치세)\s*포함/i);
 const period=text.match(/계약일로부터\s*~?\s*\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.?/);
 const totalMinutes=mins?Number(mins[1].replaceAll(',','')):lessons&&duration?Number(lessons[1])*Number(duration[1]):null;
 const parts=text.match(/기술(?:능력)?평가\s*\((\d+)점\).{0,28}?(?:입찰)?가격평가\s*\((\d+)점\)/);
 const scores=[];
 if(parts&&+parts[1]+ +parts[2]===100){
  const i=lines.findIndex(x=>x.text.includes(parts[0]));
  const row=(label,points,kind,j)=>({label,points,kind,file:source.name,line:lines[j].line,quote:lines[j].text});
  const start=lines.findIndex(x=>x.text==='정량'),mid=lines.findIndex(x=>x.text==='정성'),end=lines.findIndex((x,k)=>k>mid&&x.text==='가격평가');
  if(start>=0&&mid>start&&end>mid){
   for(const [j,x] of lines.entries()){
    if(j<=start||j>=end)continue;
    if(j<mid&&/^신용평가$|유사사업 수행실적$/.test(x.text)&&!scores.some(s=>s.label===x.text)){
     const block=lines.slice(j+1,mid).map(y=>y.text);
     const n=block.find(t=>/^\d+$/.test(t));
     if(n)scores.push(row(x.text,+n,'정량',j));
    }
    if(j>mid&&/^[가-힣][^()]{1,35}$/.test(x.text)&&lines[j+1]?.text.startsWith('-')){
     let k=j+1;while(lines[k]?.text.startsWith('-'))k++;
     const vals=lines.slice(k,k+5).map(y=>y.text);
     if(vals.length===5&&vals.every(t=>/^\d+$/.test(t))&&vals[0]===vals[4])scores.push(row(x.text,+vals[0],'기술',j));
    }
   }
  }
  if(scores.reduce((a,x)=>a+x.points,0)!==+parts[1])scores.splice(0,scores.length,row('기술능력평가',+parts[1],'기술',i));
  scores.push(row('입찰가격',+parts[2],'가격',i));
 }
 const evidence=lines.filter(x=>/인력|담당 강사|저작물|하자|차시당|총\s*\d+차시|LMS|교수자|자막|검수|시연|교육과정|제작|학습자|납품|산출물|라이선스|계약일로부터|실습|평가 자료|만족도|영상|성과지표/.test(x.text)&&x.text.length>=14&&x.text.length<330).slice(0,95);
 return {file:source.name,scores,lessons:Number(lessons?.[1])||null,duration:Number(duration?.[1])||null,totalMinutes,period:period?.[0]||null,budget:budget?Number(budget[1].replaceAll(',','')):null,evidence,areas:lines.filter((x,i)=>/^\d+차시$/.test(lines[i+1]?.text)&&/^\d+분$/.test(lines[i+2]?.text)&&x.text!=='합계').map((x,i)=>x.text).slice(0,12)};
}
export function estimate(info,settings,options={},price=null){
 const opt=params.parse(options),warnings=[];
 const hours=opt.hours??(info.totalMinutes?info.totalMinutes/60:null);
 if(!settings&&!opt.rows)warnings.push('내부 참고 단가 미등록');
 if(!hours&&!opt.rows)warnings.push('영상 총시간 미확인 · 투입량 산정 보류');
 const rows=terms.map((label,i)=>{
  const base=settings?.rows[i],custom=opt.rows?.[i];
  const people=custom?.people??base?.people??null,unitPrice=custom?.unitPrice??base?.unitPrice??null;
  const scale=hours&&base?hours/settings.baseHours:null;
  const units=custom?.units??(scale?Math.ceil(base.units*(i<7?Math.max(0.5,scale):scale)*100)/100:null);
  const amount=[people,units,unitPrice].includes(null)?null:Math.round(people*units*unitPrice);
  if(amount!==null&&(!Number.isSafeInteger(amount)||amount>1e12))throw Error('range');
  return {label,people,unitPrice,units,amount,hourly:i>=7};
 });
 const supply=rows.every(r=>r.amount!==null)?rows.reduce((a,x)=>a+x.amount,0):null;
 const vat=supply===null?null:Math.round(supply*Number(opt.tax)/100);
 const gross=supply===null?null:supply+vat;
 const final=gross===null||opt.discount>gross?null:gross-opt.discount;
 if(gross!==null&&opt.discount>gross)warnings.push('할인액이 총계보다 큽니다.');
 if(final!=null&&info.budget&&final>info.budget)warnings.push('VAT 포함 사업예산 초과');
 if(price&&price!==final)warnings.push('가격제안서와 견적서 금액 불일치');
 if(!opt.rows)warnings.push('과거 사업 기준 환산 견적 · 공정별 인력·단가와 범위 확인 필요');
 return {rows,hours,discount:opt.discount,tax:+opt.tax,supply,vat,gross,final,warnings,source:opt.rows?'사용자 입력':settings?.source||'미등록'};
}
