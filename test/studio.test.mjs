import test from 'node:test';
import assert from 'node:assert/strict';
import Excel from 'exceljs';
import {estimate,requirements} from '../lib/studio.mjs';
import {quotation,deck} from '../lib/office.mjs';
import {unzipSync} from 'fflate';
test('영상 분량과 세액, 할인, 미산정 및 초과',async()=>{
 const spec=requirements([{name:'제안요청서',text:'총 12차시 차시당 25분'}]);
 assert.equal(spec.totalMinutes,300);
 const cfg={baseHours:20,source:'test',rows:Array(9).fill({people:1,units:4,unitPrice:1000})};
 const quote=estimate(spec,cfg,{discount:400});
 assert.equal(quote.final,17200);
 assert.equal(estimate({},cfg).final,null);
 assert.equal(estimate(spec,cfg,{discount:18000}).final,null);
 assert.equal(estimate(spec,cfg,{tax:'0'}).final,16000);
 const b=new Excel.Workbook();
 await b.xlsx.load(await quotation({spec,quote,title:'시험',org:'시험'},{}));
 assert.equal(b.worksheets[0].getCell('H30').result,17200);
 assert.match(b.worksheets[0].getCell('I22').formula,/G22/);
});
test('발표본 익명 처리',async()=>{
 const data=await deck({studio:{spec:{},title:'테스트사',org:'기관'},quantitative:[[],[],[]],qualitative:[[],['절차','검사','산출물'],[]],total:0},{scores:[],tasks:[]},{legalName:'테스트사',staff:[]},true);
 const xml=Buffer.from(unzipSync(data)['ppt/slides/slide1.xml']).toString();
 assert.ok(!xml.includes('테스트사')&&xml.includes('[비공개]'));
});
test('교육 제안서 실습·시안·검수 자료 및 쪽수',async()=>{
 const spec={lessons:20,duration:25,areas:['생성형 AI','데이터 분석·AI','바이브코딩','업무 자동화','시뮬레이션·디지털 트윈']};
 const model={studio:{spec,title:'교육 콘텐츠',org:'기관'},quantitative:[[],[],[]],total:100,limit:20};
 const read=async()=>unzipSync(await deck(model,{scores:[],tasks:[]},{legalName:'회사',staff:[]},false));
 const doc=await read();
 for(const [n,s] of [[7,'기준일 오류'],[14,'3.00%'],[16,'교과 연계'],[18,'개발 공정'],[20,'교안 및 강의 화면 시안']])
  assert.ok(Buffer.from(doc['ppt/slides/slide'+n+'.xml']).toString().includes(s));
 model.limit=19;
 assert.ok(!(await read())['ppt/slides/slide20.xml']);
});
