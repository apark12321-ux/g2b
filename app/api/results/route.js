import {save} from '@/lib/progress-store';
import {db} from '@/lib/supabase';
import {getKnowledgeCompany} from '@/lib/company-store';
import {kindMap,readResult,shapeRank,shapeAward,market} from '@/lib/results.mjs';
import {z} from 'zod';
export const maxDuration=60;
const schema=z.object({no:z.string().regex(/^[A-Z0-9]{8,20}$/i).optional(),ord:z.string().regex(/^\d{3}$/).default('000'),kind:z.enum(['servc','thng','cnstwk','frgcpt']).default('servc'),term:z.string().trim().max(55).default(''),days:z.number().int().min(1).max(30).default(7),page:z.number().int().min(1).max(3000).default(1)});
const stamp=n=>new Date(Date.now()+32400000-n*86400000).toISOString().slice(0,16).replace(/\D/g,'');
async function request(op,params,page=1){
 const keys=[process.env.SCSBID_API_KEY||process.env.G2B_API_KEY].filter(Boolean);
 let status='인증 설정 확인';
 for(const key of keys){
  try{
   const serviceKey=key.includes('%')?decodeURIComponent(key.trim()):key.trim();
   const query=new URLSearchParams({serviceKey,pageNo:String(page),numOfRows:'100',type:'json',...params});
   const response=await fetch('https://apis.data.go.kr/1230000/as/ScsbidInfoService/'+op+'?'+query,{signal:AbortSignal.timeout(10500),cache:'no-store'});
   if(!response.ok){if(status==='인증 설정 확인')status='조달청 HTTP '+response.status;continue;}
   return readResult(await response.json());
  }catch{status='조달청 응답 형식 또는 시간 초과';}
 }
 throw Error(status);
}
export async function POST(req){
 const input=schema.safeParse(await req.json().catch(()=>null));
 if(!input.success)return Response.json({error:'공고번호·차수 또는 검색 조건을 확인하세요.'},{status:400});
 const {no,ord,kind,term,days,page}=input.data;
 const suffix=kindMap[kind];
 const op='getOpengResultListInfo',win='getScsbidListSttus'+suffix;
 if(!no){
  if(days>1){
   // Keep each upstream query within a day. Cursor pages cover every 100-row block of that day.
   const day=Math.floor((page-1)/100),part=(page-1)%100+1;
   if(day>=days)return Response.json({error:'기간 초과'},{status:400});
   const start=stamp(day+1),end=stamp(day);
   try{
    const list=await request(win,{inqryDiv:'3',inqryBgnDt:start,inqryEndDt:end},part);
    const normalized=term.replaceAll('-','');
    const awards=list.rows.filter(x=>!term||(/^\d{10}$/.test(normalized)?String(x.bidwinnrBizno||'').replace(/\D/g,'')===normalized:[x.bidNtceNm,x.bidwinnrNm].some(v=>String(v||'').includes(term)))).map(shapeAward);
    const next=part*100<list.total&&part<100?page+1:day+1<days?(day+1)*100+1:null;
    return Response.json({awards,market:market(awards),total:list.total,page,window:{start,end,day:day+1,days,part,next},limited:!!term});
   }catch(e){return Response.json({error:e.message},{status:502});}
  }
  const params={inqryDiv:'3',inqryBgnDt:stamp(days),inqryEndDt:stamp(0)};
  if(term)params[/^\d{10}$/.test(term.replaceAll('-',''))?'bizno':'bidNtceNm']=term.match(/^\d{3}-?\d{2}-?\d{5}$/)?term.replaceAll('-',''):term;
  try{
   let result;
   try{result=await request(win+(term?'PPSSrch':''),params,page);}
   catch(err){
    if(!term)throw err;
    const list=await request(win,{inqryDiv:'3',inqryBgnDt:stamp(days),inqryEndDt:stamp(0)},page);
    const awards=list.rows.filter(x=>params.bizno?String(x.bidwinnrBizno||'').replace(/\D/g,'')===params.bizno:String(x.bidNtceNm||'').includes(term)).map(shapeAward);
    return Response.json({awards,market:market(awards),total:list.total,page,limited:true});
   }
   const awards=result.rows.map(shapeAward);
   return Response.json({awards,market:market(awards),total:result.total,page});
  }catch(e){return Response.json({error:e.message},{status:502});}
 }
 const q={inqryDiv:'4',bidNtceNo:no};
 const results=await Promise.allSettled([request(op+suffix,q),request(win,q),request(op+'OpengCompt',{bidNtceNo:no,bidNtceOrd:ord},page)]);
 const warnings=results.flatMap((r,i)=>r.status==='rejected'?[['개찰','낙찰','순위'][i]+' · '+r.reason.message]:[]);
 if(warnings.length===3)return Response.json({error:warnings.join(' / ')},{status:502});
 const exact=i=>(results[i].value?.rows||[]).filter(x=>x.bidNtceNo===no&&(x.bidNtceOrd||'000')===ord);
 const profile=await getKnowledgeCompany().catch(()=>null);
 const number=profile?.profile.businessNumber;
 const ranks=exact(2).map(x=>shapeRank(x,number));
 const openings=exact(0).map(shapeAward),awards=exact(1).map(shapeAward);
 const reasons=[];
 for(const [state,method,field] of [['유찰','Failing','nobidRsn'],['재입찰','Rebid','rbidRsn']]){
  if(openings.some(x=>x.status?.includes(state))){
   try{const list=await request(op+method,{bidNtceNo:no,bidNtceOrd:ord});reasons.push(...list.rows.filter(x=>x.bidNtceOrd===ord).map(x=>x[field]).filter(Boolean));}catch{warnings.push(state+' 사유 조회 실패');}
  }
 }
 if(page===1){
  const key=no+'-'+ord;
  try{
   const {data,error}=await db().from('bids').select('key,matched_rules').eq('key',key).maybeSingle();
   if(error)throw error;
   if(data&&(data.matched_rules?.find(x=>x.startsWith('kind:'))||'kind:servc')==='kind:'+kind){
    await save(key,'result',{at:new Date().toISOString(),openings:openings.length,awards:awards.length,ranks:ranks.length,partial:!!warnings.length});
   }
  }catch{warnings.push('진행 기록 저장 실패')}
 }
 return Response.json({no,ord,page,openings,awards,ranks,reasons,warnings,registered:String(number||'').replace(/\D/g,'').length===10,total:results[2].value?.total||0});
}
