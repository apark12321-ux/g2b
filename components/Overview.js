'use client';
import {useEffect,useState} from 'react';
import {checks,names,steps,status} from '@/lib/progress.mjs';
import Results from './Results';
const paths=['M4 15v5h16v-5M12 3v12m-5-5 5 5 5-5','M11 3a8 8 0 1 0 0 16 8 8 0 1 0 0-16M17 17l5 5M8 13v-2m4 2V7','M14 4H4v16h16V10M9 15l1-4L19 2l3 3-9 9z','M20 9a8 8 0 1 0 0 7M20 3v6h-6M9 12l2 2 5-5','M4 5h16v16H4zM9 3h6v4H9zM8 13l3 3 5-5','M3 3v18h19M7 17v-6m5 6V5m5 12V9'];
const time=x=>x?new Date(x).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}):'미정';
export default function Overview({data:{bids,lastRun},collect,collecting,analyze,working,failed}){
 const [key,K]=useState(''),[step,S]=useState(-1),[record,P]=useState(null),[error,E]=useState(''),[saving,B]=useState(false),[version,V]=useState(0),[term,T]=useState('');
 const active=bids.filter(b=>b.status!=='pass'&&(!b.close_at||Date.parse(b.close_at)>Date.now()));
 useEffect(()=>{
  const q=new URLSearchParams(location.search);
  K(q.get('key')||active.find(b=>b.status==='join')?.key||active.find(b=>b.status==='review')?.key||active[0]?.key||bids[0]?.key||'');
  S(steps.indexOf(q.get('step')));
 },[!bids.length]);
 useEffect(()=>{
  if(!key)return;
  let alive=true;
  const refresh=()=>fetch('/api/progress?key='+encodeURIComponent(key),{cache:'no-store'}).then(r=>r.json()).then(x=>{
   if(alive){P(x.error?null:x);E(x.error||'')}
  }).catch(()=>{if(alive)E('진행 기록 조회 실패')});
  refresh();window.addEventListener('focus',refresh);
  return ()=>{alive=false;window.removeEventListener('focus',refresh)};
 },[key,version]);
 function choose(k,i){
  if(key!==k){P(null);E('');T('')}
  K(k);S(i);history.replaceState(history.state,'','/?key='+encodeURIComponent(k)+(i>=0?'&step='+steps[i]:''));
 }
 const local=bids.find(x=>x.key===key);
 const b=local||record?.bid;
 const {run,result}=record||{};
 const {labels,done,ok,next}=status(b||{},record||{},working===key);
 const current=step<0?next:step;
 const link='/proposal?key='+encodeURIComponent(key);
 const filtered=bids.filter(x=>[x.title,x.key,x.org,x.demand_org].join(' ').toLowerCase().includes(term.trim().toLowerCase()));
 async function toggle(i){
  B(true);E('');
  try{
   const r=await fetch('/api/progress',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({key,id:run.id,done:done.includes(i)?done.filter(n=>n!==i):[...done,i]})});
   const x=await r.json();if(!r.ok)throw Error(x.error);
   P({...record,check:x.check});
  }catch(e){E(e.message)}finally{B(false)}
 }
 return <section className="overview" aria-label="입찰 진행 현황">
  <div className="ovtitle"><h1>입찰 진행 현황</h1><span>{lastRun?.error?'수집 오류':'최근 수집'} · {time(lastRun?.ran_at)}</span><button onClick={collect} disabled={collecting}>{collecting?'수집 중':'↻ 지금 수집'}</button></div>
  <div className="metrics">{[['진행 공고',active.length,'bids'],['검토 중',active.filter(x=>x.status==='review').length,'review'],['참여 예정',active.filter(x=>x.status==='join').length,'join'],['72시간 내 마감',active.filter(x=>Date.parse(x.close_at)<=Date.now()+259200000).length,'schedule']].map(([name,count,id])=><a key={id} href={'/?section='+id+'#notice-tabs'}>{name} <strong>{count}</strong></a>)}</div>
  <div className="journey">
   <div className="selector"><input type="search" placeholder="공고명·기관·번호 검색" aria-label="진행 공고 검색" value={term} onChange={e=>T(e.target.value)}/>
   <select aria-label="진행 공고 선택" disabled={saving} value={term?'':key} onChange={e=>choose(e.target.value,-1)}>
    {term?<option value="" disabled>{filtered.length}건 · 공고 선택</option>:!local&&<option value={key}>{b?.title||key||'공고 선택'}</option>}
    {filtered.map(x=><option key={x.key} value={x.key}>{x.title} · {x.key}</option>)}</select></div>
   {error&&<p role="alert">{error} <button onClick={()=>V(v=>v+1)}>다시 조회</button></p>}
   {!b?!error&&<p>{key?'공고 조회 중':'수집된 공고가 없습니다.'}</p>:<>
    <h2>{b.title}</h2><div className="ovmeta">{b.demand_org||b.org}　·　{key}　·　마감 {time(b.close_at)}</div>
    {!record&&!error?<p>진행 기록 조회 중</p>:record&&<>
    <div className="rail">{names.map((name,i)=><button key={name} aria-pressed={current===i} className={ok[i]?'complete':i===next?'upnext':''} onClick={()=>choose(key,i)}>
     <svg viewBox="0 0 24 24" aria-hidden="true"><path d={paths[i]}/></svg><b>{name}</b><span>{ok[i]?'✓ ':''}{labels[i]}</span>
    </button>)}</div>
    <div className="stage">
     <div className="stitle"><strong>0{current+1}　{names[current]}</strong>{current!==next&&<button onClick={()=>choose(key,next)}>다음 작업 · {names[next]} →</button>}</div>
     {current===0&&<><p>첨부 파일 {b.files?.length??'정보 확인 필요'}{b.files?'개':''} · 최근 수집 {time(lastRun?.ran_at)}</p><a href="/?section=find">수집 조건 및 공고 검색 →</a></>}
     {current===1&&<><p>{failed[key]||local?.analysis?.summary|| (ok[1]?'분석 기록이 있습니다.':'공고문과 첨부 자료에서 과업과 참가 조건을 확인합니다.')}</p>
      {local&&<button disabled={!!working} onClick={()=>analyze(key,ok[1])}>{working===key?'분석 중':ok[1]?'재분석':'분석 실행'}</button>} {local&&<a href={'/?bid='+encodeURIComponent(key)}>공고 상세 →</a>} <a href={link}>배점 분석 · 제안서 작성 →</a></>}
     {(current===2||current===3)&&<>{run?<><p>{time(run.at)} · {run.mode} · {run.zip?'ZIP 생성':'미리보기'} · AI 검수 {run.ai} · 재검수 {run.second}</p>
      <p>기반영 {run.covered}건　자동 보완 {run.fixed}건　미흡 {run.open}건　별도 확인 {run.problems}건</p></>:<p>제안서 작업실에서 작성 및 검수를 실행하면 대조 결과와 보완 내역이 집계됩니다.</p>}
      <a href={link}>제안서 작업실 →</a> <button onClick={()=>choose(key,4)}>제출 준비</button></>}
     {current===4&&<><p>{run?.zip?'최근 생성 파일 기준 · '+time(run.at)+' · 팀 공용 점검표':'제출 파일 생성 후 점검표를 저장할 수 있습니다.'} 새 작성·검수 실행 시 점검이 초기화됩니다.</p>
      {run&&(!ok[3]||!!run.problems)&&<p role="alert">검수 이력과 별도 확인 사항 {run.problems}건을 검토해 주세요.</p>}
      {checks.map((x,i)=><label key={x}><input type="checkbox" disabled={!run?.zip||saving} checked={done.includes(i)} onChange={()=>toggle(i)}/>{x}</label>)}
      <p>실제 입찰 제출은 발주 기관의 지정 시스템에서 진행합니다.</p><a href={link}>제출 파일 작성 및 검수 →</a></>}
     {current===5&&<><p>{result?'최근 조회 '+time(result.at)+' · '+labels[5]+' · 개찰 '+result.openings+'건 · 낙찰 '+result.awards+'건':'공고번호와 차수 기준으로 개찰 결과를 조회합니다.'}</p><div className="pick"><Results key={key} bid={b} onResult={x=>{if(x.no+'-'+x.ord===key)V(v=>v+1)}}/></div></>}
    </div></>}
   </>}
  </div>
 </section>
}