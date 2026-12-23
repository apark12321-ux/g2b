'use client';
import {useState} from 'react';
export default function Login(){
  const [password,setPassword]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  async function login(event){event.preventDefault();setBusy(true);setError('');try{const response=await fetch('/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password})});const result=await response.json();if(!response.ok)throw new Error(result.error);location.assign('/');}catch(e){setError(e.message);setBusy(false);}}
  return <section className="internal-panel login-panel"><span className="internal-caption">후미디어 내부용</span><h1>입찰관리 로그인</h1><p>접근 비밀번호로 로그인합니다.</p><form onSubmit={login}><label htmlFor="internal-password">접근 비밀번호</label><input id="internal-password" type="password" value={password} onChange={e=>setPassword(e.target.value)} autoComplete="current-password" required maxLength={512}/>{error&&<p role="alert" className="internal-error">{error}</p>}<button className="btn primary" disabled={busy}>{busy?'로그인 확인 중':'로그인'}</button></form></section>;
}
