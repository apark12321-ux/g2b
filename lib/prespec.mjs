const BASE='https://apis.data.go.kr/1230000/ao/HrcspSsstndrdInfoService';
export const PRESPEC_KINDS={servc:'Servc',thng:'Thng',cnstwk:'Cnstwk',frgcpt:'Frgcpt'};
const stamp=iso=>new Date(new Date(iso).getTime()+9*3600e3).toISOString().slice(0,16).replace(/[-T:]/g,'');
export function prespecDate(value){
  const text=String(value||'').trim();if(!text)return null;
  const local=text.match(/^(\d{4})[-/]?(\d{2})[-/]?(\d{2})[ T]?(\d{2}):?(\d{2})(?::?(\d{2}))?$/);
  const date=new Date(local?`${local[1]}-${local[2]}-${local[3]}T${local[4]}:${local[5]}:${local[6]||'00'}+09:00`:text);
  return Number.isFinite(date.getTime())?date.toISOString():null;
}
export function normalizePrespec(item,kind='servc'){
  const no=String(item.bfSpecRgstNo||'').trim(),title=String(item.prdctClsfcNoNm||'').trim();
  if(!PRESPEC_KINDS[kind]||!no||!title)throw new Error('사전규격 식별자·품명 확인 필요');
  const files=[];
  for(let n=1;n<=5;n++){try{const url=new URL(String(item[`specDocFileUrl${n}`]||'').replaceAll('&amp;','&'));if(!['https:','http:'].includes(url.protocol))continue;files.push({name:String(item[`specDocFileNm${n}`]||`규격문서 ${n}`),url:url.href});}catch{}}
  const price=Number(String(item.asignBdgtAmt??'').replaceAll(',',''));
  return {key:`${kind}:${no}`,spec_no:no,kind,title,org:item.orderInsttNm||null,demand_org:item.rlDminsttNm||null,price:Number.isFinite(price)&&price>0?price:null,posted_at:prespecDate(item.rgstDt||item.rcptDt),changed_at:prespecDate(item.chgDt),opinion_close_at:prespecDate(item.opninRgstClseDt),files,linked_bid_numbers:String(item.bidNtceNoList||''),raw:item,updated_at:new Date().toISOString()};
}
export function newPrespecCursor(previous,now=new Date()){
  if(previous?.cursor?.until)return previous.cursor;
  const until=now.toISOString(),floor=now.getTime()-7*864e5;
  const last=Date.parse(previous?.completed_until||'');
  return {from:new Date(Number.isFinite(last)?Math.max(floor,last-3600e3):floor).toISOString(),until,division:1,page:1};
}
export async function fetchPrespecPage({cursor,kind='servc',fetchImpl=fetch,key=process.env.G2B_PRESPEC_API_KEY||process.env.G2B_API_KEY,base=process.env.G2B_PRESPEC_API_URL||BASE}){
  if(!key)throw new Error('사전규격 API 인증 설정이 필요합니다.');
  if(!PRESPEC_KINDS[kind])throw new Error('지원하지 않는 업무 구분입니다.');
  const endpoint=new URL(`${base.replace(/\/$/,'')}/getPublicPrcureThngInfo${PRESPEC_KINDS[kind]}`);
  if(endpoint.protocol!=='https:'||endpoint.hostname!=='apis.data.go.kr')throw new Error('사전규격 API 주소를 확인해 주세요.');
  if(new Date(cursor.until)-new Date(cursor.from)>7*864e5||new Date(cursor.from)>new Date(cursor.until))throw new Error('사전규격 조회 범위는 7일 이내여야 합니다.');
  let decodedKey=key;try{decodedKey=decodeURIComponent(key);}catch{}
  const query=new URLSearchParams({serviceKey:decodedKey,pageNo:String(cursor.page),numOfRows:'100',inqryDiv:String(cursor.division),inqryBgnDt:stamp(cursor.from),inqryEndDt:stamp(cursor.until),type:'json'});
  let response;try{response=await fetchImpl(`${endpoint}?${query}`,{cache:'no-store',signal:AbortSignal.timeout(15000)});}catch{throw new Error('사전규격 API 연결에 실패했습니다. 다음 수집에서 재시도합니다.');}
  if(!response.ok)throw new Error(response.status===403?'사전규격 API 권한이 없습니다(HTTP 403). 공공데이터포털 사전규격정보서비스 활용신청을 확인해 주세요.':`사전규격 API 응답 오류 (${response.status})`);
  let value;try{value=await response.json();}catch{throw new Error('사전규격 API 응답 형식을 확인해 주세요.');}
  const header=value?.response?.header;
  if(!header||!['00','0'].includes(String(header.resultCode)))throw new Error(`사전규격 API 처리 실패 (${String(header?.resultCode||'').match(/^\d{1,3}$/)?.[0]||'응답 오류'})`);
  const body=value.response.body||{},raw=body.items?.item??body.items??[];
  const items=(Array.isArray(raw)?raw:typeof raw==='object'&&raw?[raw]:[]).filter(x=>x&&typeof x==='object'&&Object.keys(x).length);
  const total=Number(body.totalCount);
  return {items,complete:items.length===0||(Number.isFinite(total)&&total>0?cursor.page*100>=total:items.length<100)};
}
export async function collectPrespec({store,fetchPage=fetchPrespecPage,kind='servc',maxPages=4,now=new Date(),deadline=Date.now()+40000}){
  const owner=await store.acquire(kind);if(!owner)return {busy:true,complete:false,saved:0};
  let saved=0,pages=0;
  try{
    const previous=await store.load(kind),cursor=newPrespecCursor(previous,now);
    while(pages<maxPages&&Date.now()<deadline){
      const page=await fetchPage({cursor:{...cursor},kind});
      const records=page.items.map(item=>normalizePrespec(item,kind));
      await store.save(records);saved+=records.length;pages++;
      if(!page.complete){cursor.page++;await store.checkpoint(kind,owner,{cursor:{...cursor},completed_until:previous?.completed_until||null});continue;}
      if(cursor.division===1){cursor.division=3;cursor.page=1;await store.checkpoint(kind,owner,{cursor:{...cursor},completed_until:previous?.completed_until||null});continue;}
      await store.checkpoint(kind,owner,{cursor:null,completed_until:cursor.until});
      return {saved,pages,complete:true};
    }
    return {saved,pages,complete:false};
  }finally{await store.release(kind,owner);}
}
