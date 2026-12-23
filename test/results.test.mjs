import test from 'node:test';
import assert from 'node:assert/strict';
import {shapeRank,shapeAward,market,readResult} from '../lib/results.mjs';
import {extractRubric} from '../lib/rubric.mjs';
test('기술·가격 비중과 세부 평가점수 분리',()=>{
 const r=extractRubric([{name:'예시',text:'평가항목\n- 기술평가 비중 : 100분의 90\n- 가격평가 비중 : 100분의 10\n기술능력평가 90\n계획 15점\n인력 5점\n총 점 20\nHTML 5 CSS 2.1'}]);
 assert.deepEqual(r.scores.map(s=>s.points),[90,10]);assert.deepEqual(r.details.map(s=>s.points),[15,5]);
});
test('개찰 순위와 낙찰 금액 분리 및 미공개 보존',()=>{
 const rank=shapeRank({prcbdrNm:'가',prcbdrBizno:'1234567890',opengRank:'1',bidprcAmt:'1,200'},'123-45-67890');
 assert.ok(rank.own);assert.equal(rank.amount,1200);assert.equal(rank.rate,null);
 const award=shapeAward({bidwinnrNm:'가',sucsfbidAmt:'400'});
 assert.equal(market([award,award])[0].sum,800);
 assert.equal(shapeRank({},'').own,false);
 assert.throws(()=>readResult({response:{header:{resultCode:'30'}}}));
 assert.equal(readResult({response:{header:{resultCode:'00'},body:{items:{item:{}}}}}).rows.length,1);
});
