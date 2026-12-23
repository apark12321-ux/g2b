'use client';
import {useEffect,useState} from 'react';
import {emptyPerson,calendar,org,match,stages,initialCard} from '@/lib/workspace.mjs';
import PickCard from '@/components/PickCard';
import Practice from '@/components/Practice';
import Results from '@/components/Results';
const tabs={feed:'맞춤 공고',board:'관심 보드',org:'기관별',results:'개찰·낙찰',people:'팀·필터',practice:'실전 연습'};
async function read(url,opts){const res=await fetch(url,opts);const x=await res.json();if(!res.ok)throw Error(x.error);return x}
function exportDates(rows){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([calendar(rows)],{type:'text/calendar'}));a.download='마감일정.ics';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
export default function Desk(){
 const [tab,A]=useState('feed'),[bids,L]=useState([]),[store,S]=useState({}),[error,E]=useState(''),[profile,P]=useState(''),[search,Q]=useState(''),[stage,H]=useState(''),[inst,I]=useState(''),[key,K]=useState(''),[owner,O]=useState(''),[ready,D]=useState(false);
 useEffect(()=>{
  const view=new URLSearchParams(location.search).get('view');if(Object.hasOwn(tabs,view))A(view);
  Promise.all([read('/api/bids'),read('/api/workspace')]).then(([x,y])=>{L(x.bids);S(y);P(localStorage.getItem('pick-person')||'');D(true)}).catch(e=>E(e.message));
 },[]);
 const people=Object.entries(store).filter(([k])=>k.startsWith('person:')).map(([id,p])=>({...p,id:id.slice(7)}));
 const current=people.find(p=>p.id===profile);
 function choose(id){P(id);localStorage.setItem('pick-person',id);K('')}
 async function save(type,id,value){
  const saved=await read('/api/workspace',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({type,id,value})});
  S(s=>({...s,[type+':'+id]:saved}));
 }
 const card=b=>store['card:'+b.key]||(store['owner:'+b.key]?{...initialCard(b),owner:store['owner:'+b.key]}:null);
 const filtered=bids.filter(b=>{
  if(tab==='board')return (card(b)||['review','join'].includes(b.status))&&(!stage||(card(b)?.stage||(b.status==='join'?'참여':'검토'))===stage)&&(!owner||card(b)?.owner===owner);
  if(tab==='org')return !inst||org(b)===inst;
  return !current||match(b,current);
 }).filter(b=>(b.title+' '+org(b)+' '+b.key).toLowerCase().includes(search.toLowerCase())).sort((a,b)=>(current?.digest?Number(Date.now()-Date.parse(b.created_at)<86400000)-Number(Date.now()-Date.parse(a.created_at)<86400000):0)||String(a.close_at||'z').localeCompare(String(b.close_at||'z')));
 const selected=filtered.find(b=>b.key===key)||filtered[0];
 const groups=[...new Set(bids.map(org))].sort();
 function switchTab(t){A(t);K('');Q('');history.replaceState(null,'','/bidpick?view='+t)}
 return <div className="pick"><h1>입찰픽 업무실</h1><div className="picktabs">{Object.entries(tabs).map(([id,label])=><button key={id} className={tab===id?'blue':''} onClick={()=>switchTab(id)}>{label}</button>)}</div>
 {error&&<p role="alert">{error}</p>}
 {tab==='practice'?<Practice/>:tab==='results'?<Results/>:tab==='people'?<Team key={profile} people={people} current={current} save={save} choose={choose}/>:<div className="pickgrid">
 <div><section>
 {tab==='feed'&&<><h2>내 공고 요약</h2><select aria-label="맞춤 조건" value={profile} onChange={e=>choose(e.target.value)}><option value="">공유 공고 전체</option>{people.map(p=><option key={p.id} value={p.id}>{p.name} · {p.role}</option>)}</select>
 <p>최근 하루 {filtered.filter(x=>Date.now()-Date.parse(x.created_at)<86400000).length}건 · 3일 내 마감 {filtered.filter(x=>Date.parse(x.close_at)>Date.now()&&Date.parse(x.close_at)-Date.now()<259200000).length}건</p>
 <a href="/?section=find">나라장터 실시간 검색 · 수집 키워드 설정 →</a></>}
 {tab==='org'&&<select aria-label="기관" value={inst} onChange={e=>I(e.target.value)}><option value="">전체 기관</option>{groups.map(g=><option value={g} key={g}>{g} ({bids.filter(b=>org(b)===g).length})</option>)}</select>}
 {tab==='board'&&<><h2>관심·참여 공고</h2><div className="actions"><select aria-label="단계" value={stage} onChange={e=>H(e.target.value)}><option value="">전체 단계</option>{stages.map(x=><option key={x}>{x}</option>)}</select><select aria-label="담당자별" value={owner} onChange={e=>O(e.target.value)}><option value="">팀 전체</option>{people.map(p=><option key={p.id}>{p.name}</option>)}</select></div></>}
 <input aria-label="공고 검색" placeholder="공고명, 기관, 공고번호" value={search} onChange={e=>Q(e.target.value)}/>
 <button onClick={()=>exportDates(filtered)} disabled={!filtered.some(b=>b.close_at)}>마감 일정 다운로드 · ICS</button>
 <h3>{ready?filtered.length+'건':'조회 중…'}</h3>
 <div className="picklist">{filtered.map(b=><button key={b.key} className={selected?.key===b.key?'chosen':''} onClick={()=>K(b.key)}><small>{card(b)?.stage||org(b)} {card(b)?.owner} · {b.close_at?new Date(b.close_at).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}):'마감 미확인'}</small><br/>{b.title}</button>)}</div>
 </section></div><div>{selected&&<PickCard key={selected.key} bid={selected} stored={card(selected)} save={save} people={people} selectOrg={name=>{I(name);switchTab('org')}}/>}</div></div>}
 </div>
}
function Team({people,current,save,choose}){
 const [message,M]=useState(''),p=current||emptyPerson();
 async function submit(e){
  e.preventDefault();const f=new FormData(e.currentTarget),data={};
  for(const k of ['name','role','kind'])data[k]=f.get(k);
  for(const k of ['include','exclude','orgs'])data[k]=f.get(k).split(',').map(x=>x.trim()).filter(Boolean);
  for(const k of ['min','max'])data[k]=f.get(k)?Number(f.get(k)):null;
  data.digest=!!f.get('digest');
  const id=current?.id||crypto.randomUUID();
  try{await save('person',id,data);choose(id);M('저장 완료')}catch(err){M(err.message)}
 }
 return <div className="pickgrid"><section><h2>공유 팀 명단</h2><p>내부 로그인 사용자 공용입니다. 개인별 필터는 수집된 공고에 적용합니다.</p><button onClick={()=>choose('')}>새 담당자</button>
 {people.map(x=><button key={x.id} onClick={()=>choose(x.id)}>{x.name} · {x.role}</button>)}</section>
 <section><form onSubmit={submit}><h2>담당자별 공고 필터</h2>{Object.entries({name:'이름',role:'역할',include:'포함 단어',exclude:'제외 단어',orgs:'관심 기관',min:'최소 금액 (원)',max:'최대 금액 (원)'}).map(([k,label])=><label key={k}>{label}<input type={['min','max'].includes(k)?'number':'text'} min="0" required={k==='name'} name={k} defaultValue={p[k]??''} placeholder={Array.isArray(p[k])?'쉼표로 구분':''}/></label>)}
 <select name="kind" aria-label="분류" defaultValue={p.kind}><option value="">전체</option><option value="servc">용역</option><option value="thng">물품</option><option value="cnstwk">공사</option><option value="frgcpt">외자</option></select>
 <label><input type="checkbox" name="digest" defaultChecked={p.digest}/> 최근 하루 공고 우선 표시</label><button className="blue">맞춤 조건 저장</button><p role="status">{message}</p></form></section></div>
}
