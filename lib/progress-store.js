import {db} from '@/lib/supabase';
import {summarize} from './progress.mjs';
export async function save(key,type,value){
 const {error}=await db().from('app_settings').upsert({key:'journey:'+type+':'+key,value:JSON.stringify(value)});
 if(error)throw error;
}
export async function recordRun(key,model,mode,zip){
 if(!key)return;
 try{await save(key,'run',summarize(model,mode,zip));}
 catch{console.warn('proposal progress write failed');model.problems.push('진행 기록 저장 실패');}
}
export async function progress(key){
 const prefix='journey:';
 const {data,error}=await db().from('app_settings').select('key,value').in('key',['run','check','result'].map(t=>prefix+t+':'+key));
 if(error)throw error;
 return Object.fromEntries(data.map(r=>[r.key.split(':')[1],JSON.parse(r.value)]));
}