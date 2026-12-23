import {NextResponse} from 'next/server';
import {db} from '@/lib/supabase';
import {keywordFit,budgetTier} from '@/lib/company-policy.mjs';
export const dynamic='force-dynamic';
export async function GET(){
  try{const {data,error}=await db().from('prespecs').select('key,spec_no,kind,title,org,demand_org,price,posted_at,changed_at,opinion_close_at,files,linked_bid_numbers').order('updated_at',{ascending:false}).limit(500);if(error)throw error;
    const records=(data||[]).map(row=>({...row,fit:keywordFit(row.title,[row.org,row.demand_org].join(' ')),budget:budgetTier(row.price)}));
    return NextResponse.json({records,limit:500});
  }catch{return NextResponse.json({error:'사전규격 저장소 설정을 확인해 주세요.'},{status:503});}
}
