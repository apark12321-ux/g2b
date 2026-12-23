import {SignJWT} from 'jose/jwt/sign';
import {jwtVerify} from 'jose/jwt/verify';

export const SESSION_COOKIE='g2b_internal_session';
export const SESSION_SECONDS=8*60*60;
// Keep references explicit so server and middleware bundles resolve the same keys.
const runtimeEnv=()=>({INTERNAL_LOGIN_PASSWORD:process.env.INTERNAL_LOGIN_PASSWORD,INTERNAL_SESSION_SECRET:process.env.INTERNAL_SESSION_SECRET,CRON_SECRET:process.env.CRON_SECRET});
export function authConfigurationStatus(env=runtimeEnv()){
  const status=(value,min)=>typeof value!=='string'||value.length===0?'missing':value.length<min?'too_short':'ready';
  return {password:status(env.INTERNAL_LOGIN_PASSWORD,16),session:status(env.INTERNAL_SESSION_SECRET,32)};
}
export function authConfigured(env=runtimeEnv()){const status=authConfigurationStatus(env);return status.password==='ready'&&status.session==='ready';}
const signingKey=env=>new TextEncoder().encode(env.INTERNAL_SESSION_SECRET);
export async function issueSession(env=runtimeEnv()){
  if(!authConfigured(env))throw new Error('접근 설정이 필요합니다.');
  return new SignJWT({role:'internal'}).setProtectedHeader({alg:'HS256'}).setSubject('internal').setIssuer('g2b-internal').setAudience('g2b-workspace').setIssuedAt().setExpirationTime(`${SESSION_SECONDS}s`).sign(signingKey(env));
}
export async function validSession(token,env=runtimeEnv()){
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
export function validCron(request,env=runtimeEnv()){
  const secret=env.CRON_SECRET;
  return typeof secret==='string'&&secret.length>=32&&['GET','POST'].includes(request.method)&&scheduled.has(new URL(request.url).pathname)&&request.headers.get('authorization')===`Bearer ${secret}`;
}
