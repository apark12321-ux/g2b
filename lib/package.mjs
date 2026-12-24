import {educational} from './lesson.mjs';
import {deck,quotation} from './office.mjs';
import {Document,Packer,Paragraph,TextRun,Footer,PageNumber} from 'docx';
import pptxgen from 'pptxgenjs';
import {zipSync,unzipSync,strFromU8,strToU8} from 'fflate';
import {mask} from './proposal.mjs';
const safe=s=>String(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'');
async function word(title,sections){
 const p=(s,size=23,color='23344E',bold=false)=>new Paragraph({keepNext:bold,spacing:{before:bold?200:40,after:125,line:360},children:[new TextRun({text:safe(s),size,color,bold,font:'맑은 고딕'})]});
 const children=[p('내부 검토용  /  초안',19,'2F6BFF',true),p(title,40,'112548',true)];
 for(const [heading,...lines] of sections)children.push(p(heading,28,'2458CD',true),...(lines.length?lines:['[확인 필요]']).map(s=>p(s)));
 const doc=new Document({creator:'',title,sections:[{properties:{page:{margin:{top:1050,bottom:1050,left:1150,right:1150}}},footers:{default:new Footer({children:[new Paragraph({children:[new TextRun({children:['검토용    ',PageNumber.CURRENT,' / ',PageNumber.TOTAL_PAGES]})]})]})},children}]});
 return new Uint8Array(await Packer.toBuffer(doc));
}
async function presentation(sections){
 const deck=new pptxgen();deck.layout='LAYOUT_WIDE';deck.author='';deck.company='';deck.title='기술 제안 발표';
 const slides=sections.flatMap(([title,...lines])=>{
  if(title!=='과업 수량 및 인수 기준')return [[title,...lines]];
  const groups=[];for(let i=0;i<lines.length;i+=4)groups.push([title+' · '+(i/4+1),...lines.slice(i,i+4)]);
  return groups;
 });
 for(const [i,[heading,...lines]] of slides.entries()){
  const slide=deck.addSlide();slide.background={color:i?'F4F6FB':'112548'};
  const put=(text,y,h,size,color,bold=false)=>slide.addText(safe(text),{x:.85,y,w:11.6,h,margin:0,fontFace:'맑은 고딕',fontSize:size,color,bold,fit:'shrink',valign:'middle'});
  put('기술 제안   /   검토용                                             '+String(i+1).padStart(2,'0'),.5,.45,16,i?'2458CD':'69EBC6',true);
  put(i?heading:lines[0],1.15,1.45,32,i?'112548':'FFFFFF',true);
  const body=i?lines:lines.slice(1,4);
  put(body.join('\n\n'),2.85,3.85,19,i?'273751':'D9E5FF');
 }
 return new Uint8Array(await deck.write({outputType:'nodebuffer'}));
}
function cleanEvaluation(bytes,company){
 const xml=unzipSync(bytes);
 for(const [name,raw] of Object.entries(xml)){
  if(!/^(word\/(document|header\d+|footer\d+)|ppt\/slides\/slide\d+|docProps\/core)\.xml$/.test(name))continue;
  const s=strFromU8(raw).replace(/<[^>]*>/g,'').replaceAll('&amp;','&');
  if(mask(s,company)!==s.normalize('NFKC'))return false;
 }
 return true;
}
export async function draftFiles(model,company,r){
 return {ppt:await deck(model,r,company,false),doc:await word('정성제안서',model.qualitative)};
}
export async function pack(model,company,r,forms=[],final){
 const files={...model.proofFiles},warnings=[...model.problems];
 for(const [key,name] of [['report','01_공고·배점분석'],['registration','02_참가등록'],['quantitative','03_정량제안서'],['qualitative','04_정성제안서'],['pricing','05_가격제안서'],['anonymous','06_익명평가본']]){
  const bytes=key==='qualitative'&&final?final.doc:await word(name.slice(3),model[key]);
  if(key==='anonymous'&&!cleanEvaluation(bytes,company))warnings.push('익명 평가본 식별 정보 감지 · 파일 제외');
  else files[name+'.docx']=bytes;
 }
 const slides=model.studio?await deck(model,r,company,true):await presentation(model.anonymous);
 if(model.studio){
  const doc=final?.ppt||await deck(model,r,company,false);
  const count=Object.keys(unzipSync(doc)).filter(x=>/^ppt\/slides\/slide\d+\.xml$/.test(x)).length;
  files['09_기술제안서.pptx']=doc;
  if(educational(model))files['11_신규교안시안.pptx']=await deck(model,r,company,false,true);
  files['10_견적서.xlsx']=await quotation(model.studio,company);
  warnings.push('기술제안서 '+count+'쪽 · '+(model.limit?(count>model.limit?'제한 초과':'제한 이내'):'쪽수 제한 확인 필요')+' · 실명본 제출 허용 여부 확인','견적서 공급자 정보와 단가 및 할인 근거 확인');
 }
 if(cleanEvaluation(slides,company))files['07_발표자료.pptx']=slides;
 else warnings.push('발표자료 식별 정보 감지 · 파일 제외');
 const manual=['기재 사항과 증빙 원본 대조','제안서 및 발표본 익명화 육안 확인','워드에서 실제 쪽 수와 표지 포함 기준 확인','발주기관 지정 서식과 서명·날인 확인','전자투찰 입력액 최종 대조 및 직접 제출'];
 for(const [i,ref] of r.forms.entries()){
  const line=ref.quote;
  if(/증명|등록증|확인서|등본|사본/.test(line)){warnings.push('원본 증빙 필요 · '+line);continue;}
  const form=line.match(/[\w가-힣]*(?:신청서|서약서|각서|동의서|확약서|위임장|사용인감계|내역서|제안서)/)?.[0];
  if(!form||/제안서$/.test(form)){warnings.push('지정 서식 대조 필요 · '+line);continue;}
  const blocks=[...model.registration.slice(0,1),['지정 양식 기재 사항',line,'원문 조항  [확인 필요]','위임·동의·서명  [본인 확인 필요]']];
  blocks[0]=[form,...blocks[0].slice(1,-2)];
  files['서식/'+(i+1)+'_'+form+'.docx']=await word(form,blocks);
  warnings.push('서식 초안 · 원문 조항 및 서명 확인 · '+form);
 }
 for(const [i,filled] of forms.entries()){
  files['지정서식/'+(i+1)+'.docx']=filled.bytes;
  if(filled.unfilled)warnings.push('지정서식 '+(i+1)+' · 미입력 필드 확인');
 }
 const audit=[['공고 및 작성 경로',model.report[0][2],model.report.find(a=>a[0]==='작성 경로')?.[1]||'규칙 기반','상위 배점 합계 '+model.total+'점'],['자동 검수 결과',...warnings],['정성제안서 분량','예상 '+model.estimate+'쪽 · 제한 '+(model.limit??'미확인')+' · 편집 후 재확인'],['제출 파일 목록',...Object.keys(files)],['담당자 점검 항목',...manual.map(t=>'□ '+t)],['요청 서식·증빙',...model.refs.forms.map(t=>'□ '+t)]];
 if(model.reviewLog){
  audit.splice(1,0,model.reviewLog);
  files['검수이력.json']=strToU8(JSON.stringify(model.quality,null,2));
 }
 files['08_검수표.docx']=await word('검수표',audit);
 files['검수결과.txt']=strToU8('\uFEFF'+audit.map(a=>a.join('\r\n')).join('\r\n\r\n'));
 return zipSync(files,{level:5});
}
export function fillForm(bytes,fields){
 let size=0;
 const files=unzipSync(bytes,{filter:f=>{
  size+=f.originalSize;
  if(size>12000000||f.name.includes('..')||/vbaProject|oleObject|embeddings|activeX/i.test(f.name))throw Error('unsafe');
  return true;
 }});
 if(!files['word/document.xml'])throw Error('invalid');
 let count=0,missing=false;
 for(const name of Object.keys(files)){
  if(name.endsWith('.rels')&&/TargetMode\s*=\s*["']External/i.test(strFromU8(files[name])))throw Error('external');
  if(!/^word\/(document|header\d+|footer\d+)\.xml$/.test(name))continue;
  const xml=strFromU8(files[name]).replace(/\{\{([^{}<>]+)\}\}/g,(token,key)=>{
   if(!Object.hasOwn(fields,key)||!fields[key]){missing=true;return token;}
   count++;return safe(fields[key]).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
  });
  if(xml.replace(/<[^>]+>/g,'').includes('{{'))missing=true;
  files[name]=strToU8(xml);
 }
 return {bytes:zipSync(files),unfilled:missing||!count};
}
