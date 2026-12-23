import {NextResponse} from 'next/server';
import {getKnowledgeCompany,saveKnowledgeCompany} from '@/lib/company-store';
export const dynamic='force-dynamic';
export async function GET(){try{return NextResponse.json(await getKnowledgeCompany());}catch{return NextResponse.json({error:'회사 자료 저장소 설정을 확인해 주세요.'},{status:503});}}
export async function PUT(request){
  if(Number(request.headers.get('content-length')||0)>2_000_000)return NextResponse.json({error:'자료 크기가 너무 큽니다.'},{status:413});
  try{const {profile,revision}=await request.json();return NextResponse.json(await saveKnowledgeCompany(profile,revision));}
  catch(error){const issues=error.issues?.map(x=>`${x.path.join('.')}: ${x.message}`).slice(0,5);return NextResponse.json({error:issues?issues.join(' / '):error.status===409?error.message:'회사 자료와 저장소 설정을 확인해 주세요.'},{status:error.status||400});}
}
