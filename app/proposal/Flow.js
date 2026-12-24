'use client';
import {useState} from 'react';
import styles from './flow.module.css';
const stages=[
 ['read','원문 분석','공고와 첨부파일에서 과업과 평가 기준을 추출합니다.',18,105,'M5 3h10l4 4v14H5z M9 11h6M9 15h6'],
 ['write','제안서 작성','사업 정보와 회사 자료를 대조하고 문안을 작성합니다.',193,105,'M4 20l5-1L21 7l-4-4L5 15z M14 6l4 4'],
 ['render','파일 생성','기술제안서 PPTX와 정성제안서 DOCX를 생성합니다.',368,105,'M3 4h18v13H3z M12 17v4M8 21h8M7 9h10M7 13h6'],
 ['audit','초기 검수','파일에서 본문을 읽고 원문에 따른 검수 후보를 찾습니다.',543,105,'M18 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6'],
 ['match','근거 대조','두 문서에서 근거 위치를 확인해 기반영과 보완 대상을 구분합니다.',718,105,'M3 12h6q4 0 4-5h8m-4-4 4 4-4 4M9 12q4 0 4 6h8m-4-4 4 4-4 4'],
 ['fix','자동 보완','부족한 문서에만 원문 기반 보완 문장을 추가합니다.',895,195,'M3 12l4 4L18 5M13 17h9M18 12v10'],
 ['verify','재검수','최종 파일을 다시 읽어 누락과 보완 결과를 확인합니다.',1070,105,'M5 6a9 9 0 1 1-1 10M5 2v5h5M8 12l3 3 5-6'],
 ['result','결과 정리','제출 전 확인 사항과 항목별 대조 이력을 정리합니다.',1245,105,'M5 3h14v18H5zM8 12l3 3 5-6']
];
export async function readFlow(res,onEvent){
 if(!res.headers.get('content-type')?.includes('application/x-proposal-stream'))throw Error('진행 정보를 받지 못했습니다. 새로고침 후 다시 시도하세요.');
 const reader=res.body.getReader(),decoder=new TextDecoder();
 let line='',end,parts=[];
 for(;;){
  const {value,done}=await reader.read();
  if(done)break;
  if(end){parts.push(value);continue;}
  let start=0;
  for(let i=0;i<value.length;i++){
   if(value[i]!==10)continue;
   line+=decoder.decode(value.subarray(start,i));
   const event=JSON.parse(line);line='';start=i+1;
   if(event.step==='error')throw Error(event.message);
   if(event.step==='done'){end=event;break;}
   onEvent(event);
  }
  if(end)parts.push(value.subarray(start));
  else line+=decoder.decode(value.subarray(start),{stream:true});
 }
 if(!end)throw Error('연결이 종료되었습니다. 검수 결과를 다시 요청하세요.');
 if(end.data)return end.data;
 const file=new Blob(parts,{type:'application/zip'});
 if(!end.size||file.size!==end.size)throw Error('파일 전송이 완료되지 않았습니다.');
 return file;
}
function Evidence({check}){
 return <div className={styles.evidence}>{['ppt','doc'].map(k=><div key={k}><strong>{k==='ppt'?'기술제안서':'정성제안서'}</strong>
 {check[k].missing.length>0&&<p>대조 필요 · {check[k].missing.join(', ')}</p>}
 {check[k].matches.map(m=><p key={m.page}><b>{m.page}{k==='ppt'?'쪽':'문단'}</b> {m.snippet}</p>)}</div>)}</div>;
}
export default function Flow({events,busy,error}){
 const [selected,S]=useState(''),[zoom,Z]=useState(1),[filter,F]=useState('');
 const last=events.at(-1),q=last?.quality,active=busy||error?last?.step:null;
 const status=id=>{const e=events.find(v=>v.step===id);return !e?'대기':e.skip?'생략':id===active?error?'오류':'진행 중':id==='verify'&&q?.second.includes('미완료')?'부분 완료':id==='audit'&&events.some(e=>e.ai==='미완료')?'부분 완료':'완료';};
 const tabList=[['과정', 'flow'],['실행 기록','history'],['검수 결과','report']];
 const [tab,T]=useState('flow');
 const chosen=stages.find(v=>v[0]===(selected||last?.step));
 const detail=events.find(v=>v.step===chosen?.[0]);
 return <div className={styles.panel}>
  <div className={styles.head}><h2>제안서 검수 과정</h2><span role="status">{error?'작업 중단':busy?last?.message||'시작 중':q?'검수 종료':'실행 대기'}</span>
  <div className={styles.tools}><button type="button" aria-label="축소" onClick={()=>Z(Math.max(.7,zoom-.15))}>−</button><button type="button" onClick={()=>Z(1)}>{Math.round(zoom*100)}%</button><button type="button" aria-label="확대" onClick={()=>Z(Math.min(1.6,zoom+.15))}>＋</button></div></div>
  <div className={styles.tabbar}>{tabList.map(([label,key])=><button key={key} type="button" aria-pressed={tab===key} onClick={()=>T(key)} disabled={key==='report'&&!q}>{label}{key==='report'&&q?' '+q.audit.length:''}</button>)}</div>
  {tab==='history'&&<ol className={styles.history}>{events.map(e=><li key={e.step}><time>{e.time}</time><b>{stages.find(s=>s[0]===e.step)?.[1]}</b><span>{e.message}</span></li>)}{!events.length&&<li>아직 실행 기록이 없습니다.</li>}</ol>}
  {tab==='flow'&&<><div className={styles.mobile}>
   {stages.map(([id,title,,,,path])=><button type="button" key={id} aria-pressed={id===(selected||active)} data-status={status(id)} onClick={()=>S(selected===id?'':id)}>
    <svg viewBox="0 0 24 24" width="21" height="21"><path d={path} stroke="currentColor" fill="none" strokeWidth="2" strokeLinejoin="round"/></svg>
    <span>{title}{q&&id==='match'?' · 기반영 '+q.covered+'건':''}{q&&id==='fix'?' · '+q.fixed+'건':''}</span><strong>{status(id)}</strong>
   </button>)}</div>
  <div className={styles.scroll}><div className={styles.canvas} style={{width:zoom*100+'%',minWidth:990*zoom}}>
   <svg viewBox="0 0 1400 310" width="100%" aria-label="원문 분석부터 결과 정리까지 검수 흐름">
    <defs><marker id="flowArrow" markerWidth="7" markerHeight="7" refX="6" refY="3.5" orient="auto"><path d="M0 0L7 3.5L0 7Z" fill="#8195ad"/></marker></defs>
    {['M154 144H190','M329 144H365','M504 144H540','M679 144H715','M854 144 C885 144 870 65 922 65 H1030 Q1055 65 1067 126','M854 144 C885 144 867 234 892 234','M1031 234 Q1050 234 1050 190 Q1050 163 1067 163','M1206 144H1242'].map((d,i)=><path key={d} d={d} fill="none" stroke={i===4&&q?.covered?'#0b947e':(i===5||i===6)&&q?.fixed?'#5856db':'#a9b9cc'} strokeWidth="2.3" markerEnd="url(#flowArrow)"/>)}
    <text x="969" y="49" textAnchor="middle" fontSize="18" fill="#007d69" fontWeight="700">기반영 {q?q.covered+'건':''}</text>
    <text x="945" y="175" textAnchor="middle" fontSize="17" fill="#5746bb" fontWeight="700">보완 대상</text>
    {stages.map(([id,title,,x,y,path])=>{
     const state=status(id),color=({'완료':'#07846f','진행 중':'#225ee5','오류':'#c3303b','부분 완료':'#ac620b'})[state]||'#667994';
     return <g key={id} role="button" aria-label={title+' '+state} tabIndex="0" onClick={()=>S(selected===id?'':id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();S(id);}}} transform={'translate('+x+','+y+')'} style={{cursor:'pointer'}}>
      <rect width="136" height="78" rx="14" fill={state==='진행 중'?'#ecf3ff':'white'} stroke={selected===id?'#5648dc':state==='대기'?'#ccd6e2':color} strokeWidth={selected===id||id===active?3:1.4}/>
      <circle cx="0" cy="39" r="4" fill="white" stroke={color}/><circle cx="136" cy="39" r="4" fill="white" stroke={color}/>
      <path d={path} transform="translate(11,14)" stroke={color} strokeWidth="2" strokeLinejoin="round" fill="none"/>
      <text x="40" y="32" fontWeight="700" fontSize="17" fill="#14274a">{title}</text>
      <text x="68" y="60" fontSize="16" fontWeight="600" fill={color} textAnchor="middle">{state}</text>
     </g>;
    })}
   </svg></div></div>
  <div className={styles.footer}><b>{chosen?.[1]||'단계별 확인'}</b> {chosen?.[2]||'단계를 선택하면 작업 내용과 실행 상태를 볼 수 있습니다.'} {detail?.message} {error&&<strong>{error}</strong>}</div>
  </>}
  {q&&tab!=='history'&&<div className={styles.results}><div className={styles.summary}><b>AI 검수 {q.ai} · {q.second}</b>
   {[['',q.audit.length],['기반영',q.covered],['보완 완료',q.fixed],['확인 필요',q.open]].map(([k,n])=><button type="button" key={k} aria-pressed={filter===k} onClick={()=>F(k)}>{k||'전체'} {n}</button>)}</div>
   <small>검수한 항목 기준입니다. 제출 자격과 증빙 확인은 별도입니다. 문단 번호는 DOCX의 빈 문단을 제외한 순서입니다.</small>
   {!q.audit.length&&<p>자동 대조할 항목을 찾지 못했습니다. 원문 검토가 필요합니다.</p>}
   {q.audit.filter(e=>!filter||e.state===filter).map((e,i)=><details key={e.label+'-'+e.ref.line+i}><summary><b data-state={e.state}>{e.state}</b>{e.label} <small>· {e.method}</small></summary>
    <p>{e.ref.file} · 추출 {e.ref.line}행<br/>{e.ref.quote}</p>
    {e.change&&<><h4>최초 검수</h4><Evidence check={e.before}/><p className={styles.change}><strong>추가 문장</strong>　{e.change}</p></>}
    {e.reason&&<p>{e.reason}</p>}<h4>최종 문서 근거</h4><Evidence check={e.after}/>
   </details>)}</div>}
 </div>;
}
