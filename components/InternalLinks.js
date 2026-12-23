'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
export default function InternalLinks(){
  const path=usePathname();if(path==='/login')return null;
  async function logout(){const result=await fetch('/api/auth/logout',{method:'POST'});if(result.ok||result.status===401)location.assign('/login');}
  return <><Link className="pill line" href="/bidpick">입찰픽 업무실</Link><Link className="pill line" href="/proposal">제안서</Link><Link className="pill line" href="/prespec">사전규격</Link><Link className="pill line" href="/company">회사 자료</Link><button type="button" className="pill line" onClick={logout}>로그아웃</button></>;
}
