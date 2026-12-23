import {NextResponse} from 'next/server';
import {SESSION_COOKIE,authConfigured,validSession,validCron,sameOrigin} from './lib/internal-auth.mjs';

export async function middleware(request){
  const path=request.nextUrl.pathname;
  const loginURL=new URL('/login',request.url);
  const host=request.headers.get('host');if(host)loginURL.host=host;
  const protocol=request.headers.get('x-forwarded-proto')?.split(',')[0].trim();if(['http','https'].includes(protocol))loginURL.protocol=`${protocol}:`;
  if(path==='/login'||path==='/api/auth/login')return NextResponse.next();
  if(validCron(request))return NextResponse.next();
  const api=path.startsWith('/api/');
  if(!authConfigured())return api?NextResponse.json({error:'내부 접근 설정이 필요합니다.'},{status:503}):NextResponse.redirect(loginURL);
  if(!await validSession(request.cookies.get(SESSION_COOKIE)?.value))return api?NextResponse.json({error:'로그인이 필요합니다.'},{status:401}):NextResponse.redirect(loginURL);
  if(!['GET','HEAD','OPTIONS'].includes(request.method)&&!sameOrigin(request))return NextResponse.json({error:'허용되지 않은 요청입니다.'},{status:403});
  const response=NextResponse.next();response.headers.set('Cache-Control','private, no-store');return response;
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico|icons/|icon.svg|logo-whomedia.png|manifest.webmanifest|sw.js).*)']};
