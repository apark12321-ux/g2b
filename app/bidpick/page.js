'use client';
import {useState,useEffect} from 'react';
const base='https://bidpick.vercel.app';
export default function Bidpick(){
 const [page,setPage]=useState(null);
 useEffect(()=>setPage(new URLSearchParams(location.search).get('view')==='practice'?'practice':'app'),[]);
 if(!page)return null;
 const url=base+'/'+page;
 return <div className="pick bpservice"><div className="actions">
 <button className={page==='app'?'blue':''} onClick={()=>setPage('app')}>입찰픽</button>
 <button className={page==='practice'?'blue':''} onClick={()=>setPage('practice')}>실전 연습</button>
 <a href={url} target="_blank" rel="noreferrer">새 창 ↗</a></div>
 <small>입찰픽 서비스 계정으로 작동합니다. 로그인·결제 또는 기기 알림에 제약이 있으면 새 창을 이용하세요.</small>
 <iframe key={page} title={page==='app'?'입찰픽 서비스':'입찰 실전 연습'} src={url} referrerPolicy="no-referrer" style={{display:'block',width:'100%',height:'max(540px, calc(100dvh - 255px))',border:0,borderRadius:18,marginTop:10}}/>
 </div>
}
