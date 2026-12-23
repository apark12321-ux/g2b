import {z} from 'zod';
const text=z.string().trim().max(1000),nullableText=text.nullable();
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(value=>{const parsed=new Date(value+'T00:00:00Z');return !Number.isNaN(parsed.getTime())&&parsed.toISOString().slice(0,10)===value;},'날짜 형식 오류').nullable();
const money=z.number().finite().nonnegative().max(1e15).nullable();
const proof=z.object({source:text,verified:z.boolean(),validUntil:date}).strict().refine(value=>!value.verified||value.source.length>0,'증빙 대조 완료에는 출처가 필요합니다.');
const credential=z.object({id:z.string().min(1).max(100),code:z.string().trim().min(1).max(30),name:text,held:z.boolean().nullable(),proof}).strict();
export const CompanySchema=z.object({
  schemaVersion:z.literal(1),companyId:z.literal('whomedia'),legalName:z.string().trim().min(1).max(100),businessNumber:nullableText,headquartersRegion:z.enum(['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주']).nullable(),employeeCount:z.number().int().nonnegative().max(100000).nullable(),
  licenses:z.array(credential).max(100),directProduction:z.array(credential).max(100),
  performances:z.array(z.object({id:text,title:text,client:text,completedAt:date,amount:money,scope:text,proof}).strict()).max(1000),
  staff:z.array(z.object({id:text,name:text,role:text,experienceYears:z.number().nonnegative().max(80).nullable(),proof}).strict()).max(1000),
  credit:z.object({grade:nullableText,proof}).strict(),costRates:z.array(z.object({id:text,role:text,unit:text,amount:money,proof}).strict()).max(100),
}).strict().superRefine((value,ctx)=>{for(const key of ['licenses','directProduction','performances','staff','costRates']){const ids=value[key].map(x=>x.id);if(new Set(ids).size!==ids.length)ctx.addIssue({code:'custom',path:[key],message:'항목 식별자가 중복되었습니다.'});}});
export const blankProof=()=>({source:'',verified:false,validUntil:null});
export const emptyCompany=()=>({schemaVersion:1,companyId:'whomedia',legalName:'(주)후미디어',businessNumber:null,headquartersRegion:null,employeeCount:null,licenses:[],directProduction:[],performances:[],staff:[],credit:{grade:null,proof:blankProof()},costRates:[]});
export function proofState(proof,now=new Date()){
  if(proof?.validUntil&&proof.validUntil<new Date(now.getTime()+9*3600e3).toISOString().slice(0,10))return 'expired';
  return proof?.verified&&proof?.source?'verified':'unknown';
}
export function qualificationCheck(requirement,company,now=new Date()){
  if(!requirement||!['licenses','directProduction'].includes(requirement.kind)||!['all','any'].includes(requirement.mode)||!Array.isArray(requirement.codes)||!requirement.codes.length)return {status:'unknown',reason:'자격 조건의 구조화 확인 필요'};
  const states=requirement.codes.map(code=>{
    const rows=(company?.[requirement.kind]||[]).filter(row=>row.code===code&&proofState(row.proof,now)==='verified'&&(requirement.kind!=='directProduction'||row.proof.validUntil));
    if(rows.some(row=>row.held===true))return 'met';
    if(rows.some(row=>row.held===false))return 'unmet';
    return 'unknown';
  });
  const status=requirement.mode==='all'?(states.includes('unmet')?'unmet':states.every(x=>x==='met')?'met':'unknown'):(states.includes('met')?'met':states.every(x=>x==='unmet')?'unmet':'unknown');
  return {status,codes:requirement.codes,reason:status==='unknown'?'미확인·만료 증빙 확인 필요':status==='met'?'유효한 증빙 대조 완료':'증빙 기준 자격 미충족'};
}
