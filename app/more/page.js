'use client';
import {useState,useEffect} from 'react';
import InternalLinks from '@/components/InternalLinks';
const portals=[['나라장터','www.g2b.go.kr'],['국방전자조달','www.d2b.go.kr'],['학교장터','www.s2b.kr'],['한국전력','srm.kepco.net'],['한국도로공사','ebid.ex.co.kr'],['수자원공사','ebid.kwater.or.kr'],['인천공항공사','ebid.airport.kr'],['한국철도공사','ebid.korail.com'],['국가철도공단','ebid.kr.or.kr'],['한국마사회','ebid.kra.co.kr'],['공동주택','www.k-apt.go.kr']];
const checks=['사업자등록 정보 확인','나라장터 이용자 등록','인증 수단 확인','입찰 참가 업종 등록','직접생산 증명 확인','지역 및 공동수급 조건','실적 증빙 준비','신용등급 유효기간','투입 인력 증빙','마감 일정 및 제출 권한'];
const guide=[['공고 검토 · 투찰','정정 공고와 첨부파일을 대조하고 제출처별 마감, 자격, 보증 및 가격 조건을 확인합니다.'],['개찰 · 심사','개찰 순위와 심사 요청을 확인하고 추가 증빙 기한을 기록합니다.'],['계약 체결','최종 과업, 계약금액, 보증 조건과 납품 일정을 대조합니다.'],['착수 · 수행','착수계와 인력 배치표를 정리하고 변경 승인 및 검수 기록을 보관합니다.'],['완료 · 대금 수령','검사 결과와 보완 내역을 대조하고 청구 서류 및 실제 입금일을 기록합니다.']];
export default function More(){
 const [bids,L]=useState([]),[key,K]=useState(''),[owner,O]=useState(''),[msg,M]=useState(''),[done,D]=useState([]),[scores,S]=useState([]),[busy,B]=useState(false);
 function refresh(){fetch('/api/team').then(r=>r.json()).then(x=>Array.isArray(x)&&S(x)).catch(()=>M('성적표 조회 실패'))}
 useEffect(()=>{refresh();fetch('/api/proposal').then(r=>r.json()).then(x=>Array.isArray(x)&&L(x)).catch(()=>M('조회 실패'));try{D(JSON.parse(localStorage.getItem('prep')||'[]'))}catch{}},[]);
 async function request(action,k=key){
  B(true);M('');
  try{
   const res=await fetch('/api/team',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,key:k,owner})});
   const x=await res.json();if(x.error)throw Error(x.error);
   if(action==='rank'){M(x.rank?'개찰 '+x.rank+'순위 · '+(x.amount??'금액 미확인'):x.message);refresh();}
   else {O(x.owner);M(action==='assign'?'담당자 저장 완료':'');}
  }catch(e){M(e.message)}finally{B(false)}
 }
 return <div className="pick"><h1>더보기</h1><div className="pickgrid"><div>
 <section><h2>입찰 실무 안내</h2><a className="launch blue" href="https://bidpick.vercel.app/practice" target="_blank" rel="noreferrer">입찰 실전 연습 ↗</a>
 <details><summary>입찰 준비 점검 · {done.length}/10</summary><small>이 브라우저에 저장</small>{checks.map((s,i)=><label key={s}><input type="checkbox" checked={done.includes(i)} onChange={()=>{const a=done.includes(i)?done.filter(j=>i!==j):done.concat(i);D(a);localStorage.setItem('prep',JSON.stringify(a));}}/> {s}</label>)}</details>
 {guide.map(([s,t])=><details key={s}><summary>{s}</summary><p>{t}</p></details>)}</section>
 <section><h2>전자입찰 바로가기</h2><div className="quick">{portals.map(([n,url])=><a key={n} href={'https://'+url} target="_blank" rel="noreferrer">{n}</a>)}</div></section></div>
 <div><section><h2>공고 담당자 · 개찰 성적표</h2>
 <select aria-label="공고 선택" value={key} disabled={busy} onChange={e=>{K(e.target.value);O('');if(e.target.value)request('view',e.target.value)}}><option value="">공고 선택</option>{bids.map(b=><option key={b.key} value={b.key}>{b.title}</option>)}</select>
 {key&&<><input aria-label="담당자" placeholder="담당자 이름" value={owner} maxLength={50} disabled={busy} onChange={e=>O(e.target.value)}/><div className="actions"><button disabled={busy} onClick={()=>request('assign')}>담당자 저장</button><button disabled={busy} onClick={()=>request('rank')}>개찰 조회</button></div><a href={'/proposal?key='+encodeURIComponent(key)}>제안서 작성 →</a></>}
 <p role="status">{busy?'조회 중…':msg}</p><small>등록 사업자번호 기준 · 개찰 1순위는 낙찰 확정과 다릅니다.</small>
 <h3>조회 기록 {scores.length}건 · 1순위 {scores.filter(x=>Number(x.rank)===1).length}건</h3>{scores.map(x=><p key={x.key}>{bids.find(b=>b.key===x.key)?.title||x.key} · {x.rank}순위 · {x.amount||'금액 미확인'}</p>)}</section>
 <section><h2>업무 설정</h2><div className="quick"><InternalLinks/><a href="/?section=find">키워드 · 알림</a><a href="/?section=join">참여 공고</a></div>
 <button onClick={async()=>{try{await navigator.clipboard.writeText(location.origin);M('주소 복사 완료')}catch{M(location.origin)}}}>내부 주소 복사</button>
 <h3>입찰픽 상용 서비스</h3><p>계정·요금제·팀·이용권은 별도 서비스에서 관리합니다. 내부 로그인 정보는 전달하지 않습니다.</p><a href="https://bidpick.vercel.app/app" target="_blank" rel="noreferrer">입찰픽 서비스 열기 ↗</a></section></div></div></div>
}
