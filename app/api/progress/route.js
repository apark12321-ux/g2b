import {z} from 'zod';
import {db} from '@/lib/supabase';
import {checks} from '@/lib/progress.mjs';
import {progress,save} from '@/lib/progress-store';
export const dynamic='force-dynamic';
const keySchema=z.string().regex(/^[A-Z0-9]{8,20}-\d{3}$/i);
const fail=(error,status)=>Response.json({error},{status});
export async function GET(req){
 const k=keySchema.safeParse(new URL(req.url).searchParams.get('key'));
 if(!k.success)return fail('공고번호와 차수 확인 필요',400);
 try{
  const {data,error}=await db().from('bids').select('key,title,org,demand_org,close_at,matched_rules,status,analysis').eq('key',k.data).maybeSingle();
  if(error)throw error;
  if(!data)return fail('저장된 공고가 없습니다.',404);
  return Response.json({bid:{...data,analysis:{review:!!data.analysis?.review}},...await progress(k.data)});
 }catch{return fail('진행 기록 조회 실패',503)}
}
export async function PUT(req){
 const parsed=z.object({key:keySchema,id:z.string().uuid(),done:z.array(z.number().int().min(0).max(checks.length-1)).max(checks.length)}).safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return fail('점검 항목 확인 필요',400);
 const {key,id,done}=parsed.data;
 try{
  const {run}=await progress(key);
  if(!run?.zip||run.id!==id)return fail('제출 파일 변경 · 새로고침 후 다시 확인해 주세요.',409);
  const check={id,done:[...new Set(done)],at:new Date().toISOString()};
  await save(key,'check',check);
  return Response.json({check});
 }catch{return fail('점검 기록 저장 실패',503)}
}