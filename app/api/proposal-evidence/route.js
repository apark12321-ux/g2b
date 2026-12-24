import {db} from '@/lib/supabase';
import {validateProofs} from '@/lib/evidence.mjs';
export async function POST(req){
 const body=await req.json().catch(()=>null);
 if(!validateProofs(body))return Response.json({error:'대조한 증빙 원본과 일치하지 않습니다.'},{status:400});
 const {error}=await db().from('app_settings').upsert({key:'proposal_proof_v1',value:JSON.stringify({work:body.work,grade:body.grade})});
 return Response.json({ok:!error},{status:error?503:200});
}