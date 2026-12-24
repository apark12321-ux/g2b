'use client';
import {useState} from 'react';
const won=x=>x==null?'미공개':x.toLocaleString('ko-KR')+'원';
export default function Results({bid,onResult}){
 const [back,history]=useState([]);
 const [term,T]=useState(bid?.key||''),[kind,K]=useState(bid?.matched_rules?.find(k=>k.startsWith('kind:'))?.slice(5)||'servc'),[days,D]=useState(1),[result,R]=useState(),[busy,B]=useState(false),[msg,M]=useState(''),[winner,W]=useState('');
 async function lookup(s=term,page=1,trail=[]){
  history(trail);
  B(true);M('');R(null);T(s);W('');
  const m=s.trim().toUpperCase().match(/^([A-Z0-9]{8,20})-(\d{3})$/);
  const query=m?{no:m[1],ord:m[2]}:{term:s.trim(),days};
  try{
   const r=await fetch('/api/results',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...query,kind,page})});
   const data=await r.json();if(!r.ok)throw Error(data.error);R(data);onResult?.(data);
  }catch(e){M(e.message)}finally{B(false)}
 }
 return <section><h2>개찰·낙찰 조회</h2>
 <form onSubmit={e=>{e.preventDefault();lookup()}}>
 <input aria-label="결과 검색어" value={term} onChange={e=>{T(e.target.value);R(null)}} placeholder="공고번호-차수, 공고명 또는 사업자번호"/>
 <div className="actions"><select aria-label="업무 분류" value={kind} onChange={e=>{K(e.target.value);R(null)}}>{Object.entries({servc:'용역',thng:'물품',cnstwk:'공사',frgcpt:'외자'}).map(([v,n])=><option value={v} key={v}>{n}</option>)}</select>
 <select aria-label="기간" value={days} onChange={e=>{D(Number(e.target.value));R(null)}}>{[1,7,15,30].map(n=><option value={n} key={n}>{n}일</option>)}</select>
 <button className="blue" disabled={busy}>조회</button></div></form>
 <small>번호 예시 R26BK01785001-000 · 빈 검색어는 최근 낙찰 목록입니다.</small>
 <p role="status">{busy?'조달청 조회 중…':msg}</p>
 {result&&<>
 {result.limited&&<p>현재 조회한 페이지 안에서 검색한 결과입니다.</p>}
 {result.no&&<><h3>{result.no}-{result.ord}</h3>{result.warnings.map(s=><p key={s}>{s}</p>)}
 {result.openings.map((x,i)=><p key={i}>{x.title} · {x.status||'상태 미공개'} · {x.count??'미확인'}개사</p>)}
 {result.reasons.map((x,i)=><p key={i}>{x}</p>)}
 <h3>개찰 순위 · {result.total}건</h3>
 <p>{!result.registered?'회사 사업자번호 미등록':result.ranks.some(x=>x.own)?'자사 조회됨':'현재 페이지에서 자사 미확인'}</p>
 {result.ranks.map((x,i)=><div className="pickrow" key={i}><strong>{x.rank??'–'}위</strong><div>{x.own?'[자사] ':''}{x.company||'미공개'}<br/>{won(x.amount)} · {x.rate??'–'}% · 재입찰 {x.round} {x.note}</div></div>)}
 <small>개찰 순위와 최종 낙찰은 구분됩니다.</small></>}
 {result.market?.length>0&&<details><summary>업체별 낙찰 집계 · 이 페이지 기준</summary><button onClick={()=>W('')}>전체 업체</button>{result.market.map(x=><button key={x.name} onClick={()=>W(x.name)}>{x.name} · {x.wins}건 · {x.known?won(x.sum):'금액 미공개'}</button>)}</details>}
 <h3>낙찰 내역 {winner}</h3>
 {result.awards.length===0&&<p>조회된 낙찰 내역 없음</p>}
 {result.awards.filter(x=>!winner||winner===x.winner).map((x,i)=><div key={i}><b>{x.title}</b><p>{x.org} · {x.date}<br/>{x.winner||'미공개'} · {won(x.amount)} · {x.rate??'–'}%</p>{!result.no&&<button onClick={()=>lookup(x.key)}>{x.key} 개찰 상세</button>}</div>)}
 {result.window&&<p>최근 {result.window.days}일 중 {result.window.day}번째 24시간 · {result.window.part}페이지 · 해당 구간 전체 {result.total}건</p>}
 <div className="actions">{back.length>0&&<button onClick={()=>lookup(term,back.at(-1),back.slice(0,-1))}>이전</button>}{(result.window?result.window.next:result.page*100<result.total&&result.page<100)?<button onClick={()=>lookup(term,result.window?.next||result.page+1,[...back,result.page])}>다음</button>:null}
 {result.window&&result.window.day<result.window.days&&<button onClick={()=>lookup(term,result.window.day*100+1,[...back,result.page])}>이전 날짜</button>}</div>
 </>}
 </section>
}
