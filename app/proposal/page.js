'use client';
import Flow,{readFlow} from './Flow';
import Inspect from '@/components/Inspect';
import {useEffect,useState} from 'react';
export default function Proposal(){
 const [events,setEvents]=useState([]),[runId,setRunId]=useState(0);
 const [list,L]=useState([]),[key,K]=useState(''),[result,R]=useState(null),[error,E]=useState(''),[busy,B]=useState(false);
 useEffect(()=>{K(new URLSearchParams(location.search).get('key')||'');fetch('/api/proposal').then(r=>r.json()).then(d=>Array.isArray(d)?L(d):E(d.error)).catch(()=>E('공고 조회 실패'));},[]);
 async function run(e){
  e.preventDefault();E('');B(true);R(null);setEvents([]);setRunId(x=>x+1);
  const download=e.nativeEvent.submitter.value==='zip',f=new FormData(e.currentTarget),body=new FormData();
  const v=k=>f.get(k),amount=k=>v(k)?Number(v(k).replaceAll(',','')):null;
  const input={key,title:v('title')||'',text:v('text'),price:amount('price'),electronic:amount('electronic'),download};
  input.studio={format:v('format'),hours:amount('hours')||undefined,discount:amount('discount')||0,tax:v('tax')};
  for(const k of ['approved','confirmed','ai','refresh'])input[k]=!!v(k);
  body.set('input',JSON.stringify(input));
  let bytes=new Blob([input.text]).size;
  for(const field of ['source','template'])for(const file of f.getAll(field))if(file.size){bytes+=file.size;body.append(field,file);}
  try{
   if(bytes>4100000)throw Error('직접 업로드 합계 4MB 초과 · 원문 텍스트를 붙여 넣어 주세요.');
   const res=await fetch('/api/proposal',{method:'POST',headers:{Accept:'application/x-proposal-stream'},body});
   if(!res.ok)throw Error((await res.json()).error);
   const data=await readFlow(res,event=>setEvents(prev=>[...prev,{...event,time:new Date().toLocaleTimeString('ko-KR',{hour12:false})}]));
   if(download){
    const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=(key||'직접입력')+'_제안서_검토용.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
   }else R(data);
  }catch(err){E(err.message||'작성 실패');}finally{B(false);}
 }
 return <div className="pick">
  <h1>제안서 작업실</h1>
  {key&&<nav className="bidtrail">{[['analysis','공고 분석'],['review','검수 현황'],['submit','제출 준비'],['results','개찰 조회']].map(([s,n])=><a key={s} href={'/?key='+encodeURIComponent(key)+'&step='+s}>{n}</a>)}</nav>}<p>공고·제안요청서 분석, 제출 문서 작성 및 검수</p>
  <Flow key={runId} busy={busy} error={error} events={events}/>
  <div className="pickgrid"><form onSubmit={run} onChange={()=>{R(null);setEvents([]);E('');}}><fieldset disabled={busy}>
   <section><h2>공고 및 원문</h2>
   <select aria-label="공고" value={key} onChange={e=>K(e.target.value)}><option value="">직접 입력</option>{key&&!list.some(x=>x.key===key)&&<option value={key}>{key}</option>}{list.map(b=><option value={b.key} key={b.key}>{b.title} · {b.key}</option>)}</select>
   {!key&&<input name="title" aria-label="사업명" required placeholder="사업명"/>}
   <label>추가 원문 · PDF, HWP, HWPX, DOCX, TXT, XLSX<input name="source" type="file" multiple accept=".pdf,.hwp,.hwpx,.docx,.txt,.xlsx"/></label>
   <textarea name="text" rows="6" aria-label="원문 보완" placeholder="공고문, 배점표, 제출 서식 등 원문 보완"/>
   {key&&<label><input type="checkbox" name="refresh"/> 저장된 첨부파일 다시 읽기</label>}
   <label><input type="checkbox" name="ai" key={key} defaultChecked={!!key}/> AI 작성 · 자동 보완 · 재검수</label><small>공고명, 과업·배점 발췌문 및 생성한 문안을 Gemini 또는 Claude에 전송합니다. 민감 자료는 해제 후 사용하세요.</small>
   </section><section key={key}><h2>참여 및 가격</h2>
   <label><input name="approved" type="checkbox" defaultChecked={list.find(x=>x.key===key)?.status==='join'}/> 이번 문서 참여 승인</label>
   <label>가격제안서 금액 (원)<input name="price" inputMode="numeric" pattern="[0-9,]+" placeholder="미확정"/></label>
   <label>전자투찰 예정액 (원)<input name="electronic" inputMode="numeric" pattern="[0-9,]+" placeholder="대조용"/></label>
   <label><input type="checkbox" name="confirmed"/> 가격 확정</label>
   <h2>기술제안서 및 견적서</h2>
   <label>제안서 디자인<select name="format"><option value="portrait">세로형 · 후미디어 기술제안서</option><option value="landscape">가로형 · 후미디어 발표 제안서</option></select></label>
   <label>영상 총시간 (시간)<input type="number" step="any" min="0.01" name="hours" placeholder="요청서 분량 자동 적용"/></label>
   <label>부가세<select name="tax"><option value="10">10%</option><option value="0">0%</option></select></label>
   <label>총액 할인 (원)<input name="discount" type="number" min="0" defaultValue="0"/></label>
   <small>영상 분량에 비례해 산정하며 월 단위 투입량은 기준의 50% 이상을 적용합니다. 엑셀에서 인원·투입량·단가를 수정할 수 있습니다. 투찰 금액은 별도로 확정하세요.</small>
   <details><summary>기관 지정 DOCX 서식</summary><p>한 덩어리로 입력한 치환 필드를 지원합니다.</p><small>{'{{사업명}} {{공고번호}} {{수요기관}} {{회사명}} {{사업자등록번호}} {{제안금액}}'}</small><input type="file" name="template" multiple accept=".docx"/></details>
   </section>
   <div className="actions"><button value="review">분석 · 검수</button><button className="blue" value="zip">제안서 ZIP 작성</button></div>
   <p role="status">{busy?'원문 분석 및 문서 작성 중…':error}</p></fieldset></form>
   <div>{!result?<section><h2>제출 문서 구성</h2>{['공고 분석서 · 배점표','참가 등록 및 서식','정량제안서 · 증빙 목록','정성제안서 · 평가 항목별 수행 계획','가격제안서','익명 평가본','발표자료 PPTX','검수표 · 미비 사항','기술제안서 PPTX','견적서 XLSX','사업별 교안 시안 PPTX','공고별 실적 및 증빙 대조'].map((s,i)=><p className="pickrow" key={s}><strong>{String(i+1).padStart(2,'0')}</strong>{s}</p>)}<small>모든 파일은 검토용입니다. 실제 투찰·날인·제출은 진행하지 않습니다. ZIP 작성 시 최신 자료로 다시 생성하며 최종 검수 결과는 ZIP에 포함됩니다.</small></section>:<Review d={result}/>}<Inspect/></div>
  </div></div>;
}
function Review({d}){
 const q=d.studio.quote,won=x=>x==null?'미산정':x.toLocaleString('ko-KR')+'원';
 const sel=d.selection;
 return <>{sel&&<section><h2>수행실적 및 증빙 대조</h2><p>공고일 {sel.day||'확인 필요'} · 참가 후보 {sel.rule.required&&sel.day?sel.entry+'건 / 최소 '+sel.rule.required+'건':'미판정'} · 평가 후보 {sel.rule.review&&sel.day?sel.review+'건':'미판정'}</p>
 <details><summary>관련 실적 {sel.items.length}건</summary>{sel.items.map(x=><p key={x.id}><strong>{x.entry?'참가 · ':''}{x.review?'평가 · ':''}{x.client}</strong> {x.title}<br/><small>{x.completedAt} · {won(x.amount)} · {x.proof.source}</small></p>)}</details>
 <p>제출 전 증명서 발급일과 인정 범위를 확인하세요. ZIP의 내부 대조용 자료는 외부 제출에서 제외하세요.</p></section>}<section><h2>예상 견적 · {won(q.final)}</h2><small>{q.source} · {q.hours?.toFixed(2)??'미확인'}시간</small>
 {q.rows.map(x=><p key={x.label}>{x.label} · {x.people}명 × {x.units}{x.hourly?'시간':' M/M'} × {won(x.unitPrice)} = {won(x.amount)}</p>)}
 <strong>공급가 {won(q.supply)} · 세액 {won(q.vat)} · 할인 {won(q.discount)}</strong></section><section><small>{d.mode} · 회사 자료 v{d.revision}</small><h2>{d.decision} · {d.fit.budget.label}</h2><p>{d.title}</p>
 <h3>자동 검수 · {d.problems.length}건</h3>{d.problems.map(x=><p key={x} className="warnpick">{x}</p>)}<small>본문 예상 {d.estimate}쪽 · 출력 후 실측 필요</small></section>
 <section><h2>배점 후보 · {d.total}점</h2>{d.r.scores.map((x,i)=><p key={i}><strong>{x.points}점</strong> {x.label}<br/><small>{x.file} · 추출 {x.line}행</small></p>)}
 {Object.entries({eligibility:'참가자격',tasks:'과업',submission:'제출 조건',forms:'서식'}).map(([k,v])=><details key={k}><summary>{v} · {d.refs[k].length}</summary>{d.refs[k].map((s,i)=><p key={i}>{s}</p>)}</details>)}</section>
 <section><h2>정성제안서 초안</h2>{d.qualitative.map(([title,...a],i)=><details key={i}><summary>{title}</summary>{a.map((s,j)=><p key={j}>{s}</p>)}</details>)}</section></>;
}
