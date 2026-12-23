import {db} from '@/lib/supabase';
import {ownResult} from '@/lib/opening';
import {getKnowledgeCompany} from '@/lib/company-store';
import {z} from 'zod';
export const maxDuration=60;
const schema=z.object({key:z.string().min(1).max(160),owner:z.string().trim().max(50).optional(),action:z.enum(['rank','assign','view'])});
export async function POST(req){
 const parsed=schema.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return Response.json({error:'요청값 확인 필요'},{status:400});
 const {action,key,owner}=parsed.data;
 try{
  const {data:bid,error}=await db().from('bids').select('key,bid_no,bid_ord,matched_rules').eq('key',key).maybeSingle();
  if(error||!bid)return Response.json({error:'공고 없음'},{status:404});
  const id='bid_team:'+key;
  if(action==='rank'){
   const {profile}=await getKnowledgeCompany();
   const number=profile.businessNumber?.replace(/\D/g,'');
   if(number?.length!==10)return Response.json({error:'회사 자료에 사업자등록번호를 입력해 주세요.'},{status:422});
   const result=await ownResult(bid,number);
   if(result.rank){
    const {error}=await db().from('app_settings').upsert({key:'bid_rank:'+key,value:JSON.stringify(result)});
    if(error)throw error;
   }
   return Response.json(result);
  }
  const cardId='pick:card:'+key;
  const existing=await db().from('app_settings').select('value').eq('key',cardId).maybeSingle();
  if(existing.error)throw existing.error;
  if(existing.data){
   const card=JSON.parse(existing.data.value);
   if(action==='assign'&&owner!==undefined){
    const changed=await db().from('app_settings').update({value:JSON.stringify({...card,owner})}).eq('key',cardId).eq('value',existing.data.value).select('key').maybeSingle();
    if(!changed.data)return Response.json({error:'다른 사용자의 변경 사항을 새로고침하세요.'},{status:409});
    return Response.json({owner});
   }
   return Response.json({owner:card.owner});
  }
  if(action==='assign'&&owner!==undefined){
   const {error}=await db().from('app_settings').upsert({key:id,value:owner});
   if(error)throw error;
  }
  const {data,error:err}=await db().from('app_settings').select('value').eq('key',id).maybeSingle();
  if(err)throw err;
  return Response.json({owner:data?.value||''});
 }catch{return Response.json({error:'공유 저장소 또는 개찰 서비스 확인 필요'},{status:503});}
}
export async function GET(){
 const {data,error}=await db().from('app_settings').select('key,value').like('key','bid_rank:%').limit(500);
 if(error)return Response.json({error:'성적표 조회 실패'},{status:503});
 return Response.json(data.filter(x=>x.key.startsWith('bid_rank:')).map(x=>({key:x.key.slice(9),...JSON.parse(x.value)})));
}
