'use client';
import {usePathname} from 'next/navigation';
import InternalLinks from './InternalLinks';
const items=[['/','홈','M3 10 12 3l9 7v11h-6v-7H9v7H3Z'],['/?section=find','검색','M16 16l6 6M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0'],['/proposal','리포트','M5 2h10l4 4v16H5ZM9 10h6m-6 4h6m-6 4h4'],['/bidpick?view=board','관심','M5 3h14v18l-7-5-7 5Z'],['/more','더보기','M3 6h18M3 12h18M3 18h18']];
export default function Nav(){
 const path=usePathname();
 return <><header className="pickhead"><div><a href="/"><b>픽</b> 입찰픽</a><span>후미디어</span><aside><InternalLinks/></aside><button aria-label="새로고침" onClick={()=>location.reload()}>↻</button></div></header>
 {path!=='/login'&&<nav className="pickbar" aria-label="메뉴">{items.map(([url,name,d])=><a key={name} href={url} aria-current={path===url?'page':undefined}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden><path d={d}/></svg>{name}</a>)}</nav>}</>;
}
