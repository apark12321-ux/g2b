import {db} from './supabase';
import {CompanySchema,emptyCompany} from './company-schema.mjs';
export async function getKnowledgeCompany(){
  const {data,error}=await db().from('company_profiles').select('profile,revision,updated_at').eq('id','whomedia').maybeSingle();
  if(error)throw new Error('회사 자료 저장소 설정을 확인해 주세요.');
  return data?{...data,profile:CompanySchema.parse(data.profile)}:{profile:emptyCompany(),revision:0,updated_at:null};
}
export async function saveKnowledgeCompany(input,revision){
  const profile=CompanySchema.parse(input);
  if(!Number.isInteger(revision)||revision<0)throw new Error('저장 버전을 확인해 주세요.');
  const record={id:'whomedia',profile,revision:revision+1,updated_at:new Date().toISOString()};
  const query=revision===0?db().from('company_profiles').insert(record):db().from('company_profiles').update(record).eq('id','whomedia').eq('revision',revision);
  const {data,error}=await query.select('profile,revision,updated_at').maybeSingle();
  if(error?.code==='23505'||!error&&!data){const conflict=new Error('다른 화면에서 회사 자료가 변경되었습니다. 새로고침 후 다시 저장해 주세요.');conflict.status=409;throw conflict;}
  if(error)throw new Error('회사 자료를 저장하지 못했습니다.');return data;
}
