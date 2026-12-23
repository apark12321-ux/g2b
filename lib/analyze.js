import {extractRubric} from "./rubric.mjs";
import { db } from "./supabase";
import { findRegionLimit, judge, getCompany, excludeMemo } from "./screen";
// 제안요청서와 같은 역할의 문서 이름 (사업안내서·과업지시서·제안안내서 등)
export const RFP_NAME = /제안\s*요청|사업\s*안내서|사업\s*설명서|제안\s*안내서|과업\s*(?:지시|내용)서/;
import { FRESH_START } from "./fresh";
import { fetchFile } from "./fetchfile";
import { hwpText, zippedXmlText, kindOf } from "./doctext";
import { unzipSync } from "fflate";
import * as XLSX from "xlsx";
import { parseCostSheet } from "./costsheet";
import { findCostItems } from "./cost-items";
import { findPayment } from "./payment";
import { buildChecklist } from "./checklist";
import { buildFacts } from "./facts";
import { workMix, prepayLevel } from "./work-mix";
import { jointReview } from "./joint";
import { recordReq } from "./record";
import { pdfText } from "./pdftext";
import { basicExtract } from "./basic-extract";
import { refreshFiles } from "./refresh-files";
import { fillGaps } from "./fill-gaps";
import { fetchBidByNo, fetchRfpFiles, mergeRfp, kindOfBid, KIND_LABEL, parseKst } from "./g2b";
import { riskReview } from "./risk";
import { notifyBid } from "./notify";
import { getSettings } from "./keywords";
import { callGemini, callClaude } from "./ai";
import { keyReview, factsFromReview, gateFromReview, recordFromReview } from "./key-review";

const MAX_FILES = 12;
// 다시 시도하면 읽힐 수 있는 실패 (스캔 이미지·지원 안 하는 형식은 다시 해도 같으므로 제외)
const RETRY_READ = /(받기 실패|읽기 실패|시간 초과|읽기 오류)/;
const MAX_FILE_BYTES = 15 * 1024 * 1024;
const MAX_TEXT = 400000;
const MAX_PDF_BYTES = 20 * 1024 * 1024;


/** 첨부파일을 받아 AI에게 넘길 자료로 만든다 */
export async function collectMaterials(files, deadline = Date.now() + 150000) {
  const texts = [];
  const pdfs = [];
  const pdfTexts = []; // AI 없이 뽑을 때 사용
  const skipped = [];
  const status = []; // 파일별 읽기 결과 (화면에 표시)
  let pdfBytes = 0;

  // 공고문·제안요청서·과업지시서를 먼저 읽도록 정렬
  const score = (f) => (f.rfp || RFP_NAME.test(f.name) ? -1 : /과업|지시|규격|명세|산출|내역|원가/.test(f.name) ? 0 : /공고/.test(f.name) ? 1 : /설명|안내|요약/.test(f.name) ? 2 : 3);
  const list = [...files].sort((a, b) => score(a) - score(b)).slice(0, MAX_FILES);

  // 파일 1개(또는 압축 안의 파일)를 읽어 글자로
  async function readOne(name, buf) {
    const kind = kindOf(name, buf);
    if (kind === "pdf") {
      let t = "";
      try { t = await pdfText(buf); } catch {}
      if (pdfBytes + buf.length <= MAX_PDF_BYTES) { pdfBytes += buf.length; pdfs.push({ name, data: buf.toString("base64") }); }
      if (t && t.replace(/\s/g, "").length > 50) { pdfTexts.push({ name, text: t }); return ["읽음", t.length]; }
      return ["스캔 이미지(글자 없음)", 0];
    }
    if (kind === "hwp") { const t = hwpText(buf); texts.push({ name, text: t }); return [t ? "읽음" : "글자 없음", t.length]; }
    if (kind === "hwpx" || kind === "docx") { const t = zippedXmlText(buf, kind); texts.push({ name, text: t }); return [t ? "읽음" : "글자 없음", t.length]; }
    if (kind === "txt") { const t = buf.toString("utf8"); texts.push({ name, text: t }); return ["읽음", t.length]; }
    if (kind === "xlsx" || kind === "xls") {
      // 엑셀(산출내역서·과업내역서): 행마다 칸을 탭으로 이어 글자로
      const wb = XLSX.read(buf, { type: "buffer" });
      const t = wb.SheetNames.map((n) => XLSX.utils.sheet_to_csv(wb.Sheets[n], { FS: "\t", blankrows: false })).join("\n");
      texts.push({ name, text: t });
      return [t ? "읽음" : "글자 없음", t.length];
    }
    if (kind === "zip") {
      // 압축 파일 안의 문서도 읽음
      let size=0;
      const inner = unzipSync(new Uint8Array(buf),{filter:f=>{if((size+=f.originalSize)>48000000)throw Error('size');return /\.(pdf|hwpx?|docx|txt|xlsx?)$/i.test(f.name);}});
      let n = 0, chars = 0;
      for (const [iname, data] of Object.entries(inner)) {
        if (!/\.(pdf|hwpx?|docx|txt|xlsx?)$/i.test(iname) || n >= 6) continue;
        const r = await readOne(`${name} › ${iname.split("/").pop()}`, Buffer.from(data));
        if (r[0] === "읽음") { n++; chars += r[1]; }
      }
      return [n ? `압축 안 ${n}개 읽음` : "압축 안에 읽을 문서 없음", chars];
    }
    return ["지원하지 않는 형식", 0];
  }

  for (const f of list) {
    if (Date.now() > deadline) { status.push({ name: f.name, status: "시간 초과로 건너뜀" }); continue; }
    try {
      const res = Buffer.isBuffer(f.localBuffer)?new Response(f.localBuffer):await fetchFile(f.url);
      if (!res) { skipped.push(`${f.name}(받기 실패)`); status.push({ name: f.name, status: "받기 실패" }); continue; }
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > MAX_FILE_BYTES) { skipped.push(`${f.name}(용량 초과)`); status.push({ name: f.name, status: "용량 초과" }); continue; }
      const [st, chars] = await readOne(f.name, buf);
      status.push({ name: f.name, status: st, chars });
      if (!/읽음/.test(st)) skipped.push(`${f.name}(${st})`);
    } catch {
      skipped.push(`${f.name}(읽기 실패)`);
      status.push({ name: f.name, status: "읽기 실패" });
    }
  }
  if (files.length > MAX_FILES) status.push({ name: `그 외 ${files.length - MAX_FILES}개`, status: "읽지 않음(개수 제한)" });

  // 글자 수 제한
  let budget = MAX_TEXT;
  for (const t of texts) {
    if(t.text.length>budget)status.push({name:t.name,status:"본문 일부 생략"});
    t.text = t.text.slice(0, Math.max(0, budget));
    budget -= t.text.length;
  }
  return { texts: texts.filter((t) => t.text), pdfs, pdfTexts, skipped, status };
}

const PROMPT = (bid, texts, skipped) => `당신은 공공 입찰 분석가입니다. 아래 나라장터 ${KIND_LABEL[kindOfBid(bid)] || "용역"} 입찰공고와 첨부 문서를 읽고, 입찰 참여 여부를 판단하는 실무자를 위해 한국어로 분석하세요.
업종을 미리 가정하지 마세요. 청소·경비·시설관리·공사·물품 납품·연구·시스템·행사·교육·콘텐츠 등 무엇이든 이 문서가 요구하는 일 그대로 분석합니다.

[공고 정보]
공고명: ${bid.title}
공고기관: ${bid.org || "-"} / 수요기관: ${bid.demand_org || "-"}
추정가격: ${bid.price ? bid.price.toLocaleString("ko-KR") + "원" : "미공개"}
입찰마감: ${bid.close_at || "-"}
${skipped.length ? `읽지 못한 첨부: ${skipped.join(", ")}` : ""}

${texts.map((t) => `[첨부: ${t.name}]\n${t.text}`).join("\n\n")}

리스크는 계약 일반조건(무상 수정, 업종 등록, 지체상금, 하자보수 등 공공계약에 늘 붙는 조항)은 빼고, 이 사업만의 실질적 위험을 찾으세요: 예산 대비 과업량, 실제 필요 인력과 기간의 부담, 자재·장비·출장·외주 등 숨은 비용, 발주처 요구 수준(품질·검수 횟수), 지역 제한, 실적 요건, 현장설명회 의무, 하도급 금지, 상주, 가격 경쟁 비중 등.
과업 구성(work_mix)과 원가(labor_plan·expenses)는 반드시 문서에 적힌 수량·면적·횟수·인원·기간·금액을 근거로 계산하고, 근거를 basis·why에 숫자와 함께 적으세요. 문서에 근거가 전혀 없으면 빈 배열로 두세요.
[문체] 화면에 그대로 표시되므로 모든 값은 명사형 개조식으로 씁니다(예: "공동수급 불허 · 단독 수행 필요", "기술 90 : 가격 10"). "~합니다·~입니다·~요" 같은 서술형·구어체 종결, "~하는 ~", "~할 수 있는" 같은 군더더기 수식, 감탄·추임새는 쓰지 않습니다. 한자어 표준 용어, 짧고 정확하게.
다음 JSON 형식으로만 답하세요. 설명이나 코드블록 표시는 붙이지 마세요. 문서에 없는 내용은 추측하지 말고 "문서에 없음"이라고 쓰세요.
{
  "summary": "이 사업에서 실제로 무엇을 만들거나 하는지 1문장 (예: 청사 3개동 연면적 12,000㎡ 미화·방역을 12개월 수행)",
  "tasks": ["실제로 해야 하는 일을 짧고 구체적으로, 중요한 순서대로 최대 6개"],
  "deliverables": ["최종 납품 결과물·수행 결과를 수량·규격과 함께 정확히 (예: 결과보고서 1식, 노트북 120대, 교육 30회)"],
  "work_mix": [{"part": "과업 구성 요소 (문서의 과업 이름 그대로, 짧게)", "pct": "전체 작업량 중 비중 0~100 숫자, 합계 100", "basis": "비중의 근거 — 문서의 수량·면적·횟수·인원·금액"}],
  "labor_plan": [{"role": "필요 인력 역할 (예: 현장책임자, 미화원, PM, 개발자)", "grade": "고급 | 중급 | 초급", "heads": "인원 숫자", "months": "투입 개월 숫자", "rate": "투입률 0~1 (상주·전일이면 1)", "monthly": "1인 월 인건비 원 숫자 (문서에 있으면 그 금액, 없으면 그 직종의 시장 임금·해당 노임단가 — 예: 미화원은 최저임금 수준, 엔지니어는 엔지니어링 노임단가)", "why": "근거 문장 (문서의 인력 요건·과업량)"}],
  "expenses": [{"item": "인건비 외 직접비 (자재·장비 임차·물품·외주·출장·인쇄·소모품 등)", "amount": "원 단위 숫자 (문서의 수량 × 일반 시장 단가로 보수적 추정)", "why": "산정 근거"}],
  "staff": [{"role": "필요 인력 역할", "detail": "인원·자격·경력 요건"}],
  "period": "사업 기간",
  "eligibility": ["참가 자격 요건 (업종 코드, 실적, 지역 제한 등)"],
  "evaluation": "낙찰자 결정 방식 (협상·적격심사, 기술:가격 비율 등)",
  "schedule": ["제안서 제출·설명회 등 주요 일정"],
  "presentation": ["제안 발표 관련 조건을 원문에 가깝게 빠짐없이: 발표자 자격(사업책임자·PM 직접 발표 여부, 대리 발표 허용 여부), 발표 시간, 질의응답 시간, 발표 일시·장소·방식(대면/비대면), 발표 자료 제한, 참석 인원 등. 문서에 없으면 빈 배열"],
  "cautions": ["놓치기 쉬운 유의사항"],
  "risks": [{"level": "높음 | 주의 | 참고", "item": "입찰·수행 리스크 이름", "detail": "근거 문장"}],
  "verdict": {"level": "입찰 검토 권장 | 조건 확인 후 입찰 | 무리한 입찰 주의", "reason": "판단 이유 1~2문장"},
  "checklist": ["입찰 전에 우리 회사가 확인해야 할 것"]
}`;

/** 공고 1건 분석 후 저장, 결과 반환 */
export async function analyzeBid(key, { force = false } = {}) {
  const supa = db();
  const { data: bid, error } = await supa.from("bids").select("*").eq("key", key).single();
  if (error) throw error;
  // 첨부 목록이 비어 있으면 먼저 나라장터에서 다시 받아 옴
  try {
    const patch = await refreshFiles(bid);
    if (patch) Object.assign(bid, patch);
  } catch {}
  // 제안요청서(별도 API)가 첨부에 없으면 가져와서 맨 앞에 붙임 — 가장 중요한 문서
  if (!String(key).startsWith("TEST-") && !(bid.files || []).some((f) => f.rfp)) {
    try {
      const rfps = await fetchRfpFiles(bid.bid_no, bid.bid_ord);
      if (rfps.length) {
        bid.files = mergeRfp(bid.files, rfps);
        await supa.from("bids").update({ files: bid.files }).eq("key", key);
        if (bid.analysis && !(bid.analysis.fileStatus || []).some((x) => /제안\s*요청/.test(x.name) && /읽음/.test(x.status))) force = true;
      }
    } catch {}
  }
  // 이미 분석됨 (예전 방식 분석은 다시 함)
  if (bid.analysis && bid.analysis.review && bid.analysis.fileStatus && (bid.analysis.ver || 0) >= ANALYSIS_VER && !force) return { ...bid.analysis, _files: bid.files };

  // 나라장터 공고 원본 (평가방식·일정·설명회 등) — 문서를 못 읽어도 채울 수 있음
  let meta = null;
  try { meta = await fetchBidByNo(bid.bid_no, bid.bid_ord, kindOfBid(bid)); } catch {}
  // 마감일이 비어 있던 공고: 나라장터 원본의 마감일(없으면 개찰일)로 채움
  if (!bid.close_at && meta) {
    const c = parseKst(meta.bidClseDt) || parseKst(meta.opengDt);
    if (c) { bid.close_at = c; await supa.from("bids").update({ close_at: c }).eq("key", key); }
  }

  let texts = [], pdfs = [], pdfTexts = [], skipped = [], status = [];
  try {
    ({ texts, pdfs, pdfTexts, skipped, status } = await collectMaterials(bid.files || []));
  } catch (e) {
    status = [{ name: "첨부 전체", status: "읽기 오류" }];
  }
  const prompt = PROMPT(bid, texts, skipped);

  let result = null;
  let aiError = "";
  // 핵심 검토 항목(원문 대조 검증)은 본 분석과 동시에 진행
  let krError = "";
  const krJob = keyReview([...texts, ...pdfTexts], bid).catch((e) => { krError = String(e.message || e).slice(0, 600); console.error("핵심 검토 항목 실패", key, krError); return null; });
  try {
    if (process.env.GEMINI_API_KEY) {
      result = await callGemini(pdfs, prompt);
      result.mode = "ai";
    } else if (process.env.ANTHROPIC_API_KEY) {
      result = await callClaude([
        ...pdfs.map((p) => ({
          type: "document",
          source: { type: "base64", media_type: "application/pdf", data: p.data },
          title: p.name,
        })),
        { type: "text", text: prompt },
      ]);
      result.mode = "ai";
    }
  } catch (e) {
    aiError = String(e.message || e); // 한도 초과 등 → 아래에서 규칙 추출로 대신함
    console.error("AI 분석 실패, 규칙 추출로 대체", key, aiError);
  }
  // AI 한도 초과·장애인데 이미 AI 분석이 있으면: 기존 리포트를 지키고 1시간 뒤 다시 시도
  if (!result && bid.analysis?.review && bid.analysis.mode === "ai") {
    await krJob;
    const keep = { ...bid.analysis, krRetry: { tries: (bid.analysis.krRetry?.tries || 0) + 1, at: new Date().toISOString() }, keyReviewError: aiError.slice(0, 300) };
    await supa.from("bids").update({ analysis: keep }).eq("key", key);
    return { ...keep, _files: bid.files };
  }
  if (!result) {
    try { result = basicExtract([...texts, ...pdfTexts], bid); } catch { result = { mode: "basic" }; }
  }
  const allText = [...texts, ...pdfTexts].map((t) => t.text).join("\n");
  fillGaps(result, bid, meta, allText); // 빈 항목은 공고 정보·공고명으로 채움 (발표자는 문서 전체에서)
  result.rubric = extractRubric([...texts,...pdfTexts], status.filter(x=>!x.status.includes("읽음")||x.status.includes("않음")).map(x=>x.name+" · "+x.status));
  result.sources = [...texts.map((t) => t.name), ...pdfTexts.map((p) => p.name)];
  result.skipped = skipped;
  result.fileStatus = status;
  // 첨부를 받지 못했거나(나라장터 일시 오류) 아직 올라오지 않았으면 읽을 때까지 10분마다 다시 시도
  const missed = status.filter((x) => RETRY_READ.test(x.status)).map((x) => x.name);
  const noFiles = !(bid.files || []).length;
  if (missed.length || noFiles) result.readRetry = { tries: (bid.analysis?.readRetry?.tries || 0) + 1, at: new Date().toISOString(), missed, noFiles };
  delete result.video_share; delete result.has_isd; delete result.has_video;
  const docText = [...texts, ...pdfTexts].map((t) => t.text).join("\n");
  try { result.costSheet = parseCostSheet(docText); } catch {}
  try { result.costItems = findCostItems(docText); } catch {}
  try { result.payment = findPayment(docText); } catch {}
  try { result.precheck = buildChecklist(docText, bid, result, meta || {}); } catch {}
  try {
    result.workMix = workMix(bid, result, docText);
    result.prepay = prepayLevel(result.payment);
    result.joint = jointReview(docText, bid, result);   // 공동수급 — 수급업체 관점
  } catch {}
  // 유사용역 실적 — 입찰 가능 여부를 가르는 조건이라 따로 자세히 뜯어본다
  try { result.record = recordReq([...texts, ...pdfTexts], bid); } catch {}
  try { result.facts = buildFacts([...texts, ...pdfTexts], bid, meta || {}, { costItems: result.costItems, payment: result.payment }); } catch {}
  // 검증을 통과한 핵심 검토 항목으로 공고 주요 내용·입찰 가능 여부·실적 판단을 교체
  let kr = await krJob;
  if (!kr) {
    result.keyReviewError = krError || "검증 통과 항목 없음";
    // 한도 초과·일시 장애로 못 했으면: 이전에 검증된 결과를 유지하고, 없으면 1시간 뒤 자동 재시도
    if (bid.analysis?.keyReview) kr = bid.analysis.keyReview;
    else if (krError) result.krRetry = { tries: (bid.analysis?.krRetry?.tries || 0) + 1, at: new Date().toISOString() };
  }
  if (kr) {
    result.keyReview = kr;
    try { result.facts = factsFromReview(kr, bid, meta || {}, result.facts || []); } catch (e) { console.error("주요 내용 구성 실패", e); }
    try { if (result.precheck) result.precheck.gate = gateFromReview(kr, result.precheck.gate); } catch {}
    try { result.record = recordFromReview(kr, result.record); } catch {}
    if (kr.evaluation?.method) result.evaluation = [kr.evaluation.method.value, kr.evaluation.techPrice && `기술:가격 ${kr.evaluation.techPrice.value}`, kr.evaluation.passLine?.value].filter(Boolean).join(" · ");
  }
  result.ver = ANALYSIS_VER; // 추출 방식 버전 (올리면 예전 분석은 다시 함)
  // 참가 가능 판정: 본사 소재지 등 지역 제한 (문서 원문 + 나라장터 참가가능지역)
  try {
    const company = await getCompany();
    const lines = [...texts, ...pdfTexts];
    const extra = [kr?.region?.quote, ...(result.eligibility || []), ...((result.precheck?.gate || []).filter((g) => g.id === "g-region").flatMap((g) => [g.detail, ...(g.evidence || [])]))].filter(Boolean).join("\n");
    const limit = findRegionLimit([...lines, { name: "분석 결과", text: extra }]);
    result.gate = judge({ apiRegions: bid.region ?? null, limit, company });
  } catch (e) { console.error("참가 가능 판정 실패", key, e); }
  // 리스크 점검: 규칙 점검 결과에 AI가 찾은 리스크를 합침
  let rv;
  try { rv = riskReview(bid, docText, result); }
  catch { rv = { verdict: { level: "조건 확인 후 입찰", tone: "warn", reason: "자동 점검 일부 실패" }, risks: [], unit: null, checklist: [] }; }
  const aiRisks = Array.isArray(result.risks) ? result.risks.filter((r) => r && r.item) : [];
  const merged = [...rv.risks];
  for (const r of aiRisks.filter((x) => !/직접\s*생산/.test(`${x.item} ${x.detail || ""}`))) if (!merged.some((m) => m.item === r.item)) merged.push({ level: r.level || "참고", item: r.item, detail: r.detail || "" });
  const order = { 높음: 0, 주의: 1, 참고: 2 };
  merged.sort((x, y) => (order[x.level] ?? 2) - (order[y.level] ?? 2));
  const tones = { "입찰 검토 권장": "good", "조건 확인 후 입찰": "warn", "무리한 입찰 주의": "bad" };
  // 둘 중 더 보수적인(위험한) 판단을 채택
  const aiV = result.verdict?.level && tones[result.verdict.level] ? { ...result.verdict, tone: tones[result.verdict.level] } : null;
  const rank = { good: 0, warn: 1, bad: 2 };
  result.review = {
    verdict: aiV && rank[aiV.tone] > rank[rv.verdict.tone] ? aiV : rv.verdict,
    risks: merged,
    unit: rv.unit,
    checklist: [...new Set([...(rv.checklist || []), ...((result.checklist || []).filter(Boolean))])],
  };
  delete result.risks; delete result.verdict; delete result.checklist;

  const { error: e2 } = await supa
    .from("bids")
    .update({ analysis: result, analyzed_at: new Date().toISOString() })
    .eq("key", key);
  if (e2) throw new Error(/analysis/.test(e2.message) ? "Supabase에 analysis 칸이 없습니다. 안내된 SQL을 먼저 실행하세요." : e2.message);
  // 참가 불가(지역 제한 불일치): 아직 손대지 않은 신규 공고는 자동으로 불참 처리하고 알림 생략
  if (result.gate && result.gate.ok === false) {
    if (bid.status === "new") await supa.from("bids").update({ status: "pass", memo: excludeMemo(result.gate) }).eq("key", key);
    return { ...result, _files: bid.files };
  }
  // 아직 알리지 못한 공고(첫 수집 등): 분석이 끝났으니 지금 알림 — 마감 전인 것만
  if (!String(key).startsWith("TEST-") && !(bid.notified_rule_ids || []).length && bid.close_at && new Date(bid.close_at) > new Date()) {
    try {
      const st = await getSettings();
      await notifyBid(bid, st.topic, {
        hits: bid.keywords || [],
        line: result.summary && result.summary !== "문서에 없음" ? String(result.summary).slice(0, 80) : "",
      });
      await supa.from("bids").update({ notified_rule_ids: [st.id] }).eq("key", key);
    } catch (e) {
      console.error("분석 후 알림 실패", key, e);
    }
  }
  return { ...result, _files: bid.files };
}

/** 아직 분석 안 된 진행 중 공고를 시간 안에서 몇 건 분석 */
export const ANALYSIS_VER = 22;

/** 분석이 없거나 예전 방식으로 된 공고를 다시 분석 (검토·참여 → 신규 순) */
export async function analyzePending(deadlineMs, limit = 3) {
  const { data, error } = await db()
    .from("bids")
    .select("key, status, analyzed_at, analysis->ver, analysis->readRetry, analysis->krRetry, analysis->mode")
    .gte("updated_at", FRESH_START)
    .in("status", ["review", "join", "new"])
    .or(`close_at.gt.${new Date().toISOString()},close_at.is.null`)
    .not("key", "like", "TEST-%")
    .limit(500);
  if (error || !data) return { done: 0, left: 0 };
  const order = { review: 0, join: 1, new: 2 };
  const now = Date.now();
  const stale = (b) => !(Number(b.ver) >= ANALYSIS_VER);
  // 첨부를 못 읽은 공고: 마지막 시도 후 9분이 지났으면 다시 (마감 전까지 계속)
  const retry = (b) => !stale(b) && (
    (b.readRetry && now - new Date(b.readRetry.at).getTime() > 9 * 60e3) ||
    // 핵심 검토 항목을 AI 한도·장애로 못 만든 공고: 1시간 간격, 최대 24회
    (b.krRetry && b.krRetry.tries < 24 && now - new Date(b.krRetry.at).getTime() > 60 * 60e3) ||
    // AI 장애로 규칙 추출만 된 검토·참여 공고: 2시간 간격으로 AI 분석 재시도
    (b.mode === "basic" && b.status !== "new" && b.analyzed_at && now - new Date(b.analyzed_at).getTime() > 2 * 3600e3));
  const todo = [
    ...data.filter(stale).sort((x, y) => (order[x.status] ?? 3) - (order[y.status] ?? 3)),
    ...data.filter(retry).sort((x, y) => (order[x.status] ?? 3) - (order[y.status] ?? 3) || (x.readRetry?.tries || 0) - (y.readRetry?.tries || 0)),
  ];
  let done = 0;
  for (const { key } of todo.slice(0, limit)) {
    // 한 건 분석에 수십 초가 걸리므로, 남은 시간이 넉넉할 때만 새로 시작한다
    if (Date.now() + 15_000 > deadlineMs) break;
    try { await analyzeBid(key, { force: true }); done++; } catch (e) { console.error("자동 분석 실패", key, e); }
  }
  return { done, left: Math.max(0, todo.length - done) };
}
