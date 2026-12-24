import Pptx from 'pptxgenjs';
import {mask} from './proposal.mjs';
import {chapters} from './chapters.mjs';
export async function deck(m,r,company,blind){
 const {title,org,format}=m.studio,wide=blind||format==='landscape';
 const p=new Pptx(),W=wide?11.69:7.5,H=wide?8.27:10.833,M=wide?.58:.45,A=W-M*2;
 p.defineLayout({name:'BOOK',width:W,height:H});p.layout='BOOK';p.author='';p.title=blind?'발표자료':'기술제안서';
 const ink='182646',main=wide?'115AB4':'6435BA',dark=wide?'093365':'302268',light=wide?'E9F4FF':'F1EDFC',muted='53647C',white='FFFFFF';
 let slide;
 function shape(x,y,w,h,color,type='rect',options={}){
  slide.addShape(type,{x,y,w,h,line:{transparency:100},fill:{color},...options});
 }
 function txt(value,x,y,w,h,size=12,color=ink,bold=false,align='left'){
  const str=(blind?mask(value,company):String(value)).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'');
  const lines=str.split('\n');
  const count=f=>lines.reduce((n,l)=>n+Math.max(1,Math.ceil([...l].reduce((n,c)=>n+(c.charCodeAt(0)<128?.59:1.03),0)*f/(72*w*.91))),0);
  while(size>8&&count(size)*size*1.47>72*h)size-=.5;
  slide.addText(str,{x,y,w,h,fontFace:'맑은 고딕',fontSize:size,color,bold,align,valign:'middle',margin:0,paraSpaceAfter:0,paraSpaceBefore:0,breakLine:false,fit:'shrink',lang:'ko-KR'});
 }
 const pages=chapters(m,r);
 const special=pages.length>=14&&pages[1].title==='초급 공통과정 운영 범위';
 const toc=[];
 pages.forEach((v,i)=>{const k=v.group.split('    /')[0];if(toc.at(-1)?.[0]!==k)toc.push([k,v.title,i+4]);});
 const map=r.scores.slice(0,12).map(x=>{
  const found=pages.findIndex(v=>x.label.split(' ').some(t=>t.length>1&&v.title.includes(t)));
  const key=special?({'과업 이해도':'05','교육과정 설계':'06–11','콘텐츠 제작 역량':'12–13','실습·평가 자료 개발':'14–15','수행 조직 및 품질관리':'16–17','사업관리':'18'+(pages.length>15?'–19':'')})[x.label]:null;
  return [x.label,x.points+'점',x.kind==='가격'?'가격제안서':x.kind==='정량'?'04 · 정량제안서':key|| (found>=0?String(found+4):'본문 대조')];
 });
 slide=p.addSlide();
 if(wide){
  slide.background={color:'0C2448'};
  for(let i=0;i<8;i++)shape(6.55+i*.68,-1,.62,11,['0F315E','143C71','164883','19569A'][i%4],'rect',{rotate:25});
  shape(M,1.58,.82,.08,'FF665F');
 }else{
  shape(2.6,6.1,8.2,8.2,main,'ellipse');shape(3.5,7,6.4,6.4,dark,'ellipse');shape(4.3,7.8,4.8,4.8,white,'ellipse');
  shape(M,.6,.7,.075,main);
 }
 txt(blind?'PRESENTATION     /     평가 발표자료':'TECHNICAL PROPOSAL     /     기술제안서',M,wide?1:.86,A,.4,12,wide?white:main,true);
 txt(title,M,wide?1.85:1.6,wide?8.6:A,2.28,wide?32:28,wide?white:ink,true);
 txt(org,M,4.32,A,.55,16,wide?white:main,true);
 txt(blind?'[비공개]   /   검토용':(company.legalName||'제안사 확인 필요')+'    /    검토용',M,wide?7:9.43,wide?6:3.2,.48,12,wide?white:dark,true);
 function head(group,label,n){
  slide=p.addSlide();shape(0,0,W,wide?.52:.08,main);
  if(!wide)shape(0,.08,W,.53,'F2F3F7');
  txt(group,M,wide?.025:.12,A-.8,.43,11,wide?white:main,true);
  txt(String(n).padStart(2,'0'),W-M-.7,wide?.025:.12,.7,.43,12,wide?white:main,true,'right');
  txt(label,M,wide?.66:.83,A,.57,wide?24:21,ink,true);
  shape(M,H-.54,A,.012,'CFD7E4');txt(blind?'평가 발표자료   /   검토용':'기술제안서   /   검토용',M,H-.47,A-.9,.32,9,muted);
  txt('—   '+n+'   —',W-M-.8,H-.47,.8,.32,9,main,true,'right');
 }
 function grid(headers,rows,y,h,ratios){
  const hh=wide?.43:.46,rh=(h-hh)/rows.length;
  [headers,...rows].forEach((row,i)=>{
   const top=i?y+hh+(i-1)*rh:y,height=i?rh:hh;
   let x=M;
   row.forEach((value,j)=>{
    const w=A*ratios[j],center=!j||!i||(ratios[j]<=.24);
    shape(x,top,w-.009,height-.009,!i?dark:!j?light:i%2?'F6F8FC':white);
    txt(value,x+.075,top+.025,w-.15,height-.05,wide?13:11,!i?white:!j?main:ink,!i||!j,center?'center':'left');
    x+=w;
   });
   shape(M,top+height-.008,A,.008,'CED7E6');
  });
 }
 head('INDEX    /    평가 항목','평가항목별 배점 및 수록 위치',2);
 grid(['평가 항목','배점','관련 쪽 및 별첨'],map.length?map:[['평가표 확인 필요','—','원문 대조']],1.64,H-3.52,[.47,.17,.36]);
 txt('배점 합계   '+m.total+'점     /     '+(r.scores.length>map.length?'전체 항목은 공고 분석서 참조':'세부 증빙 및 가격은 별첨 문서 참조'),M,H-1.63,A,.64,13,main,true);
 head('CONTENTS    /    본문 구성','목차',3);
 toc.forEach(([k,label,n],i)=>{
  const h=(H-2.75)/toc.length,y=1.66+h*i;
  shape(M,y,.065,h*.72,main);txt(k,M+.23,y,A-1.6,h*.36,17,main,true);
  txt(label,M+.23,y+h*.36,A-1.6,h*.35,12,muted);
  txt(String(n).padStart(2,'0'),W-M-1.25,y,1.25,h*.7,24,dark,true,'right');
 });
 pages.forEach(({group,title,lead,headers,rows,subtitle,body,steps},i)=>{
  head(group,title,i+4);
  const y=wide?1.36:1.65,bh=wide?.67:1.04;
  shape(M,y,A,bh,white,'rect',{line:{color:main,width:1}});
  txt(lead,M+.17,y+.04,A-.34,bh-.08,wide?14:13,main,true);
  const fy=y+bh+(wide?.18:.33),fh=wide?.54:.77;
  steps.forEach((step,j)=>{
   const w=A/steps.length,x=M+w*j;
   shape(x,fy,w-.045,fh,j===steps.length-1?main:light);
   txt(String(j+1).padStart(2,'0')+'  '+step,x+.04,fy,w-.125,fh,wide?12:10,j===steps.length-1?white:main,true,'center');
  });
  const ty=fy+fh+(wide?.18:.32),by=wide?6.12:7.94;
  grid(headers,rows,ty,by-ty-.21,headers.length===2?[.23,.77]:headers.length===3?[.2,.56,.24]:headers[0]==='차시'?[.1,.2,.46,.24]:[.23,.26,.26,.25]);
  shape(M,by,A,H-by-.76,'F3F6FB');
  shape(M,by,.042,H-by-.76,main);
  if(wide){txt(subtitle,M+.18,by,2,H-by-.76,14,main,true);txt(body,M+2.43,by+.07,A-2.63,H-by-.90,12);}
  else{txt(subtitle,M+.2,by+.07,A-.4,.41,13,main,true);txt(body,M+.2,by+.5,A-.4,H-by-1.38,12);}
 });
 return new Uint8Array(await p.write({outputType:'nodebuffer',compression:true}));
}
