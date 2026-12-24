import Excel from 'exceljs';
export {deck} from './deck.mjs';
export async function quotation({spec,quote:q,title,org},company){
 const book=new Excel.Workbook();
 const sheet=book.addWorksheet('견적서',{views:[{showGridLines:false}],pageSetup:{fitToPage:true,fitToWidth:1,fitToHeight:1,paperSize:9,orientation:'portrait',horizontalCentered:true,printArea:'A1:K38',margins:{left:.2,right:.2,top:.4,bottom:.35,header:0,footer:0}}});
 [4,6,14,44,9,10,9,18,17,21,4].forEach((w,i)=>sheet.getColumn(i+1).width=w);
 for(let i=1;i<=38;i++)sheet.getRow(i).height=i===2?56:i>=14&&i<=22?36:26;
 const money='#,##0;[Red](#,##0);0',navy='243855',fog='EDF2F7',white='FFFFFF';
 function put(range,value,bg=white,align='center',size=12,bold=false,numFmt){
  if(range.includes(':'))sheet.mergeCells(range);
  const c=sheet.getCell(range.split(':')[0]);
  c.value=value;c.alignment={horizontal:align,vertical:'middle',wrapText:true,indent:align==='center'?0:1};
  c.font={name:'맑은 고딕',size,bold,color:{argb:'FF'+(bg===navy?white:bg==='E7F5FF'?'0754A0':navy)}};
  c.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FF'+bg}};
  if(numFmt)c.numFmt=numFmt;
  if(c.row>=4&&c.row<=30)c.border=Object.fromEntries(['top','bottom','left','right'].map(x=>[x,{style:'thin',color:{argb:'FF9BAABC'}}]));
 }
 const formula=(f,v)=>({formula:f,result:v??''});
 put('B2:J2','견  적  서   ( QUOTATION )',white,'center',25,true);
 put('B4:C5','제  목',fog);put('D4:G5',title,white,'left',13,true);
 const date=new Date(Date.now()+32400000).toISOString().slice(0,10);
 [['수신',org],['견적일',date],['개발기간',spec.period],['유효기간','협의 필요'],['지불조건','협의 필요']].forEach(([l,v],i)=>{put('B'+(i+6)+':C'+(i+6),l,fog);put('D'+(i+6)+':G'+(i+6),v||'확인 필요',white,'left')});
 ['공급자','대표자','사업자등록번호','소재지','전화','팩스','계좌'].forEach((l,i)=>{put('H'+(4+i),l,fog,'center',10);put('I'+(4+i)+':J'+(4+i),[company.legalName,null,company.businessNumber,company.headquartersRegion][i]||'확인 필요')});
 put('B11:C11','견적 금액',navy);put('D11:G11',formula('IF(ISNUMBER(J11),J11,"미산정")',q.final),fog,'center',14,true,'[DBNum4]"금 "[$-412]General" 원정"');
 put('H11:I11','할인 적용 후 (원)',navy);put('J11',formula('IF(ISNUMBER(H30),H30,"미산정")',q.final),fog,'right',13,true,money);
 put('B12:J12','내부 검토용     /     파란색 입력란 수정 가능     /     단위 원',white,'right',11);
 ['NO','구분','품명','인원','M/M','시간','단가','금액','비고'].forEach((l,i)=>put('BCDEFGHIJ'[i]+13,l,navy,'center',11,true));
 const edit='E7F5FF';
 q.rows.forEach((r,i)=>{
  const n=14+i,col=r.hourly?'G':'F',keys='E'+n+','+col+n+',H'+n;
  put('B'+n,i+1);put('C'+n,i<7?'개발비':i===7?'경비':'전문가비',fog,'center',11);
  put('D'+n,r.label+' · '+['기획 및 진척 관리','교안·화면 디자인','강의 및 시연 녹화','영상 편집 및 자막','도식 및 애니메이션','교정 및 재생 시험','자료 이용권','스튜디오 및 촬영 장비','원고 작성 및 감수'][i],white,'left',11);
  put('E'+n,r.people,edit);put((r.hourly?'F':'G')+n,null);put(col+n,r.units,edit);put('H'+n,r.unitPrice,edit,'right',11,false,money);
  put('I'+n,formula('IF(COUNT('+keys+')=3,ROUND('+keys.replaceAll(',','*')+',0),"")',r.amount),white,'right',11,true,money);put('J'+n,r.hourly?'시간 기준':'월 기준');
 });
 put('B23:G23','부가세율 (%)',fog);put('H23',q.tax,edit);put('I23:J23','공급가 기준',fog);
 put('B24:G24','총액 할인 (원)',fog);put('H24',q.discount,edit,'right',11,false,money);put('I24:J24','부가세 계산 후',fog);
 put('B25:J26','산정 근거    '+q.source+'   /   영상 '+(q.hours?.toFixed(2)||'미확인')+'시간',white,'left');
 [['공급가액','IF(COUNT(I14:I22)=9,SUM(I14:I22),"미산정")',q.supply],['부가가치세','IF(ISNUMBER(H27),ROUND(H27*H23/100,0),"미산정")',q.vat],['총계','IF(ISNUMBER(H27),SUM(H27:H28),"미산정")',q.gross],['최종 견적액','IF(AND(ISNUMBER(H29),H29>=H24,H24>=0),H29-H24,"확인 필요")',q.final]].forEach(([l,f,v],i)=>{
  const n=i+27;put('B'+n+':G'+n,l,i===3?navy:fog,'center',13,true);put('H'+n+':J'+n,formula(f,v),i===3?navy:white,'right',14,true,money);
 });
 put('B32:J33','산출 기준   |   인원 × 투입량(M/M 또는 시간) × 단가. 자동 환산 시 월 투입량은 참고 견적의 50% 이상으로 계산하며 시간 항목은 영상 분량에 비례합니다.',fog,'left',12);
 put('B34:J35','확인 사항   |   전문가 참여 범위, 촬영 일수, 권리 비용, 세금 및 공급자 정보를 대조한 후 견적을 확정합니다. 본 금액은 전자투찰에 반영되지 않습니다.',fog,'left',12);
 put('B37:J38',company.legalName||'공급자 확인 필요',white,'center',18,true);
 for(const row of q.rows.keys()){
  for(const col of ['E',row<7?'F':'G','H']){
   sheet.getCell(col+(14+row)).dataValidation={type:col==='F'||col==='G'?'decimal':'whole',operator:'greaterThanOrEqual',formulae:[0],showErrorMessage:true,error:'0 이상을 입력하세요.'};
  }
 }
 sheet.getCell('H23').dataValidation={type:'list',formulae:['"0,10"'],showErrorMessage:true};
 return new Uint8Array(await book.xlsx.writeBuffer());
}
