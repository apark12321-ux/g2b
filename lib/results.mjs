const digits=s=>String(s||'').replace(/\D/g,'');
const numeric=s=>s==null||String(s).trim()===''||!Number.isFinite(Number(String(s).replaceAll(',','')))?null:Number(String(s).replaceAll(',',''));
export const kindMap={servc:'Servc',thng:'Thng',cnstwk:'Cnstwk',frgcpt:'Frgcpt'};
export function shapeRank(x,number){
 const id=digits(x.prcbdrBizno);
 return {rank:numeric(x.opengRank),company:x.prcbdrNm||null,amount:numeric(x.bidprcAmt),rate:numeric(x.bidprcrt),note:x.rmrk||null,own:id.length===10&&id===digits(number),round:x.rbidNo||'000'};
}
export function shapeAward(x){
 return {key:x.bidNtceNo+'-'+(x.bidNtceOrd||'000'),title:x.bidNtceNm,org:x.dminsttNm||x.ntceInsttNm,round:x.rbidNo||'000',date:x.fnlSucsfDate||x.opengDt,winner:x.bidwinnrNm||null,amount:numeric(x.sucsfbidAmt),rate:numeric(x.sucsfbidRate),count:numeric(x.prtcptCnum),status:x.progrsDivCdNm||x.opengRsltDivNm||null};
}
export function market(rows){
 const map=new Map();
 for(const row of rows){
  if(!row.winner)continue;
  const info=map.get(row.winner)||{name:row.winner,wins:0,sum:0,known:0};
  info.wins++;
  if(row.amount!==null){info.sum+=row.amount;info.known++;}
  map.set(row.winner,info);
 }
 return [...map.values()].sort((a,b)=>b.wins-a.wins||b.sum-a.sum);
}
export function readResult(body){
 const code=body?.response?.header?.resultCode;
 if(!['00','0000','0'].includes(String(code)))throw Error('공공데이터 응답 오류');
 const data=body.response.body,rows=data?.items;
 return {rows:Array.isArray(rows)?rows:rows?.item?[].concat(rows.item):[],total:Number(data?.totalCount||0)};
}
