'use client';
import {useState} from 'react';
export default function Inspect(){
 const [note,N]=useState('');
 async function check(e){
  e.preventDefault();N('검사 중…');
  try{
   const r=await fetch('/api/inspect',{method:'POST',body:new FormData(e.currentTarget)});
   const data=await r.json();
   N(data.error||('총 '+data.pages+'쪽 · '+(data.issues.join(' / ')||'텍스트 검사에서 경고 없음')));
  }catch{N('파일 크기와 연결 상태를 확인해 주세요.')}
 }
 return <section><h2>최종 평가본 PDF 검수</h2><small>4MB 이하 · 표지 포함 실제 쪽 수, 회사명·인명·연락처 및 미작성 필드 검사. 이미지, 로고, 문서 속성은 직접 확인하세요.</small>
 <form onSubmit={check}><input aria-label="평가본 PDF" name="pdf" required type="file" accept=".pdf"/><input aria-label="허용 쪽 수" name="limit" type="number" min="1" max="999" placeholder="허용 쪽 수" required/><button>PDF 검수</button><p role="status">{note}</p></form></section>
}
