'use client';
import {useState} from 'react';
const answers=[
 ['참가자격 · 업종','정정 차수와 참가자격 기준일을 확인합니다. 회사 자료에서 업종 코드, 직접생산, 지역 및 유효기한을 확인하고 공동수급 허용 여부를 대조합니다.'],
 ['제출 서류 · 증빙','공고서의 별지와 제안요청서 서식을 함께 대조합니다. 발급 원본, 날인, 익명 평가본, 가격 파일을 구분합니다.'],
 ['기한 · 마감','공동수급 협정, 참가 등록, 가격 입력, 제안서 제출, 발표는 서로 다른 일정일 수 있습니다. 마감 일정 파일은 공고 마감만 포함합니다.'],
 ['보증 · 계약','보증 금액, 면제 조건 및 지급각서 대체 허용 여부는 해당 공고와 계약 조건을 확인합니다.'],
 ['개찰 · 낙찰','개찰 순위와 최종 낙찰은 다를 수 있습니다. 개찰·낙찰 탭에서 공고번호와 차수를 지정하고 두 결과를 각각 대조합니다.'],
 ['선금 · 잔금 · 대금','계약금액과 지급 비율, 중도금, 검사 완료 및 청구 요건을 확인합니다. 실제 지급은 계약 조건에 따릅니다.']
];
export default function Guide(){
 const [q,Q]=useState(''),[amount,A]=useState(''),[pct,P]=useState(''),[paid,D]=useState('');
 const rows=answers.filter(a=>q.trim().split(/\s+/).some(x=>a.join(' ').includes(x)));
 const advance=Math.round(Number(amount)*Number(pct)/100);
 return <section><h2>입찰 실무 질문</h2><input aria-label="질문 검색" placeholder="서류, 기한, 보증, 대금" value={q} onChange={e=>Q(e.target.value)}/>
 {rows.map(([s,t])=><details key={s}><summary>{s}</summary><p>{t}</p></details>)}{!rows.length&&<small>관련 공고 원문을 확인하세요.</small>}
 <details><summary>선금·잔금 계산</summary>
 {[[amount,A,'계약금액 (원)'],[pct,P,'선금 비율 (%)'],[paid,D,'중도 지급액 (원)']].map(([v,set,label])=><label key={label}>{label}<input type="number" min="0" value={v} onChange={e=>set(e.target.value)}/></label>)}
 {amount&&pct&&(+amount>0&&+pct>=0&&+pct<=100&&+paid>=0&&advance+Number(paid)<=+amount?<p>선금 {advance.toLocaleString()}원 · 잔금 {(amount-advance-paid).toLocaleString()}원</p>:<p>금액 및 비율 확인 필요</p>)}</details></section>
}