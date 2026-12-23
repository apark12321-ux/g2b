import {db} from '@/lib/supabase';
import {board,person} from '@/lib/workspace.mjs';
import {z} from 'zod';
export const dynamic='force-dynamic';
const fail=(error,status=400)=>Response.json({error},{status});
export async function GET(){
 const {data,error}=await db().from('app_settings').select('key,value').like('key','pick:%').limit(1000);
 if(error)return fail('업무 자료 조회 실패',503);
 const records=Object.fromEntries(data.filter(x=>/^pick:(card|person):/.test(x.key)).map(x=>[x.key.slice(5),JSON.parse(x.value)]));
 const legacy=await db().from('app_settings').select('key,value').like('key','bid_team:%').limit(1000);
 for(const x of legacy.data||[])if(x.key.startsWith('bid_team:')&&!records['card:'+x.key.slice(9)])records['owner:'+x.key.slice(9)]=x.value;
 return Response.json(records);
}
const schema=z.discriminatedUnion('type',[
 z.object({type:z.literal('card'),id:z.string().regex(/^[\w:-]{1,120}$/),value:board}),
 z.object({type:z.literal('person'),id:z.uuid(),value:person})
]);
export async function PUT(req){
 const parsed=schema.safeParse(await req.json().catch(()=>null));
 if(!parsed.success)return fail('이름, 금액 범위 또는 입력 형식을 확인하세요.');
 const {type,id,value}=parsed.data;
 if(type==='card'){
  const {data,error}=await db().from('bids').select('key').eq('key',id).maybeSingle();
  if(error||!data)return fail('공고가 없습니다.',404);
 }
 const row={key:'pick:'+type+':'+id,value:JSON.stringify(value)};
 const {error}=await db().from('app_settings').upsert(row);
 if(error)return fail('저장 실패',503);
 return Response.json(value);
}
