import {db} from '@/lib/supabase';
import {basis} from '@/lib/studio.mjs';
const key='quotation_reference_v1';
export async function POST(req){
 const parsed=basis.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return Response.json({error:'입력 형식 오류'},{status:400});
 const {error}=await db().from('app_settings').insert({key,value:JSON.stringify(parsed.data)});
 return error?Response.json({error:'기준 중복 또는 저장 오류'},{status:409}):Response.json({ok:true});
}
