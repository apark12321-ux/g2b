import {NextResponse} from 'next/server';
import {collectPrespec} from '@/lib/prespec.mjs';
import {prespecStore} from '@/lib/prespec-store';
export const dynamic='force-dynamic';export const maxDuration=60;
// 임시 진단: 실패 원인별로 HTTP 상태 코드를 나눠 Actions 로그(HTTP 코드)만으로 원인을 식별한다.
const DIAG=[['응답 오류 (403)',531],['응답 오류 (404)',532],['응답 오류',533],['처리 실패',534],['인증 설정',535],['주소를 확인',536],['조회 범위',537],['연결에 실패',538],['응답 형식',539],['저장소 설정',540],['진행 상태 조회',541],['수집 상태 저장',542],['잠금 해제',543],['사전규격 저장',544],['식별자',545]];
function failStatus(message){for(const [k,v] of DIAG)if(message.includes(k))return v;return 549;}
export async function POST(){try{return NextResponse.json(await collectPrespec({store:prespecStore()}));}catch(error){const message=String(error?.message||'');return NextResponse.json({error:message},{status:failStatus(message)});}}
