'use client';
import {useState,useEffect} from 'react';
const steps=[
 ['업체 등록','가상 회사의 자격증명과 입찰대리인 등록을 점검합니다.',['인증 수단 점검','사업자 기본 정보 등록','소속 승인','업종 등록 확인','입찰대리인 권한 확인'],'참가 업종 증빙이 만료된 경우',['유효한 증빙 재확인','기존 증명서 제출'],0],
 ['공고 찾기·검토','실습 사업은 온라인 교육 영상 제작 용역입니다. 정정 공고가 게시됐습니다.',['용역 분류 검색','정정 차수 대조','참가 조건 확인','요청서 내려받기','예산과 마감 확인'],'우선 검토할 문서',['최초 공고','최신 정정 공고와 첨부'],1],
 ['투찰','가상 가격제안서의 확정 금액은 88,000,000원입니다.',['제안서 검수','인증 상태 확인','유의사항 대조','가격제안서 대조'],'연습 금액 입력 (원)',[],88000000],
 ['개찰·낙찰','시뮬레이션 결과는 개찰 1순위이며 적격 심사가 남았습니다.',['개찰 순위 조회','심사 서류 목록 확인','보완 기한 기록'],'현재 상태',['계약 완료','심사 대기'],1],
 ['계약','가상 낙찰 통보를 받은 이후의 업무입니다.',['계약금액 대조','보증 요건 확인','납품 기한 기록'],'계약서 초안의 과업이 변경된 경우',['변경 내용과 비용 재검토','검토 생략'],0],
 ['착수·선금','가상 계약금액의 30%를 선금으로 정했습니다.',['착수계 준비','투입 인력 확인','보증서 확인','선금 신청 연습'],'선금 계산 (원)',[],26400000],
 ['완료·대금 수령','선금 외 중도 지급은 없습니다.',['납품 목록 확인','검사 결과 및 보완 조치 기록','청구서 대조','입금 확인'],'잔금 계산 (원)',[],61600000]
];
export default function Practice(){
 const [level,L]=useState(0),[checks,C]=useState([]),[value,V]=useState(''),[message,M]=useState('');
 useEffect(()=>{const saved=Number(localStorage.getItem('pick-practice'));if(Number.isInteger(saved)&&saved>0&&saved<=7)L(saved)},[]);
 function move(n){L(n);C([]);M('');V('');localStorage.setItem('pick-practice',String(n))}
 const [name,scenario,items,question,choices,answer]=steps[level]||[];
 function judge(n){if(n===answer)move(level+1);else M('조건과 금액을 다시 확인하세요.')}
 return <section><h2>입찰 실전 연습</h2><p>가상 사업 · 외부 전송 및 실제 계약 없음</p>
 <progress style={{width:'100%'}} max="7" value={level}/><small>{level} / 7단계 완료 · 이 기기 저장</small>
 {level===7?<h3>실전 연습 완료</h3>:<><h3>{level+1}. {name}</h3><p>{scenario}</p>
 {items.map((x,i)=><label key={x}><input type="checkbox" checked={checks.includes(i)} onChange={()=>C(checks.includes(i)?checks.filter(n=>n!==i):checks.concat(i))}/> {x}</label>)}
 {checks.length===items.length&&<><h3>{question}</h3>{choices.length?choices.map((x,i)=><button key={x} onClick={()=>judge(i)}>{x}</button>):<><input inputMode="numeric" placeholder="금액" value={value} onChange={e=>V(e.target.value)}/><button onClick={()=>judge(Number(value.replaceAll(',','')))}>계산 확인</button></>}<p role="status">{message}</p></>}</>}
 <details><summary>단계별 복습</summary>{steps.map(([s],i)=><button key={s} disabled={i>level} onClick={()=>move(i)}>{i+1}. {s}</button>)}</details></section>
}
