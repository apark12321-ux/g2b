import {NextResponse} from 'next/server';
import {collectPrespec} from '@/lib/prespec.mjs';
import {prespecStore} from '@/lib/prespec-store';
export const dynamic='force-dynamic';export const maxDuration=60;
// 공공데이터포털 사전규격정보서비스 활용신청 전에는 API가 403을 돌려준다.
// 권한이 생길 때까지 수집 단계가 매번 실패로 뜨지 않도록 403만 '건너뜀'으로 응답하고 원인을 남긴다.
const NO_PERMISSION=/사전규격 API 권한이 없습니다|응답 오류 \(403\)/;
export async function POST(){
  try{return NextResponse.json(await collectPrespec({store:prespecStore()}));}
  catch(error){
    const message=String(error?.message||'');
    if(NO_PERMISSION.test(message))return NextResponse.json({saved:0,complete:false,skipped:true,reason:message});
    return NextResponse.json({error:message},{status:503});
  }
}
