import {z} from 'zod';
const part=z.string().trim().min(2).max(62).refine(s=>!/(https?:|@|<|>|\d{3}[- ]?\d{3,4}[- ]?\d{4})/.test(s));
export const lessonSchema=z.object({topic:part,goal:part,question:part,steps:z.array(part).length(3),answer:part,reason:part});
export const course=m=>m.studio.spec?.areas?.join('|')==='생성형 AI|데이터 분석·AI|바이브코딩|업무 자동화|시뮬레이션·디지털 트윈'&&m.studio.spec.lessons===20&&m.studio.spec.duration===25;
export const educational=m=>course(m)||/교육|강의|교수|연수|교과|학습|이러닝|MOOC|강좌/i.test(m.studio.title);
export function lesson(m){
 if(course(m))return {topic:'공정별 불량률 비교',goal:'검사 수량과 불량 수량을 구분하고 불량률로 점검 순서를 결정합니다.',question:'어느 라인을 먼저 점검할까요?',steps:['검사 수량 확인','불량 수량 ÷ 검사 수량','백분율 비교'],answer:'B라인 우선 점검',reason:'불량품은 A라인이 한 개 더 많지만, 불량률은 B라인이 1%p 더 높습니다.'};
 if(m.lesson)return m.lesson;
 const topic=m.studio.spec.areas?.[0]||m.studio.title.replace(/(용역|위탁|제작|개발|사업|업체 선정)/g,' ').replace(/\s+/g,' ').trim()||m.studio.title;
 return {topic,goal:'학습 주제의 핵심 개념과 적용 조건을 구분하고 사례의 근거를 확인합니다.',question:topic+'의 사례를 어떤 순서로 검토할까요?',steps:['핵심 용어 표시','적용 조건 대조','판단 근거 기록'],answer:'조건과 근거의 일치 여부',reason:'자료에서 직접 확인한 사실과 추가 확인이 필요한 내용을 구분해 기록합니다.'};
}
export function drawLesson({box,txt},m,index,x,y,width){
 const data=lesson(m),k=width/960,isRate=course(m),dark='101C3C',blue='2B55CE',mint='55E4BF',orange='FFAA62',white='FFFFFF',fog='EAF0FF';
 const B=(a,b,w,h,c,t)=>box(x+k*a,y+k*b,k*w,k*h,c,t);
 const T=(s,a,b,w,h,z,c=white,bold=true,align='left')=>txt(s,x+a*k,y+b*k,w*k,h*k,z*k,c,bold,align,undefined,4*k);
 const names=['학습 목표','실습 자료','단계별 실습','정답과 해설'];
 B(0,0,960,540,index===0||index===3?dark:'F4F7FF');
 if(index===0){
  B(582,54,326,432,'1D3270');
  for(let i=0;i<3;i++){
   B(627+i*80,365-[75,150,230][i],53,[75,150,230][i],[blue,mint,orange][i]);
   B(626+i*80,373,55,4,white);
  }
  B(616,96,239,13,mint,'rightArrow');
  T(isRate?'06   /   데이터 분석·AI':'01   /   도입',54,55,490,40,26,mint);
  T(data.topic,52,131,495,170,58);
  T(data.goal,55,326,467,110,27,white,false);
  T('학습 목표',631,404,224,54,31,white,true,'center');
 }else{
  B(0,0,960,65,index===3?'203562':blue);
  T('0'+(index+1)+'     '+names[index],43,9,285,47,26);
  T(data.topic,345,7,570,50,23,white,true,'right');
  if(index===1){
   T(isRate?'공정별 우선 점검 순서':data.topic,44,74,874,50,36,dark);
   T(data.question,45,125,873,55,25,blue,false);
   if(isRate){
    ['공정','검사 수량','불량 수량','불량률'].forEach((s,i)=>{B(48+i*216,192,214,55,dark);T(s,48+i*216,192,214,55,24,white,true,'center');});
    [['A라인','200개','4개','?'],['B라인','100개','3개','?']].forEach((r,j)=>r.forEach((s,i)=>{
     B(48+i*216,249+j*80,214,78,i===3?'CBEFE8':white);T(s,48+i*216,249+j*80,214,78,34,i===3?'005948':dark,true,'center');
    }));
    T('비교 기준   /   검사 수량이 다르면 불량품 개수만으로 판단할 수 없습니다.',48,430,864,70,25,blue);
   }else{
    data.steps.forEach((s,i)=>{B(48,191+i*91,868,80,white);T('0'+(i+1),68,195+i*91,90,70,32,blue);T(s,166,196+i*91,731,68,29,dark);});
   }
  }else if(index===2){
   T(isRate?'불량률 계산 실습':data.topic,45,88,871,78,39,dark);
   data.steps.forEach((s,i)=>{
    const a=46+i*294;
    B(a,190,277,248,i===1?blue:white);T('0'+(i+1),a+18,205,236,38,26,i===1?mint:blue);
    T(s,a+18,255,241,99,28,i===1?white:dark);
    if(isRate)T(['B라인  100개','3 ÷ 100','3.00%'][i],a+18,362,241,50,30,i===1?white:blue);
    else B(a+20,391,175,10,i===1?mint:blue,'rightArrow');
   });
   T(isRate?'검사 수량이 0이면 계산을 보류하고 미검사로 표시합니다.':data.goal,47,455,868,60,24,blue);
  }else{
   T(data.answer,44,99,866,102,47,mint);
   if(isRate){
    for(const [i,label,amount] of [[0,'A라인',2],[1,'B라인',3]]){
     T(label,50,224+i*76,145,56,27);
     B(190,233+i*76,amount*179,38,i?orange:mint);
     T(amount+'.00%',208+amount*179,224+i*76,145,56,30);
    }
   }else T(data.question,48,212,861,131,35,white);
   B(48,394,860,2,'5871A9');T(data.reason,48,405,855,99,28,white,false);
  }
 }
}
