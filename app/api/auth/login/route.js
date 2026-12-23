import {NextResponse} from 'next/server';
import {createHash,timingSafeEqual} from 'node:crypto';
import {db} from '@/lib/supabase';
import {SESSION_COOKIE,SESSION_SECONDS,authConfigured,authConfigurationStatus,issueSession,sameOrigin} from '@/lib/internal-auth.mjs';

let reportedInvalidConfig=false;

export async function POST(request){
  if(!sameOrigin(request))return NextResponse.json({error:'허용되지 않은 요청입니다.'},{status:403});
  if(!authConfigured()){
    if(!reportedInvalidConfig){console.error('Internal authentication configuration invalid',authConfigurationStatus());reportedInvalidConfig=true;}
    return NextResponse.json({error:'내부 접근 설정이 필요합니다.'},{status:503});
  }
  if(Number(request.headers.get('content-length')||0)>4096)return NextResponse.json({error:'입력 크기가 너무 큽니다.'},{status:413});
  let password;try{password=(await request.json()).password;}catch{}
  if(typeof password!=='string'||password.length>512)return NextResponse.json({error:'비밀번호를 확인해 주세요.'},{status:400});
  try{
    const ip=(request.headers.get('x-real-ip')||request.headers.get('x-forwarded-for')||'unknown').split(',')[0].trim().slice(0,100);
    const bucket=createHash('sha256').update(process.env.INTERNAL_SESSION_SECRET+'|'+ip).digest('hex');
    for(const [key,limit] of [['all',60],[bucket,10]]){
      const result=await db().rpc('reserve_internal_login_attempt',{p_bucket:key,p_limit:limit});
      if(result.error||typeof result.data!=='boolean')throw new Error('접근 설정 오류');
      if(!result.data)return NextResponse.json({error:'로그인 요청이 많습니다. 15분 후 다시 시도해 주세요.'},{status:429,headers:{'Retry-After':'900'}});
    }
    const actual=createHash('sha256').update(password).digest(),expected=createHash('sha256').update(process.env.INTERNAL_LOGIN_PASSWORD).digest();
    if(!timingSafeEqual(actual,expected))return NextResponse.json({error:'비밀번호를 확인해 주세요.'},{status:401});
    const response=NextResponse.json({ok:true});
    response.cookies.set(SESSION_COOKIE,await issueSession(),{httpOnly:true,secure:process.env.VERCEL==='1'||new URL(request.url).protocol==='https:'||request.headers.get('x-forwarded-proto')==='https',sameSite:'strict',path:'/',maxAge:SESSION_SECONDS});
    response.headers.set('Cache-Control','no-store');return response;
  }catch{return NextResponse.json({error:'로그인 설정을 확인해 주세요.'},{status:503});}
}
