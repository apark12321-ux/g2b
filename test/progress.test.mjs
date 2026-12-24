import test from 'node:test';
import assert from 'node:assert/strict';
import {status,checks,summarize} from '../lib/progress.mjs';
const b={analysis:{review:{}}};
const run=summarize({quality:{ai:'완료',second:'AI 및 규칙 대조',audit:[{}],fixed:1}},'AI',true);
const check={id:run.id,done:checks.map((_,i)=>i)};
test('점검표와 검수 결과는 동일한 제출 파일에만 적용',()=>{
 assert.equal(status(b,{run,check}).ok[4],true);
 for(const change of [{zip:false},{id:'new'},{open:1},{problems:1},{ai:'미완료'},{second:'미완료'}])
  assert.equal(status(b,{run:{...run,...change},check}).ok[4],false);
 assert.deepEqual(status(b,{run:{...run,id:'new'},check}).done,[]);
});
test('공시 없음 및 일부 응답 구분',()=>{
 assert.equal(status(b,{result:{awards:0}}).ok[5],false);
 assert.equal(status(b,{result:{openings:1,partial:true}}).ok[5],false);
 assert.equal(status(b,{result:{openings:1}}).labels[5],'개찰 공시');
 assert.equal(status(b,{result:{awards:1}}).labels[5],'낙찰 공시');
});