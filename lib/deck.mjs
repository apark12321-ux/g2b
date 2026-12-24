import Pptx from 'pptxgenjs';
import {mask} from './proposal.mjs';
import {chapters} from './chapters.mjs';

const demos=[
 ['문의 분류 및 답변 검토','고객 문의   /   반품 기한이 언제인가요?','사내 규정 예시    수령 후 7일 이내 접수','AI 초안    주문일 기준 7일 이내입니다.','교정안    수령한 날부터 7일 이내입니다.','기준일 오류','주문일 ≠ 수령일','반품 신청서','신청일과 수령일을 표시한 가상 신청서에서 접수 가능 여부를 판단합니다.'],
 ['공정 검사 기록','A라인     200개 검사     4개 불량','B라인     100개 검사     3개 불량','전체       300개 검사     7개 불량','D2     =IF(B2=0,"확인 필요",C2/B2)','우선 점검','B라인  3.00%','생산 일보','검사 수량을 바꿔 불량 수와 비율의 순위가 달라지는 조건을 기록합니다.'],
 ['검사 수량 계산기','function rate(total, bad) {','  if (total <= 0 || bad < 0 || bad > total)','    return "입력 확인";','  return (100 * bad / total).toFixed(2) + "%"; }','실행 결과','rate(100, 3) → 3.00%','테스트 명세','검사 수량을 0으로 바꾸고 결과 대신 오류 안내가 표시되는지 확인합니다.'],
 ['재고 부족 품목 추출','품목       잔량      안전재고       상태','AX01        12              10           정상','AX02         8              10           부족','AX03        10              10           정상','발주 후보','AX02   /   2개 부족','입출고 대장','잔량이 안전재고보다 적을 때만 목록에 포함합니다. 같은 품목의 중복 발주를 확인합니다.'],
 ['생산라인 가상 운전','입력값   공정 A  30초   /   공정 B  45초','기준안   시간당 A  120개, B  80개','변경안   공정 B의 처리 시간을 36초로 단축','비교값   시간당 B  100개, 대기 증가량 20개','이론 처리량','80 → 100개/시간','설비 상태 기록','정지 시간이 없는 연속 가동을 가정합니다. 실제 센서 로그와 차이를 만드는 정지 구간을 표시합니다.']
];
const criteria=['신용평가등급 확인서 및 유효기간','최근 5년간 교육콘텐츠 개발 실적 증빙','교육 대상·과업 범위 및 추진 방안','학습자 분석, 영역별 실습과 결과물','교수자 코칭, 대본, 영상 구성 및 시안','도구 선정 및 실습 재현, 평가 문항','공정별 책임자, 감수, 보안 및 권리','단계별 일정, 검수 대응과 산출 내역','부가세 포함 총액 및 과업별 산출 근거'];
export async function deck(m,r,company,blind){
 const {title,org,format}=m.studio,wide=blind||format==='landscape',art=m.art||{};
 const p=new Pptx(),W=wide?842:540,H=wide?595:780,L=wide?33:32,A=W-2*L;
 p.defineLayout({name:'BOOK',width:W/72,height:H/72});p.layout='BOOK';p.author='';p.title=blind?'발표자료':'기술제안서';
 const navy='0A1D47',ink='222C3E',main=wide?'155884':'69509E',blue=wide?'147DA9':'2256A5',pale=wide?'E3F1F9':'E8EBF6',gray='F1F2F4',muted='545F70',white='FFFFFF',coral='D64052';
 let slide;
 const geom=(x,y,w,h)=>({x:x/72,y:y/72,w:w/72,h:h/72});
 function box(x,y,w,h,color,type='rect',line,alpha=0){
  slide.addShape(type,{...geom(x,y,w,h),line:line?{color:line,width:.55}:{transparency:100},fill:{color,transparency:alpha}});
 }
 function photo(key,x,y,w,h){
  if(art[key])slide.addImage({...geom(x,y,w,h),data:art[key]});
  else box(x,y,w,h,gray);
 }
 function txt(v,x,y,w,h,sz=11,color=ink,bold=false,align='left',face){
  const s=(blind?mask(v,company):String(v)).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').trim();
  const lines=s.split('\n'),count=f=>lines.reduce((n,l)=>n+Math.max(1,Math.ceil([...l].reduce((n,c)=>n+(c.charCodeAt(0)<128?.53:.91),0)*f/(w*.9))),0);
  while(sz>8&&count(sz)*sz*1.27>h)sz-=.4;
  slide.addText(s,{...geom(x,y,w,h),fontFace:face||(bold?'Pretendard Black':'Pretendard Medium'),fontSize:sz,color,bold:false,align,valign:'middle',margin:0,paraSpaceAfter:0,paraSpaceBefore:0,fit:'shrink',lang:'ko-KR'});
 }
 const center=(s,x,y,w,h,z,c,b=true)=>txt(s,x,y,w,h,z,c,b,'center');
 function label(s,x,y,w){
  box(x,y+4,11,11,blue);center('›',x,y+2,11,13,12,white);
  txt(s,x+16,y,w-16,19,12,navy,true);box(x,y+21,w,1,navy);
 }
 function table(x,y,w,h,headers,rows,ratios,head=navy){
  const hh=Math.min(27,h/(rows.length+1)),rh=(h-hh)/rows.length;
  [headers,...rows].forEach((row,i)=>{
   const top=i?y+hh+(i-1)*rh:y,height=i?rh:hh;
   let xx=x;
   row.forEach((v,j)=>{
    const cw=ratios[j]*w,c=!j||!i||ratios[j]<.26;
    box(xx,top,cw,height,!i?head:!j?pale:white,'rect',i?'ABBAD4':white);
    txt(v,xx+4,top+2,cw-8,height-4,!i?11.2:wide?11.4:10.6,!i?white:!j?navy:ink,!i||!j,c?'center':'left');
    xx+=cw;
   });
  });
 }
 const pages=chapters(m,r),special=pages[1]?.title==='초급 공통과정 운영 범위';
 const toc=[];
 pages.forEach((v,i)=>{
  const k=v.group.split('    /')[0];
  if(toc.at(-1)?.[0]!==k)toc.push([k,[],i+4]);
  toc.at(-1)[1].push(v.title);
 });
 const map=r.scores.slice(0,12).map((x,i)=>{
  const found=pages.findIndex(v=>x.label.split(' ').some(t=>t.length>1&&v.title.includes(t)));
  const key=special?({'과업 이해도':'05','교육과정 설계':'06–11','콘텐츠 제작 역량':pages.length===17?'12–13, 20':'12–13','실습·평가 자료 개발':'14–15','수행 조직 및 품질관리':'16–17','사업관리':'18–19'})[x.label]:null;
  return [x.label,special&&r.scores.length===9?criteria[i]:found>=0?pages[found].title:x.kind+' 평가 자료',x.points+'점',x.kind==='가격'?'별첨':x.kind==='정량'?'04 · 별첨':key||(found>=0?String(found+4):'본문 대조')];
 });
 const code=m.report?.[0]?.[2]||'';
 slide=p.addSlide();
 if(wide){
  photo('office',0,56,W,417);box(0,56,W,H-56,'101010','rect',null,art.office?38:0);box(0,471,W,124,'22252C');
  txt(org,30,10,W-60,35,19,navy,true,'right');
  box(62,158,106,24,'BD2638','roundRect');center(blind?'평가 발표자료':'기술제안서',62,158,106,24,13,white);
  txt(title,62,193,718,103,31,white,true);box(62,303,718,1,white);
  txt(code,62,312,718,30,15,white,false,'right');
  txt(blind?'[비공개]':company.legalName||'제안사 확인 필요',62,493,660,40,23,white,true);
  txt('검토용',62,537,640,22,12,white);
 }else{
  if(art.front)photo('front',0,0,W,H);
  else{box(0,453,W,327,main);}
  box(0,0,300,93,white);
  txt(org,36,27,310,42,16,navy,true);
  const t=title.replace(/\s*업체\s*선정\s*$/,'').trim(),tag=t.match(/^\[[^\]]+\]/)?.[0];
  if(tag)txt(tag,49,122,335,33,21,'393475',true);
  txt(t.replace(tag||'','').trim(),49,tag?161:118,338,tag?100:143,30,'393475',true);
  txt('기술제안서',49,265,395,42,32,main,true);txt(code,50,313,430,23,12,'393475',true);
  txt('검토용',153,640,300,22,11,white);
  txt(company.legalName||'제안사 확인 필요',153,663,335,31,17,white,true);
  txt('본 문서는 해당 사업의 제안 검토 목적으로 작성되었습니다.',153,710,343,16,8.4,white);
 }
 function header(group,name,n){
  slide=p.addSlide();
  const [roman,...rest]=group.trim().split(/\s+/),section=rest.join(' ').split(' / ')[0];
  if(wide){
   for(let i=0;i<64;i++)box(i*W/64,0,W/64+1.4,49,[15+i/4,76+i,123+i].map(x=>Math.round(x).toString(16).padStart(2,'0')).join(''));
   txt(roman,28,3,53,41,26,white,true,'center','Times New Roman');
   txt(section,90,6,235,36,17,white,true);txt(title,340,5,470,37,10,white,false,'right');
   txt(name,L,59,A,31,18,navy,true);
  }else{
   if(art.band)photo('band',0,0,W,92);else{box(0,0,W,92,gray);box(0,0,W,18,main);}
   txt(roman,11,23,65,58,37,navy,true,'center','Times New Roman');
   txt(title,83,29,429,20,10,navy);
   txt(section,82,48,425,30,20,navy,true);
   txt(group.includes('/')?group.split('/').at(-1):section,L,97,A,16,10,muted,true);
   txt(name,L,114,A,21,14,navy,true);
  }
  center(roman+'  -  '+n,0,H-24,W,18,10,muted,false);
  txt('검토용',W-L-80,H-24,80,18,8,muted,false,'right');
 }
 header('Ⅰ   제안 개요','기술능력평가 항목 및 수록 위치',2);
 const top=wide?105:153;
 table(L,top,A,H-top-145,['평가 항목','검토 자료 및 수행 근거','배점','수록 쪽'],map.length?map:[['확인 필요','배점표 원문 대조','—','—']],[.26,.45,.11,.18],main);
 box(L,H-145,A,32,pale);txt('평가 배점 합계',L+10,H-145,200,32,12,navy,true);
 txt(m.total+'점',W-L-120,H-145,110,32,13,main,true,'right');
 label('별첨 문서',L,H-99,A);
 txt('정량제안서 및 증빙 목록    /    가격제안서 및 산출 내역서    /    제작 시연 자료 확인',L,H-73,A,29,11,ink);
 slide=p.addSlide();
 if(!wide&&art.divider)photo('divider',0,0,W,H);else box(0,0,W,H,main);
 const sy=wide?90:222,sh=wide?410:359;
 txt('목차',L+12,sy-38,A-24,42,28,white,true);
 toc.forEach(([k,t,n],i)=>{
  const h=sh/toc.length,y=sy+12+h*i;
  txt(k,L+12,y,A-98,h*.38,17,white,true);
  txt(String(n).padStart(2,'0'),W-L-95,y,82,h*.38,17,white,true,'right');
  txt(t.join('  ·  '),L+12,y+h*.39,A-36,h*.5,10.4,white);
 });

 function process(v,x,y,w,h){
  const gap=12,bw=(w-gap*3)/4;
  v.steps.forEach((s,i)=>{
   const a=x+i*(bw+gap);
   box(a,y,bw,h,i%2?main:navy);
   center('0'+(i+1),a,y+2,bw,h*.37,10,white);
   center(s,a+3,y+h*.36,bw-6,h*.57,11.4,white);
   if(i<3)box(a+bw+1,y+h/2-4,gap-2,8,'8099C8','rightArrow');
  });
 }
 function note(v,x,y,w,h){
  label(v.subtitle,x,y,w);txt(v.body,x+3,y+26,w-6,h-27,11.5,ink);
 }
 function demo(v,d,x,y,w,h){
  const [name,a,b,c,f,key,result,context,task]=d;
  const u=w*.61,hh=h-26;
  label('실습 화면 예시   /   '+name,x,y,w);
  box(x,y+27,u,hh,gray,'rect','9CAECB');box(x,y+27,u,23,navy);
  txt('●   ●   ●      '+name,x+8,y+27,u-15,23,10,white);
  [a,b,c,f].forEach((s,i)=>{
   const t=(hh-28)/4;
   box(x+5,y+51+i*t,u-10,t-1,i===3?pale:white);
   txt(s,x+9,y+51+i*t,u-17,t,10.4,i===3?main:ink,i===3);
  });
  const X=x+u+12,B=w-u-12;
  txt(key,X,y+26,B,19,10,muted,true);txt(result,X,y+45,B,27,14,blue,true);
  box(X,y+75,B,1,main);
  txt(context,X,y+80,B,20,11,navy,true);
  txt(task,X,y+101,B,h-101,10.6,ink);
 }
 function schedule(x,y,w,h){
  const phases=['착수·조사','교수설계','시범 촬영','본편 제작','검수·보완','최종 납품'];
  const ww=w*.73,hh=h/7,xx=x+w-ww;
  box(x,y,w,hh,navy);center('개발 공정',x,y,w-ww,hh,10,white);
  [0,20,40,60,80].forEach((n,i)=>center(n+'–'+(n+20)+'%',xx+ww*i/5,y,ww/5,hh,9,white));
  [[0,15],[10,30],[20,30],[30,75],[65,95],[95,100]].forEach(([a,b],i)=>{
   const yy=y+hh*(i+1);box(x,yy,w,hh,i%2?white:gray);
   center(phases[i],x,yy,w-ww,hh,10,navy);
   for(let j=0;j<5;j++)box(xx+ww*j/5,yy,.5,hh,'CED2DE');
   box(xx+ww*a/100,yy+hh*.24,ww*(b-a)/100,hh*.52,i%2?main:blue);
  });
 }
 function proof(x,y,w,h){
  const bars=[['A라인',2,'4 / 200'],['B라인',3,'3 / 100'],['전체',7/3,'7 / 300']];
  label('검사 수량 대비 불량률',x,y,w);
  bars.forEach(([s,n,k],i)=>{
   const yy=y+31+i*(h-34)/3;
   txt(s+'    '+k,x,yy,w*.3,22,11,ink,true);
   box(x+w*.32,yy+3,w*.47*n/3,15,i===1?coral:blue);
   txt(n.toFixed(2)+'%',x+w*.81,yy,w*.18,22,12,navy,true);
  });
 }
 function visual(v,n,x,y,w,h){
  if(special&&n>=7&&n<=11)return demo(v,demos[n-7],x,y,w,h);
  if(special&&n===14)return proof(x,y,w,h);
  if((special&&n===18)||/일정 및 납품/.test(v.title))return schedule(x,y,w,h);
  if(/촬영|영상 구성/.test(v.title)&&art.room){
   const pw=Math.min(w*.5,(h-27)*4/3);
   label('촬영 환경과 화면 배치',x,y,w);
   photo('room',x,y+28,pw,pw*.75);
   const X=x+pw+12,B=w-pw-12;
   [['도입','교수자 정면 촬영 및 과제 제시'],['시연','실제 조작 화면과 커서 확대'],['정리','완성 예시와 평가 기준 병치']].forEach(([a,b],i)=>{
    const hh=(h-28)/3,yy=y+28+hh*i;
    box(X,yy,B,hh-3,pale);center(a,X,yy,B*.23,hh-3,12,main);
    txt(b,X+B*.24,yy,B*.73,hh-3,10.5,ink);
   });
   return;
  }
  if(special&&n===16){
   label('차시별 품질 검수 대장',x,y,w);
   return table(x,y+27,w,h-27,['항목','판정 기준','기록'],[['학습목표','목표 행동과 평가 과제 일치','문항 대응표'],['전공용어','교안·음성·자막 표기 일치','승인 용어집'],['실습 재현성','초기 환경에서 예제 결과 재현','실행 화면'],['교과 연계','수업 주차별 과제·제출 방법 일치','교과 계획서'],['안전성','개인정보 노출 및 실제 발송 차단','점검 기록']],[.23,.51,.26],blue);
  }
  if(special&&n===5){
   const mid=x+w/2,cy=y+h*.51,d=Math.min(h*.86,w*.28);
   for(const i of [-1,1]){
    const xx=mid+i*w*.365;
    box(xx-d*.42,cy-d*.32,d*.84,d*.64,white,'ellipse','97AACE');
    center(i===1?'직무 실습\n결과물 평가':'비전공 입문자\n도구 사용 진단',xx-d*.39,cy-d*.27,d*.78,d*.54,11,navy);
    box(mid+i*w*.18-w*.045,cy-5,w*.09,10,blue,'rightArrow');
   }
   box(mid-d/2,cy-d/2,d,d,navy,'ellipse');center('5개 기술 영역\n20차시\n500분 이상',mid-d*.43,cy-d*.4,d*.86,d*.8,14,white);return;
  }
  if(wide){
   label('검수 및 인수 기준',x,y,w);
   const checks=special?({
    4:[['기업 정보','제출 서류와 사업자등록증의 상호·등록번호 대조'],['수행 기간','공고일과 실적증명서 완료일 간 기간 확인'],['경력','공정별 업무와 재직·경력증명서 대조']],
    6:[['도구 접근','로그인·저장 단계별 실패 건수 기록'],['학습 수준','자력 수행과 도움 후 수행을 구분'],['보충 설계','실패 구간을 다시 실행한 뒤 설계 승인']],
    15:[['정상 입력','검사 100개 중 불량 3개 입력 시 3% 표시'],['예외 입력','검사 수량 0이면 계산 보류'],['범위 검증','검사 수량보다 불량 수량이 크면 재입력 안내']],
    17:[['촬영 전','브라우저 주소·알림·로그인 계정 점검'],['편집 후','프레임별 식별 정보와 자료 이용 조건 대조'],['인계 후','권한 회수·폐기 일자와 조치자 기록']],
    19:[['일정','완료 예정일 대비 실제 승인일 편차 확인'],['비용','인원 × 투입량 × 단가, 세액과 할인액 재계산'],['인수','대장 버전과 LMS 등록 파일의 버전 대조']]
   })[n]:null;
   if(!checks){
    note({subtitle:'검수 기록',body:'검수자는 '+v.title+'의 담당자와 완료 예정일을 관리 대장에 기록합니다. 보완 항목마다 수정 내역과 재검사 근거를 첨부하고 승인된 버전만 인계합니다.'},x,y+36,w,h-42);return;
   }
   return table(x,y+31,w,h-31,['대상','확인 자료 및 기준'],checks,[.28,.72],blue);
  }
  label('단계별 수행 절차',x,y,w);process(v,x,y+32,w,49);
  const details=special?({4:['계약·증명서','기준일·기간','자사 수행분','증빙 연결'],6:['선수 경험 조사','CSV 조작 시험','오류 원인 구분','보충안 확정'],15:['권한·비용','빈 환경 준비','가이드 재현','오류 기록'],17:['출처·약관','이용 범위','가상 값 대체','원본 대조'],19:['주간 실적','지연 원인','우선순위','대학 승인']})[n]:null;
  if(details)details.forEach((s,i)=>center(s,x+i*(w+12)/4,y+83,(w-36)/4,h-84,11,ink,false));
  else txt('완료 기준    '+v.rows.at(-1).slice(1).join(' · '),x+5,y+85,w-10,h-86,11,blue,true);
 }
 pages.forEach((v,i)=>{
  const n=i+4,lab=special&&n>=7&&n<=11,group=v.group.split('    /')[0],chapter=toc.find(t=>t[0]===group);
  const labelNo=(toc.indexOf(chapter)+1)+'.'+(n-chapter[2]+1)+'   ';
  header(v.group,labelNo+v.title,n);
  if(v.title==='교안 및 강의 화면 시안'&&art.intro){
   const pairs=[['intro','lesson','도입 및 개념 설명','보라색과 주황색을 구분해 학습 주제와 핵심 개념을 표시합니다.'],['introB','lessonB','데이터 비교 및 결과 해석','그래프의 축과 단위를 고정하고 지표별 색상을 범례와 일치시킵니다.']];
   txt('기존 제작 시안 예시   /   이번 과업의 최종 교안은 시범본 검토 후 확정합니다.',L,wide?95:144,A,28,11,muted);
   pairs.forEach(([a,b,t,desc],j)=>{
    const x=wide?L+j*(A+22)/2:L,y=wide?136:185+j*234,w=wide?(A-22)/2:A;
    label(t,x,y,w);
    if(wide){
     photo(a,x,y+31,w*.72,w*.405);photo(b,x+w*.28,y+193,w*.72,w*.405);
     txt(desc,x,y+349,w,50,12,navy,true);
    }else{
     photo(a,x,y+33,233,131);photo(b,x+243,y+33,233,131);
     txt(desc,x,y+170,w,37,11,navy,true);
    }
   });
   if(!wide)note(v,L,657,A,80);
   return;
  }
  const ratios=v.headers.length===2?[.23,.77]:v.headers.length===3?[.2,.56,.24]:lab?[.1,.21,.45,.24]:[.23,.26,.26,.25];
  const descriptor=lab?'차시별 학습목표와 직무 과제':v.headers.slice(0,2).join(' 및 ');
  if(wide){
   const a=244,x=L+a+17,w=A-a-17;
   box(L,100,a,450,'F2F4F7');
   box(L,100,a,29,navy);
   center(lab?'실습 환경':'제안 핵심',L,100,a,29,13,white);
   txt(lab?v.lead.replace(/^실습 환경\s*·\s*/,''):v.lead,L+12,141,a-24,92,14,navy,true);
   note(v,L+12,251,a-24,183);
   process(v,L+9,465,a-18,58);
   label(descriptor,x,97,w);
   table(x,125,w,208,v.headers,v.rows,ratios,blue);
   visual(v,n,x,353,w,194);
  }else{
   box(43,147,465,65,'E7E9F2','roundRect','647699');
   box(L,143,56,19,blue);center(lab?'실습 환경':'제안 핵심',L,143,56,19,10,white);
   txt('▶',76,162,12,28,9,'7986AE');txt(lab?v.lead.replace(/^실습 환경\s*·\s*/,''):v.lead,92,154,402,51,12,navy,true);
   const first=special&&[5,12,13,18].includes(n);
   if(first)visual(v,n,L,225,A,164);
   const ty=first?401:230;
   label(descriptor,L,ty,A);
   table(L,ty+27,A,first?176:195,v.headers,v.rows,ratios,first?navy:main);
   if(!first)visual(v,n,L,470,A,145);
   note(v,L,631,A,101);
  }
 });
 return new Uint8Array(await p.write({outputType:'nodebuffer',compression:true}));
}
