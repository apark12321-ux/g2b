import test from 'node:test';
import assert from 'node:assert/strict';
import {match,calendar,emptyPerson,initialCard,person} from '../lib/workspace.mjs';
const b={title:'온라인 영상 제작',key:'001',org:'시험대학교',price:30000000,close_at:'2026-12-01T16:00:00Z',matched_rules:['kind:servc']};
test('담당자별 기관·키워드·예산·분류 조건',()=>{
 const p={...emptyPerson(),name:'점검',include:['영상제작'],min:30000000,kind:'servc',orgs:['시험대']};
 assert.ok(person.safeParse(p).success);assert.ok(match(b,p));assert.ok(!match({...b,price:null},p));
 assert.ok(!match(b,{...p,exclude:['온라인']}));assert.ok(!match(b,{...p,kind:'thng'}));
});
test('마감 일정 한국 날짜와 ICS 시간 및 개행 처리',()=>{
 assert.equal(initialCard(b).due,'2026-12-02');
 const s=calendar([{...b,title:'가\nBEGIN:VEVENT'}]);
 assert.match(s,/DTSTART:20261201T160000Z/);assert.equal(s.split('\r\nBEGIN:VEVENT').length,2);
});