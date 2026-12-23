'use client';
import {useEffect,useState} from 'react';
import {api} from '@/components/api';
import {blankProof,proofState} from '@/lib/company-schema.mjs';

const groups=[
  {key:'licenses',title:'업종 등록',fields:[['code','업종코드'],['name','등록 명칭'],['held','보유 여부','held']]},
  {key:'directProduction',title:'직접생산 확인',fields:[['code','세부품명번호'],['name','품명'],['held','보유 여부','held']]},
  {key:'performances',title:'수행 실적',fields:[['title','사업명'],['client','발주처'],['completedAt','완료일','date'],['amount','실적 금액(원)','number'],['scope','수행 범위']]},
  {key:'staff',title:'인력 현황',fields:[['name','성명'],['role','담당 직무'],['experienceYears','경력(년)','number']]},
  {key:'costRates',title:'원가 단가',fields:[['role','직무·항목'],['unit','기준 단위'],['amount','단가(원)','number']]},
];
const regions=['서울','부산','대구','인천','광주','대전','울산','세종','경기','강원','충북','충남','전북','전남','경북','경남','제주'];
function Field({name,label,type,value,onChange}){
  return <label className="internal-field">{label}{type==='held'?<select aria-label={label} value={value===null?'unknown':String(value)} onChange={e=>onChange(e.target.value==='unknown'?null:e.target.value==='true')}><option value="unknown">미확인</option><option value="true">보유</option><option value="false">미보유</option></select>:<input aria-label={label} type={type||'text'} value={value??''} min={type==='number'?0:undefined} step={type==='number'?'any':undefined} maxLength={!type?1000:undefined} onChange={e=>onChange(type==='number'?(e.target.value===''?null:Number(e.target.value)):type==='date'?(e.target.value||null):e.target.value)}/>}</label>;
}
function Proof({value,onChange}){
  const state=proofState(value);
  return <div className="internal-proof"><Field label="증빙 출처·문서명" value={value.source} onChange={source=>onChange({...value,source,verified:source?value.verified:false})}/><Field label="유효기간" type="date" value={value.validUntil} onChange={validUntil=>onChange({...value,validUntil})}/><label className="internal-check"><input type="checkbox" checked={value.verified} disabled={!value.source.trim()} onChange={e=>onChange({...value,verified:e.target.checked})}/>증빙 대조 완료</label><span className={`internal-state ${state}`}>{({verified:'증빙 대조',unknown:'확인 필요',expired:'유효기간 만료'})[state]}</span></div>;
}
export default function CompanyPage(){
  const [data,setData]=useState(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const load=()=>api('/api/company').then(setData).catch(e=>setMessage(e.message));
  useEffect(()=>{void load();},[]);
  const patch=change=>setData(current=>({...current,profile:{...current.profile,...change}}));
  const rowPatch=(key,index,change)=>patch({[key]:data.profile[key].map((row,i)=>i===index?{...row,...change}:row)});
  async function save(event){event.preventDefault();setBusy(true);setMessage('');try{const saved=await api('/api/company',{method:'PUT',body:JSON.stringify(data)});setData(saved);setMessage('회사 자료 저장 완료');}catch(e){setMessage(e.message);}finally{setBusy(false);}}
  const add=group=>{const row={id:crypto.randomUUID(),proof:blankProof()};for(const [key,,type] of group.fields)row[key]=['number','date','held'].includes(type)?null:'';patch({[group.key]:[...data.profile[group.key],row]});};
  return <div className="internal-workspace"><header className="internal-heading"><div><span className="internal-caption">후미디어 내부용</span><h1>회사 자료 관리</h1><p>등록·실적·인력·신용 자료 및 증빙 대조 기록</p></div><a className="btn" href="/">공고 목록</a></header><p className="internal-note">원문 증빙과 대조한 항목만 확인 완료로 표시하세요. 미입력·미확인 값은 자격 충족으로 판정하지 않습니다.</p>{message&&<p role="status" className="internal-note">{message}</p>}{!data?<button className="btn" onClick={load}>자료 다시 조회</button>:<form onSubmit={save}><fieldset disabled={busy}><section className="internal-panel"><h2>법인 기본정보</h2><div className="internal-fields"><Field label="법인명" value={data.profile.legalName} onChange={legalName=>patch({legalName})}/><Field label="사업자등록번호" value={data.profile.businessNumber} onChange={businessNumber=>patch({businessNumber:businessNumber||null})}/><label className="internal-field">본사 소재지<select value={data.profile.headquartersRegion||''} onChange={e=>patch({headquartersRegion:e.target.value||null})}><option value="">미확인</option>{regions.map(region=><option key={region}>{region}</option>)}</select></label><Field label="재직 인원" type="number" value={data.profile.employeeCount} onChange={employeeCount=>patch({employeeCount})}/></div></section>{groups.map(group=><section className="internal-panel" key={group.key}><div className="internal-heading"><h2>{group.title}</h2><button className="btn" type="button" onClick={()=>add(group)}>항목 추가</button></div>{!data.profile[group.key].length&&<p>등록 자료 없음 · 확인 필요</p>}{data.profile[group.key].map((row,index)=><article className="internal-entry" key={row.id}><div className="internal-fields">{group.fields.map(([key,label,type])=><Field key={key} name={key} label={label} type={type} value={row[key]} onChange={value=>rowPatch(group.key,index,{[key]:value})}/>)}</div><Proof value={row.proof} onChange={proof=>rowPatch(group.key,index,{proof})}/><button className="btn" type="button" onClick={()=>patch({[group.key]:data.profile[group.key].filter((_,i)=>i!==index)})}>항목 삭제</button></article>)}</section>)}<section className="internal-panel"><h2>신용평가</h2><Field label="신용등급" value={data.profile.credit.grade} onChange={grade=>patch({credit:{...data.profile.credit,grade:grade||null}})}/><Proof value={data.profile.credit.proof} onChange={proof=>patch({credit:{...data.profile.credit,proof}})}/></section><div className="internal-save"><span>저장 버전 {data.revision}</span><button type="button" className="btn" onClick={load}>새로 조회</button><button className="btn primary" disabled={busy}>{busy?'저장 중':'회사 자료 저장'}</button></div></fieldset></form>}</div>;
}
