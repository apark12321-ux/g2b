import {SignJWT,jwtVerify} from 'jose';

export const SESSION_COOKIE='g2b_internal_session';
export const SESSION_SECONDS=8*60*60;
export function authConfigured(env=process.env){return typeof env.INTERNAL_LOGIN_PASSWORD==='string'&&env.INTERNAL_LOGIN_PASSWORD.length>=16&&typeof env.INTERNAL_SESSION_SECRET==='string'&&env.INTERNAL_SESSION_SECRET.length>=32;}
const signingKey=env=>new TextEncoder().encode(env.INTERNAL_SESSION_SECRET);
export async function issueSession(env=process.env){
  if(!authConfigured(env))throw new Error('접근 설정이 필요합니다.');
  return new SignJWT({role:'internal'}).setProtectedHeader({alg:'HS256'}).setSubject('internal').setIssuer('g2b-internal').setAudience('g2b-workspace').setIssuedAt().setExpirationTime(`${SESSION_SECONDS}s`).sign(signingKey(env));
}
export async function validSession(token,env=process.env){
  if(!token||!authConfigured(env))return false;
  try{const {payload}=await jwtVerify(token,signingKey(env),{algorithms:['HS256'],issuer:'g2b-internal',audience:'g2b-workspace',maxTokenAge:`${SESSION_SECONDS}s`});return payload.sub==='internal'&&payload.role==='internal'&&typeof payload.exp==='number';}catch{return false;}
}
export function sameOrigin(request){
  try{
    const origin=new URL(request.headers.get('origin')),target=new URL(request.url);
    const host=request.headers.get('host')||target.host;
    const forwarded=request.headers.get('x-forwarded-proto')?.split(',')[0].trim();
    const protocol=['http','https'].includes(forwarded)?`${forwarded}:`:target.protocol;
    return ['http:','https:'].includes(origin.protocol)&&origin.host.toLowerCase()===host.toLowerCase()&&origin.protocol===protocol;
  }catch{return false;}
}
const scheduled=new Set(['/api/collect','/api/analyze-pending','/api/prespec/collect']);
export function validCron(request,env=process.env){
  const secret=env.CRON_SECRET;
  return typeof secret==='string'&&secret.length>=32&&['GET','POST'].includes(request.method)&&scheduled.has(new URL(request.url).pathname)&&request.headers.get('authorization')===`Bearer ${secret}`;
}
