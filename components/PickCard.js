'use client';
import {useState} from 'react';
import {initialCard,org,stages} from '@/lib/workspace.mjs';
import Results from './Results';
export default function PickCard({bid:b,stored,people,save,selectOrg}){
 const [card,C]=useState(stored||initialCard(b)),[task,T]=useState(''),[status,S]=useState(''),[result,R]=useState(false);
 const change=(key,value)=>C(c=>({...c,[key]:value}));
 const href='/proposal?key='+encodeURIComponent(b.key);
 async function commit(){
  S('저장 중…');
  try{await save('card',b.key,card);S('저장 완료')}catch(e){S(e.message)}
 }
 return <section><small>{b.key} · {b.close_at?new Date(b.close_at).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'}):'마감 미확인'}</small>
 <h2>{b.title}</h2><button onClick={()=>selectOrg(org(b))}>{org(b)} · 기관 공고</button>
 <p>{b.price?b.price.toLocaleString('ko-KR')+'원':'금액 미확인'} · {b.companyFit?.decision}</p>
 <details><summary>참가자격 및 분석 근거</summary>
 <p>{b.analysis?.summary||'공고 원문 분석 필요'}</p>
 {b.companyFit?.dimensions?.map(x=><p key={x.id}>{x.reason}</p>)}
 {(b.analysis?.review?.checklist||[]).map((x,i)=><p key={i}>{typeof x==='string'?x:x.title}</p>)}
 {b.files?.map((x,i)=><p key={i}><a href={'/api/file?u='+encodeURIComponent(x.url)+'&n='+encodeURIComponent(x.name)}>{x.name}</a></p>)}
 </details>
 <a className="launch" href={"/?key="+encodeURIComponent(b.key)}>진행 현황</a><div className="actions"><a className="launch blue" href={href}>분석 · 제안서</a><button onClick={()=>R(!result)}>개찰 조회</button></div>
 {result&&<Results bid={b}/>}
 <h3>업무 기록</h3>
 <div className="actions"><select aria-label="진행 단계" value={card.stage} onChange={e=>change('stage',e.target.value)}>{stages.map(x=><option key={x}>{x}</option>)}</select>
 <select aria-label="담당자" value={card.owner} onChange={e=>change('owner',e.target.value)}><option value="">담당 미정</option>{[...new Set([...people.map(x=>x.name),card.owner].filter(Boolean))].map(n=><option key={n}>{n}</option>)}</select></div>
 <label>내부 기한<input type="date" value={card.due} onChange={e=>change('due',e.target.value)}/></label>
 {card.tasks.map((x,i)=><label key={i}><input type="checkbox" checked={card.done.includes(i)} onChange={()=>change('done',card.done.includes(i)?card.done.filter(n=>n!==i):[...card.done,i])}/> {x}</label>)}
 <div className="actions"><input aria-label="추가 업무" value={task} maxLength={200} placeholder="업무 추가" onChange={e=>T(e.target.value)}/><button disabled={!task.trim()||card.tasks.length>=40} onClick={()=>{change('tasks',[...card.tasks,task.trim()]);T('')}}>추가</button></div>
 <textarea placeholder="팀 공유 메모" aria-label="팀 공유 메모" value={card.memo} maxLength={2500} onChange={e=>change('memo',e.target.value)}/>
 <button className="blue" onClick={commit}>관심 보드 저장</button><p role="status">{status}</p>
 <button onClick={async()=>{try{await navigator.clipboard.writeText(location.origin+href);S('내부 주소 복사 완료')}catch{S(location.origin+href)}}}>공고 주소 복사</button>
 </section>
}
