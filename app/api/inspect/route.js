import {getDocumentProxy,extractText} from 'unpdf';
import {getKnowledgeCompany} from '@/lib/company-store';
import {mask} from '@/lib/proposal.mjs';
export const maxDuration=60;
export async function POST(req){
 try{
  const data=await req.formData();
  const file=data.get('pdf'),limit=Number(data.get('limit'));
  if(!file?.size||file.size>4100000||!Number.isInteger(limit)||limit<1||limit>999)return Response.json({error:'PDF 4MB 이하, 쪽 수 1~999 입력 필요'},{status:400});
  const {profile}=await getKnowledgeCompany();
  const pdf=await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
  const pages=pdf.numPages,issues=[];
  if(pages>limit)issues.push('분량 제한 초과');
  if(pages>500)issues.push('500쪽 초과 · 본문 검사 생략');
  else{
   const {text}=await extractText(pdf,{mergePages:false});
   text.forEach((s,i)=>{
    if(s.replace(/\s/g,'').length<10)issues.push((i+1)+'쪽 · 텍스트 부족, 이미지 확인');
    if(mask(s,profile)!==s.normalize('NFKC'))issues.push((i+1)+'쪽 · 식별 정보 의심');
    if(/\{\{|\[확인 필요\]|미입력|작성 필요/.test(s))issues.push((i+1)+'쪽 · 미작성 필드');
   });
  }
  return Response.json({pages,issues});
 }catch{return Response.json({error:'PDF 판독 오류 또는 회사 자료 조회 실패'},{status:422});}
}
