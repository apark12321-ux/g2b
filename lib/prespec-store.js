import {db} from './supabase';
export function prespecStore(){
  const client=db();
  return {
    async acquire(kind){const {data,error}=await client.rpc('acquire_prespec_collection',{p_kind:kind});if(error)throw new Error('사전규격 수집 저장소 설정을 확인해 주세요.');return data;},
    async load(kind){const {data,error}=await client.from('collection_state').select('cursor,completed_until').eq('id',`prespec:${kind}`).maybeSingle();if(error)throw new Error('수집 진행 상태 조회 실패');return data;},
    async save(records){if(!records.length)return;const {error}=await client.from('prespecs').upsert(records,{onConflict:'key',defaultToNull:false});if(error)throw new Error('사전규격 저장 실패');},
    async checkpoint(kind,owner,patch){const {data,error}=await client.from('collection_state').update(patch).eq('id',`prespec:${kind}`).eq('lock_owner',owner).select('id');if(error||!data?.length)throw new Error('사전규격 수집 상태 저장 실패');},
    async release(kind,owner){const {error}=await client.from('collection_state').update({locked_until:null,lock_owner:null}).eq('id',`prespec:${kind}`).eq('lock_owner',owner);if(error)throw new Error('수집 잠금 해제 실패. 2분 후 자동 만료.');},
  };
}
