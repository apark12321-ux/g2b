import {z} from 'zod';
const text=z.string().trim().max(80);
export const stages=['관심','검토','참여','개찰','계약','수행','완료','보류'];
export const person=z.object({name:text.min(1),role:text,include:z.array(text.min(1)).max(100),exclude:z.array(text.min(1)).max(50),orgs:z.array(text.min(1)).max(50),kind:z.enum(['','servc','thng','cnstwk','frgcpt']),min:z.number().int().nonnegative().nullable(),max:z.number().int().nonnegative().nullable(),digest:z.boolean()}).strict().refine(x=>x.min===null||x.max===null||x.min<=x.max);
export const board=z.object({stage:z.enum(stages),owner:text,memo:z.string().max(2500),due:z.string().regex(/^(?:\d{4}-\d\d-\d\d)?$/),tasks:z.array(z.string().max(200)).max(40),done:z.array(z.number().int().min(0).max(39)).max(40)}).strict();
export const emptyPerson=()=>({name:'',role:'',include:[],exclude:[],orgs:[],min:null,max:null,kind:'',digest:false});
export const initialCard=b=>({stage:({review:'검토',join:'참여',pass:'보류'})[b.status]||'관심',owner:'',due:b.close_at?new Date(Date.parse(b.close_at)+32400000).toISOString().slice(0,10):'',memo:'',tasks:['공고 및 정정 사항 확인','참가자격·증빙 대조','제안서 및 가격 검수','개찰 결과 확인'],done:[]});
export const org=b=>b.demand_org||b.org||'기관 미확인';
export function match(b,p){
 const norm=x=>String(x||'').normalize('NFKC').replace(/\s/g,'').toLowerCase();
 const source=norm(b.title+' '+org(b));
 const kind=(b.matched_rules||[]).find(k=>k.startsWith('kind:'))?.slice(5)||'servc';
 return (!p.kind||p.kind===kind)&&(!p.include.length||p.include.some(x=>source.includes(norm(x))))&&!p.exclude.some(x=>source.includes(norm(x)))&&(!p.orgs.length||p.orgs.some(x=>norm(org(b)).includes(norm(x))))&&(p.min==null||b.price!=null&&b.price>=p.min)&&(p.max==null||b.price!=null&&b.price<=p.max);
}
export function calendar(rows){
 const escape=x=>String(x).replace(/\\/g,'\\\\').replace(/\r?\n/g,'\\n').replace(/[;,]/g,'\\$&');
 const when=x=>new Date(x).toISOString().replace(/[-:]/g,'').split('.')[0]+'Z';
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//G2B//Pick//KO',...rows.filter(x=>x.close_at).flatMap(x=>['BEGIN:VEVENT','UID:'+escape(x.key)+'@g2b','DTSTAMP:'+when(Date.now()),'DTSTART:'+when(x.close_at),'SUMMARY:'+escape('입찰 마감 · '+x.title),'END:VEVENT']),'END:VCALENDAR',''].join('\r\n');
}
