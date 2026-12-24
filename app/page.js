"use client";
import Overview from '@/components/Overview';
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "@/components/api";
import { at, dday, money, when } from "@/components/format";
import { winScore, reviewRisks, BOILERPLATE, verdictOf } from "@/lib/score";
import { cashNeed, normPayment } from "@/lib/payment";
import { workMix } from "@/lib/work-mix";
import { jointReview } from "@/lib/joint";
import { estimateCost, COST, LABOR, UNIT, costModel } from "@/lib/cost";
import { kindBuckets, kindBucketOf } from "@/lib/work-type";
import FindPanel from "@/components/FindPanel";
import BidPrice from "@/components/BidPrice";
import CompanyFit from '@/components/CompanyFit';

const TABS = [
  ["all", "전체"],
  ["new", "신규"],
  ["pass", "불참"],
];
const STAMPS = [
  ["review", "검토"],
  ["join", "참여"],
  ["pass", "불참"],
];

// 마감까지 5일 이내 남은 공고 (준비 기간 부족으로 패스)
const SKIP_DAYS = 5;
const soon = (b) => {
  if (!b.close_at) return false;
  const left = new Date(b.close_at).getTime() - Date.now();
  return left > 0 && left < SKIP_DAYS * 864e5; // 이미 마감된 공고는 '마감 지난 공고 숨기기'가 따로 처리
};

/** 실제로 일을 주는 곳: 조달청이 대행한 공고는 수요기관을 씀 */
const clientOf = (b) => {
  const org = String(b.org || "").trim(), dem = String(b.demand_org || "").trim();
  if (dem && (/조달청/.test(org) || !org)) return dem;
  return org || dem || "기관 미상";
};

/** 요소의 높이를 CSS 변수로 올려 둔다 — 고정(sticky) 영역이 서로 겹치지 않게 쌓기 위함 */
function useHeightVar(name) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const set = () => document.documentElement.style.setProperty(name, `${Math.round(el.getBoundingClientRect().height)}px`);
    set();
    let ro;
    if (typeof ResizeObserver !== "undefined") { ro = new ResizeObserver(set); ro.observe(el); }
    window.addEventListener("resize", set);
    return () => { if (ro) ro.disconnect(); window.removeEventListener("resize", set); document.documentElement.style.removeProperty(name); };
  }, [name]);
  return ref;
}

/**
 * 탭·분류를 바꾼 뒤 스크롤 위치 맞추기.
 * 이미 고정 줄이 붙을 만큼 내려와 있으면, 고정 줄이 막 붙는 위치로 되돌려 목록 첫 줄이 고정 줄 바로 아래에 오게 한다.
 * mark: 고정 줄 바로 앞에 둔 높이 0 표식, sel: 고정 줄
 */
function snapUnder(mark, sel) {
  requestAnimationFrame(() => requestAnimationFrame(() => {
    const m = typeof mark === "string" ? document.querySelector(mark) : mark;
    const st = document.querySelector(sel);
    if (!m || !st) return;
    const cs = getComputedStyle(st);
    const stickTop = parseFloat(cs.top) || 0, gap = parseFloat(cs.marginTop) || 0;
    const y = Math.round(m.getBoundingClientRect().top + window.scrollY + gap - stickTop);
    if (window.scrollY > y) window.scrollTo({ top: Math.max(0, y), behavior: "auto" });
  }));
}
const toTop = () => requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: "auto" }));

/** 검색·하위 분류 줄 — 높이를 --filters-h 로 올려, 공고로 이동할 때 이 줄 아래에 멈추게 한다 */
function StickyFilters({ children }) {
  const ref = useHeightVar("--filters-h");
  return <div ref={ref} className="filters">{children}</div>;
}

export default function Home() {
  const topRef = useHeightVar("--top-h");
  const [data, setData] = useState(null);
  const [loadErr, setLoadErr] = useState("");
  const [tab, setTab] = useState("new"); // "new" 또는 맨 아래 링크로 여는 "pass"
  const [section, setSection] = useState("schedule"); // schedule: 일정표, bids: 입찰 공고, review: 검토·분석, join: 참여
  const [orgPick, setOrgPick] = useState(""); // 검토·분석 하위 분류: 공고기관
  const [typePick, setTypePick] = useState("all"); // 하위 분류: 공고 성격(영상 제작·교수설계 등)
  const [trashOpen, setTrashOpen] = useState(false); // 휴지통 (불참 처리한 공고)
  const [refreshing, setRefreshing] = useState(false); // 기존 공고 분석 일괄 갱신
  const [rule, setRule] = useState("");
  const [q, setQ] = useState("");
  const [focus, setFocus] = useState(null);
  const [started, setStarted] = useState({}); // 분석 시작 시각
  // 키워드를 아직 하나도 등록하지 않았으면 '찾기'부터 보여 준다
  useEffect(() => {
    api("/api/keywords").then((k) => { if (!(k.include || []).length) setSection((cur) => (cur === "schedule" ? "find" : cur)); }).catch(() => {});
  }, []);
  useEffect(() => {
    const sp = new URLSearchParams(window.location.search);
    if (["find","bids","review","join","schedule"].includes(sp.get("section"))) setSection(sp.get("section"));
    if (sp.get("bid")) setFocus(sp.get("bid"));
    if (sp.get("report")) setFocus(sp.get("report")); // 예전 '리포트 크게 보기' 주소도 목록 화면에서 열기
  }, []);
  // 리포트 보기: 카테고리(검토·분석/참여)가 있는 화면에서 그 리포트로 이동
  const openReport = (key) => {
    const b = data?.bids?.find((x) => x.key === key);
    if (!b) return;
    setOrgPick(clientOf(b).replace(/\s*(산학협력단|산학협력단장|본부|사업단|센터)$/, "").trim());
    setSection(b.status === "join" ? "join" : b.status === "review" ? "review" : "bids");
    setFocus(key);
    setTimeout(() => document.getElementById(`bid-${key}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
  };
  const [collecting, setCollecting] = useState(false);
  const [toast, setToast] = useState(null);

  const say = (text, bad, undo, action) => {
    setToast({ text, bad, undo, action });
    clearTimeout(say.t);
    say.t = setTimeout(() => setToast(null), undo || action ? 8000 : 3500);
  };

  const load = useCallback(async () => {
    try {
      const d = await api("/api/bids");
      setData(d);
      setLoadErr("");
      return d;
    } catch (e) {
      setLoadErr(e.message);
      return null;
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 60_000);
    return () => clearInterval(t);
  }, [load]);

  const collect = async () => {
    setCollecting(true);
    try {
      const r = await api("/api/collect", { method: "POST" });
      if (r.failed) say(`새 공고 알림 ${r.failed}건 발송 실패 · 휴대폰 알림 채널 이름 확인 필요`, true);
      else if (r.sent) say(`새 관련 공고 ${r.sent}건 휴대폰 알림 발송`);
      else say(`공고 ${r.fetched}건 확인 · 새 관련 공고 없음`);
      await load();
    } catch (e) {
      say(e.message, true);
      await load();
    } finally {
      setCollecting(false);
    }
  };

  // 자동 수집(cron-job.org)이 멈춰도 화면이 열려 있으면 스스로 다시 받아온다 — 수집 경로 이중화
  const [healing, setHealing] = useState(false);
  const [healErr, setHealErr] = useState("");
  const healAt = useRef(0);    // 마지막 시도 시각 — 한 탭에서 5분에 한 번만
  const healBusy = useRef(false);
  useEffect(() => {
    if (!data || collecting || healBusy.current) return;
    const last = data.lastRun?.ran_at ? new Date(data.lastRun.ran_at).getTime() : 0;
    if (Date.now() - last <= 15 * 60_000) return; // 15분 안쪽이면 그냥 둔다
    if (Date.now() - healAt.current < 5 * 60_000) return;
    healAt.current = Date.now();
    healBusy.current = true;
    setHealing(true);
    (async () => {
      let err = "";
      try { await api("/api/collect", { method: "POST" }); }
      catch (e) { err = e.message; }
      // 응답이 늦어 끊겨도(504 등) 서버에서는 수집이 끝났을 수 있다.
      // 다시 불러와 '마지막 수집' 시각이 실제로 앞당겨졌는지로 판단한다.
      const fresh = await load();
      const ranAt = fresh?.lastRun?.ran_at ? new Date(fresh.lastRun.ran_at).getTime() : 0;
      setHealErr(ranAt > last ? "" : err);
      healBusy.current = false;
      setHealing(false);
    })();
  }, [data, collecting, load]);

  const setAnalysis = (key, res) => {
    const { _files, ...analysis } = res || {};
    setData((d) => ({
      ...d,
      bids: d.bids.map((b) => (b.key === key ? { ...b, analysis, ...(_files ? { files: _files } : {}) } : b)),
    }));
  };

  // 분석이 없는 진행 중 공고를 화면이 열려 있는 동안 하나씩 자동 분석
  const [working, setWorking] = useState(null);
  const [failed, setFailed] = useState({});
  const [tried, setTried] = useState({}); // 이번 접속에서 이미 확인한 공고
  const analyze = useCallback(async (key, force = false) => {
    setWorking(key);
    setStarted((t) => ({ ...t, [key]: Date.now() }));
    setTried((t) => ({ ...t, [key]: true }));
    setFailed((f) => { const n = { ...f }; delete n[key]; return n; });
    try {
      const t0 = Date.now();
      const a = await api("/api/analyze", { method: "POST", body: JSON.stringify({ key, force }) });
      setAnalysis(key, a);
      if (Date.now() - t0 > 15000) analyze.done?.(key); // 오래 걸린 분석은 끝났다고 알림
    } catch (e) {
      // 한 번 실패하면 잠시 뒤 자동으로 다시 시도
      if (!analyze.retried) analyze.retried = new Set();
      if (!analyze.retried.has(key)) {
        analyze.retried.add(key);
        setTried((t) => { const n = { ...t }; delete n[key]; return n; });
        await new Promise((r) => setTimeout(r, 4000));
      } else {
        setFailed((f) => ({ ...f, [key]: e.message }));
      }
    } finally {
      setWorking(null);
    }
  }, []);
  useEffect(() => {
    if (!data || working) return;
    const now = Date.now();
    // 분석이 없거나, 첨부 목록이 비어 있는(다시 받아 올) 공고
    const needs = (b) =>
      !tried[b.key] && !failed[b.key] && (b.status === "review" || b.status === "join" || focus === b.key) &&
      (!b.analysis || !b.analysis.review || (b.analysis.ver || 0) < 22 || !(b.files || []).length);
    const want = focus && data.bids.find((b) => b.key === focus && needs(b));
    const next = want || data.bids.find(
      (b) => needs(b) && b.status !== "pass" && (!b.close_at || new Date(b.close_at).getTime() > now)
    );
    if (next) analyze(next.key);
  }, [data, working, failed, tried, analyze, focus]);

  // 알림에서 연 공고로 이동
  useEffect(() => {
    if (!focus || !data) return;
    const b = data.bids.find((x) => x.key === focus);
    if (!b) return;
    setSection(b.status === "review" ? "review" : b.status === "join" ? "join" : "bids");
    setOrgPick(clientOf(b).replace(/\s*(산학협력단|산학협력단장|본부|사업단|센터)$/, "").trim());
    setTimeout(() => document.getElementById(`bid-${focus}`)?.scrollIntoView({ behavior: "smooth", block: "start" }), 200);
  }, [focus, data?.bids?.length]);

  const update = async (key, patch, localOnly = false) => {
    setData((d) => ({ ...d, bids: d.bids.map((b) => (b.key === key ? { ...b, ...patch } : b)) }));
    if (localOnly) return; // 이미 서버에 저장된 값을 화면에만 반영
    // 일시 오류면 조용히 다시 (최대 3번) — 그래도 안 되면 짧게 안내
    for (let i = 0; i < 3; i++) {
      try {
        await api(`/api/bids/${encodeURIComponent(key)}`, { method: "PATCH", body: JSON.stringify(patch) });
        return;
      } catch (e) {
        console.error("저장 실패", key, e?.message);
        if (i < 2) await new Promise((ok) => setTimeout(ok, 1200));
      }
    }
    say("저장 지연 · 잠시 후 다시 시도", true);
    load();
  };

  analyze.done = (key) => say("분석 완료", false, null, { label: "리포트 보기", fn: () => openReport(key) });

  const [category,setCategory]=useState(""),[tier,setTier]=useState("");
  const base = useMemo(() => {
    if (!data) return [];
    // 띄어쓰기 무시, 여러 단어는 모두 포함된 공고만
    const nz = (x) => String(x || "").toLowerCase().replace(/\s+/g, "");
    const words = q.trim().split(/\s+/).filter(Boolean).map(nz);
    const now = Date.now();
    const list = data.bids.filter(
      (b) =>
        (!rule || b.matched_rules.includes(rule)) &&
        (!category || ((b.matched_rules||[]).find(x=>x.startsWith("kind:"))||"kind:servc")==="kind:"+category) &&
        (!tier || b.companyFit?.budget?.id===tier) &&
        (b.status === "join" || !b.close_at || new Date(b.close_at).getTime() > now) && // 마감 지난 공고는 표시 안 함 (참여 제외)
        (!words.length || words.every((w) => nz(`${b.title}${b.org || ""}${b.demand_org || ""}`).includes(w)))
    );
    return list;
  }, [data, rule, q, focus,category,tier]);

  // 검토로 넘긴 공고는 '입찰 공고' 쪽(전체·신규 등)에서 빼고 '검토·분석'에서만 보임
  const bidsOnly = useMemo(
    () => base.filter((b) => b.status === "new"), // 검토·참여로 넘긴 공고, 불참(패스) 공고는 제외
    [base]
  );
  const counts = useMemo(() => {
    const c = { all: bidsOnly.length, new: 0, review: 0, join: 0, pass: 0 };
    bidsOnly.forEach((b) => c[b.status]++);
    return c;
  }, [bidsOnly]);

  const reviewList = base
    .filter((b) => b.status === "review")
    .map((b) => [b, winScore(b, b.analysis, data?.costModel)?.score ?? -1])
    .sort((x, y) => y[1] - x[1])
    .map((x) => x[0]);
  const joinList = base.filter((b) => b.status === "join");
  // 공고기관 이름 정리: "OO대학교 산학협력단" → "OO대학교" 처럼 큰 단위로 묶음
  const orgName = (b) => clientOf(b).replace(/\s*(산학협력단|산학협력단장|본부|사업단|센터)$/, "").trim();
  const orgs = [...reviewList.reduce((m, b) => m.set(orgName(b), (m.get(orgName(b)) || 0) + 1), new Map())].sort((x, y) => y[1] - x[1]);
  // '전체' 없이 기관별로만: 선택이 없거나 사라졌으면 첫 기관
  const curOrg = orgs.some(([o]) => o === orgPick) ? orgPick : orgs[0]?.[0] || "";
  // 성격별(영상 제작 / 교수설계＋영상 / 홍보영상 …) 하위 분류 — 나눌 거리가 없으면 줄 자체가 안 나옴
  const sectionList =
    section === "review" ? reviewList.filter((b) => orgName(b) === curOrg) :
    section === "join" ? joinList :
    bidsOnly.filter((b) => b.status === "new");
  const buckets = kindBuckets(sectionList);
  const curType = buckets.some((t) => t.key === typePick) ? typePick : (buckets[0]?.key ?? "all");
  const shown = curType === "all" ? sectionList : sectionList.filter((b) => kindBucketOf(b) === curType);
  const run = data?.lastRun;
  const isList = section !== "schedule" && section !== "find";

  const anOf = (b) => ({ working: working === b.key, error: failed[b.key], started: started[b.key], retry: (force) => analyze(b.key, force) });
  if (trashOpen && data) {
    const trash = data.bids
      .filter((b) => b.status === "pass" && (!b.close_at || new Date(b.close_at) > new Date()))
      .sort((x, y) => new Date(y.updated_at || 0) - new Date(x.updated_at || 0));
    const autoOut = (b) => b.region && b.region !== "전국" && !/서울/.test(b.region);
    return (
      <>
        <div className="trash-bar">
          <button className="mini" onClick={() => setTrashOpen(false)}>← 돌아가기</button>
          <h2>휴지통</h2>
          <p>불참 처리 공고 · 복원 시 입찰 공고(신규)로 이동 · 마감 경과 공고 자동 삭제</p>
        </div>
        {!trash.length ? <div className="empty">휴지통 비어 있음</div> : (
          <ul className="trash-list">
            {trash.map((b) => (
              <li key={b.key}>
                <div>
                  <b>{b.title}</b>
                  <small>{clientOf(b)} · 마감 {md(b.close_at)}{b.updated_at ? ` · 불참 처리 ${md(b.updated_at)}` : ""}{autoOut(b) ? ` · 참가지역 제한(${b.region})으로 자동 제외` : ""}</small>
                  {/^불참 사유:/.test(b.memo || "") && <small className="why">{b.memo}</small>}
                </div>
                <button className="btn" onClick={() => { update(b.key, { status: "new", memo: /^불참 사유:/.test(b.memo || "") ? "" : (b.memo || "") }); say("되살리기 완료 · 입찰 공고에서 확인"); }}>되살리기</button>
              </li>
            ))}
          </ul>
        )}
        {toast && <div className={`toast ${toast.bad ? "bad" : ""}`} role="status">{toast.text}</div>}
      </>
    );
  }

  return (
    <>
      {section==='schedule'&&data&&<Overview data={data} collect={collect} collecting={collecting||healing} analyze={analyze} working={working} failed={failed}/>}
      <div id="notice-tabs" className="top" ref={topRef} data-view={section}>
        <div className="gnb">
          <div className="sections" role="tablist">
            <button role="tab" aria-selected={section === "find"} className={section === "find" ? "on" : ""} onClick={() => { setSection("find"); toTop(); }}>
              찾기
            </button>
            <button role="tab" aria-selected={section === "schedule"} className={section === "schedule" ? "on" : ""} onClick={() => { setSection("schedule"); toTop(); }}>
              일정표
            </button>
            <button role="tab" aria-selected={section === "bids"} className={section === "bids" ? "on" : ""} onClick={() => { setSection("bids"); toTop(); }}>
              입찰 공고
            </button>
            <button role="tab" aria-selected={section === "review"} className={section === "review" ? "on" : ""} onClick={() => { setSection("review"); toTop(); }}>
              검토·분석{reviewList.length > 0 && <span className="sec-n">{reviewList.length}</span>}
            </button>
            <button role="tab" aria-selected={section === "join"} className={section === "join" ? "on" : ""} onClick={() => { setSection("join"); toTop(); }}>
              참여{joinList.length > 0 && <span className="sec-n join">{joinList.length}</span>}
            </button>
          </div>
        </div>
      </div>
      <div className="run-strip">
          {data && (() => {
            // 수집 상태. 밀려 있으면 화면이 알아서 다시 받아오므로(보조 경로) 겁주지 않는다.
            const mins = run ? Math.floor((Date.now() - new Date(run.ran_at)) / 60000) : null;
            const late = mins === null || mins > 25;
            const broke = !!healErr || (!!run?.error && !healing); // 다시 받아오기까지 실패했을 때만 경고
            const tone = broke ? "bad" : healing || late ? "warm" : "ok";
            return (
              <div className={`run ${tone}`}>
                <span className={`hb ${broke ? "err" : healing ? "busy" : "on"}`} aria-hidden />
                {healing ? "수집 지연 · 현재 수집 진행"
                  : broke ? `수집 실패: ${healErr || run.error} · 아래 '수동 수집' 실행 필요`
                  : mins === null ? "첫 수집 대기"
                  : late ? `마지막 수집 ${mins >= 120 ? `${Math.floor(mins / 60)}시간` : `${mins}분`} 전 — 화면을 열어 두면 곧 다시 받아옵니다`
                  : `자동 수집 정상 · ${mins}분 전 · 공고 ${run.fetched}건 확인, 새 알림 ${run.sent}건${run.failed ? `, 알림 실패 ${run.failed}건` : ""}`}
              </div>
            );
          })()}
      </div>

      {section === "review" && orgs.length > 0 && (
        <div className="org-tabs" role="tablist" aria-label="공고기관별">
          {orgs.map(([o, n]) => (
            <button key={o} className={curOrg === o ? "on" : ""} onClick={() => { setOrgPick(o); snapUnder("#filters-mark", ".filters"); }}>{o} <span>{n}</span></button>
          ))}
        </div>
      )}

      {isList && <div id="filters-mark" aria-hidden="true" />}
      {isList && <StickyFilters>
        <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
        <select className="field" aria-label="공고 분류" value={category} onChange={e=>setCategory(e.target.value)}><option value="">전체 분류</option><option value="servc">용역</option><option value="thng">물품</option><option value="cnstwk">공사</option><option value="frgcpt">외자</option></select>
        <select className="field" aria-label="예산 구간" value={tier} onChange={e=>setTier(e.target.value)}><option value="">전체 예산</option><option value="small">3천만 미만</option><option value="main">3천만~3억</option><option value="challenge">3억 초과~10억 미만</option><option value="consortium">10억 이상</option><option value="unknown">미확인</option></select>
        </div>
        <input className="field search" type="search" placeholder="수집된 공고에서 찾기 (공고명·기관)" value={q} onChange={(e) => setQ(e.target.value)} />
        {buckets.length > 0 && (
          <div className="type-tabs" role="tablist" aria-label="공고 성격별">
            {buckets.map((t) => (
              <button key={t.key} role="tab" aria-selected={curType === t.key} className={curType === t.key ? "on" : ""}
                onClick={() => { setTypePick(t.key); snapUnder("#filters-mark", ".filters"); }} title={t.hint}>
                {t.label} <span>{t.n}</span>
              </button>
            ))}
          </div>
        )}
      </StickyFilters>}

      {loadErr && <div className="empty"><strong>목록 불러오기 실패</strong>{loadErr}</div>}
      {!data && !loadErr && <div className="empty">불러오는 중</div>}

      {data && isList && !shown.length && (
        <div className="empty">
          {section === "join" ? (
            <><strong>참여 공고 없음</strong>검토·분석에서 <b>참여</b> 선택 시 이동</>
          ) : section === "review" ? (
            <><strong>검토 공고 없음</strong>입찰 공고에서 <b>검토</b> 선택 시 분석 결과 확인 가능</>
          ) : data.bids.length ? (
            <><strong>조건에 맞는 공고 없음</strong>필터 변경 또는 마감 공고 표시로 확인</>
          ) : (
            <><strong>수집된 공고 없음</strong><b>찾기</b>에서 키워드 등록 시 최근 30일 공고 즉시 수집 · 이후 10분마다 자동 수집</>
          )}
        </div>
      )}

      <div className="list">
        {section === "find" && <FindPanel say={say} onChanged={load} onFound={async () => { await load(); setSection("bids"); toTop(); }} />}
        {section === "schedule" && data && (
          <ScheduleBoard bids={base.filter((b) => b.status !== "pass")}
            onOpen={(b) => (b.status === "review" || b.status === "join" ? openReport(b.key) : (setSection("bids"), setFocus(b.key)))} />
        )}
        {isList && shown.map((b) => (section === "review" || section === "join") ? <ReportCard key={b.key} bid={b} onUpdate={update} focused={focus === b.key} section={section} say={say}
            model={data?.costModel} onModel={(m) => setData((d) => ({ ...d, costModel: m }))}
            onLocal={(key, patch) => setData((d) => ({ ...d, bids: d.bids.map((x) => (x.key === key ? { ...x, ...patch } : x)) }))}
            an={anOf(b)} /> : <BidRow key={b.key} bid={b} onUpdate={update} focused={focus === b.key} detail={false} section={section} say={say}
            an={{ working: working === b.key, error: failed[b.key], retry: (force) => analyze(b.key, force) }} />)}
      </div>

      <footer className="page-foot">
        <Subscribe say={say} />
        {data && (() => {
          const n = data.bids.filter((b) => b.status === "pass" && (!b.close_at || new Date(b.close_at) > new Date())).length;
          return n > 0 ? <button className="trash-link" onClick={() => { setTrashOpen(true); window.scrollTo(0, 0); }}>휴지통 {n}</button> : null;
        })()}
        <button className="trash-link" disabled={refreshing} onClick={async () => {
          setRefreshing(true);
          say("기존 공고 재분석 진행 · 수 분 소요");
          try {
            let left = 1, total = 0;
            for (let i = 0; i < 6 && left > 0; i++) {
              const r = await api("/api/reanalyze", { method: "POST" });
              total += r.done; left = r.left;
              await load();
              if (!r.done) break;
            }
            say(left ? `${total}건 갱신 · ${left}건 남음 · 10분 간격 자동 갱신` : `${total}건 갱신 완료 · 전체 최신 상태`);
          } catch (e) { say(`갱신 실패: ${e.message}`, true); }
          finally { setRefreshing(false); }
        }}>{refreshing ? "분석 갱신 중…" : "기존 공고 분석 갱신"}</button>
        10분 간격 자동 수집
        <button className="foot-link" onClick={collect} disabled={collecting}>{collecting ? "수집 중" : "수동 수집"}</button>
      </footer>

      {toast && (
        <div className={`toast ${toast.bad ? "bad" : ""}`} role="status">
          {toast.text}
          {toast.undo && <button className="toast-undo" onClick={() => { toast.undo(); setToast(null); }}>되돌리기</button>}
          {toast.action && <button className="toast-undo" onClick={() => { toast.action.fn(); setToast(null); }}>{toast.action.label}</button>}
        </div>
      )}
    </>
  );
}

function b64ToBytes(b64) {
  const pad = "=".repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

/** 알림 받기 ON/OFF (이 기기) */
function DevicePush({ say }) {
  const [state, setState] = useState("checking"); // checking | unsupported | ios | denied | off | on
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const ios = /iPhone|iPad|iPod/i.test(navigator.userAgent);
      const standalone = window.matchMedia("(display-mode: standalone)").matches || navigator.standalone;
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        return setState(ios && !standalone ? "ios" : "unsupported");
      }
      if (Notification.permission === "denied") return setState("denied");
      const reg = await navigator.serviceWorker.ready;
      setState((await reg.pushManager.getSubscription()) ? "on" : "off");
    })().catch(() => setState("unsupported"));
  }, []);

  const turnOn = async () => {
    const perm = await Notification.requestPermission();
    if (perm !== "granted") return setState(perm === "denied" ? "denied" : "off");
    const { publicKey } = await api("/api/push/key");
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(publicKey) });
    await api("/api/push/subscribe", { method: "POST", body: JSON.stringify({ sub: sub.toJSON() }) });
    setState("on");
    say("알림 켜짐");
  };
  const turnOff = async () => {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.getSubscription();
    if (sub) {
      await api("/api/push/unsubscribe", { method: "POST", body: JSON.stringify({ endpoint: sub.endpoint }) });
      await sub.unsubscribe();
    }
    setState("off");
    say("알림 꺼짐");
  };
  const toggle = async () => {
    setBusy(true);
    try { state === "on" ? await turnOff() : await turnOn(); }
    catch (e) { say(`설정 실패: ${e.message}`, true); }
    finally { setBusy(false); }
  };

  const can = state === "on" || state === "off";
  return (
    <div className="push-box">
      <div className="push-row">
        <b>알림 받기</b>
        <button
          className={`toggle ${state === "on" ? "is-on" : ""}`} role="switch" aria-checked={state === "on"}
          onClick={toggle} disabled={!can || busy}
        >
          <span className="knob" />
          <span className="tlabel">{state === "on" ? "ON" : "OFF"}</span>
        </button>
      </div>
      {state === "ios" && <p>아이폰: 아래 방법으로 앱 설치 후 앱에서 설정</p>}
      {state === "unsupported" && <p>이 브라우저는 알림 미지원 · Chrome 또는 설치한 앱에서 설정</p>}
      {state === "denied" && <p>알림 차단 상태 · 휴대폰(또는 브라우저) 설정에서 이 사이트 알림 허용 필요</p>}
    </div>
  );
}

/** 앱 설치 안내 (안드로이드 Chrome은 버튼으로 바로 설치) */
function InstallGuide() {
  const [prompt, setPrompt] = useState(null);
  const [installed, setInstalled] = useState(false);
  useEffect(() => {
    setInstalled(window.matchMedia("(display-mode: standalone)").matches || !!navigator.standalone);
    const h = (e) => { e.preventDefault(); setPrompt(e); };
    window.addEventListener("beforeinstallprompt", h);
    window.addEventListener("appinstalled", () => setInstalled(true));
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  if (installed) return <div className="push-box"><b>앱 설치</b><p>앱으로 실행 중</p></div>;
  return (
    <div className="push-box">
      <b>앱 설치</b>
      {prompt && (
        <p><button className="btn" onClick={async () => { prompt.prompt(); await prompt.userChoice; setPrompt(null); }}>앱으로 설치</button></p>
      )}
      <p><b>갤럭시</b> Chrome 오른쪽 위 <b>⋮</b> → <b>앱 설치</b>(또는 홈 화면에 추가)</p>
      <p><b>아이폰</b> Safari 아래 <b>공유(□↑)</b> → <b>홈 화면에 추가</b></p>
      <p>설치한 앱에서 <b>알림 받기</b> ON 설정</p>
    </div>
  );
}

function Subscribe({ say }) {
  return (
    <details className="sub-mini">
      <summary>알림 · 앱 설치</summary>
      <DevicePush say={say} />
      <InstallGuide />
    </details>
  );
}

function extOf(name) {
  const m = String(name).match(/\.([a-z0-9]{2,5})$/i);
  return m ? m[1].toUpperCase() : "파일";
}

const fileLink = (f, detailUrl) =>
  `/api/file?u=${encodeURIComponent(f.url)}&n=${encodeURIComponent(f.name)}&d=${encodeURIComponent(detailUrl || "")}`;

function Files({ files, detailUrl, loading }) {
  const [busy, setBusy] = useState(false);
  if (!files.length && loading) return <div className="files"><span className="file-none">첨부파일 목록을 불러오는 중</span></div>;
  if (!files.length) {
    return (
      <div className="files">
        <a className="file-none" href={detailUrl} target="_blank" rel="noreferrer">첨부파일은 나라장터 공고에서 확인</a>
      </div>
    );
  }
  const all = async () => {
    setBusy(true);
    for (const f of files) {
      const a = document.createElement("a");
      a.href = fileLink(f, detailUrl);
      a.download = f.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
      await new Promise((r) => setTimeout(r, 1200));
    }
    setBusy(false);
  };
  return (
    <div className="files">
      {files.map((f) => (
        <a key={f.url} className={`file ${f.rfp ? "rfp-file" : ""}`} href={fileLink(f, detailUrl)} download={f.name} title={`${f.name} 받기`}>
          {f.rfp && <span className="rfp-tag">{f.doc || "제안요청서"}</span>}
          <span className="ext">{extOf(f.name)}</span>
          <span className="fname">{f.name}</span>
        </a>
      ))}
      {files.length > 1 && (
        <button className="file-all" onClick={all} disabled={busy}>{busy ? "받는 중" : `전체 받기 (${files.length})`}</button>
      )}
    </div>
  );
}

const TONE = { good: "v-good", warn: "v-warn", bad: "v-bad" };

/** 목록에서 보이는 짧은 표시 */
function ReviewBadge({ bid: b, an }) {
  const v = (b.analysis?.review && verdictOf(winScore(b, b.analysis))) || b.analysis?.review?.verdict;
  if (an.working) return <div className="an-wait"><span className="dot on" aria-hidden />분석 중</div>;
  if (!v) return <div className="an-wait">분석 결과는 검토·분석 탭에서 확인</div>;
  return (
    <div className="rv-badge-row">
      <span className={`rv-badge ${TONE[v.tone]}`}>{v.level}</span>
      <span className="rv-badge-hint">검토·분석에서 확인</span>
    </div>
  );
}

/** 검토·분석 탭의 상세 분석 */
function Review({ bid: b, an }) {
  const a = b.analysis;
  if (!a || !a.review) {
    if (an.error) {
      return (
        <div className="an-wait an-err">
          분석 실패: {an.error} <button className="mini" onClick={() => an.retry(true)}>다시 시도</button>
        </div>
      );
    }
    return (
      <div className="an-wait">
        <span className={an.working ? "dot on" : "dot"} aria-hidden />
        {an.working ? "첨부파일 분석 진행 중" : "분석 대기 중"}
      </div>
    );
  }
  // 직접생산확인은 항상 충족되므로 표시하지 않음 (예전 분석 포함)
  const noDP = (x) => !/직접\s*생산/.test(typeof x === "string" ? x : `${x.item} ${x.detail || ""}`);
  const r = { ...a.review, risks: a.review.risks.filter(noDP), checklist: (a.review.checklist || []).filter(noDP) };
  r.verdict = verdictOf(winScore(b, a)) || r.verdict; // 저장 판정 대신 현재 점수 기준
  const has = (x) => (Array.isArray(x) ? x.length > 0 : !!x && x !== "문서에 없음");
  const short = (x, k) => (x.length > k ? x.slice(0, k - 1) + "…" : x);
  const key = r.risks.filter((x) => x.level !== "참고"); // 높음·주의만
  const minor = r.risks.filter((x) => x.level === "참고").map((x) => x.item);
  const what = has(a.tasks) ? a.tasks.slice(0, 3).map((x) => short(x.replace(/[.。]$/, ""), 40)).join(" · ") : "";
  const deliver = has(a.deliverables) ? a.deliverables.slice(0, 3).map((x) => short(x.replace(/[.。]$/, ""), 45)).join(" · ") : "";
  const pres = has(a.presentation) ? short(a.presentation[0], 80) : "";
  const period = has(a.period) ? a.period.replace(/^\S*기간\s*[:：]?\s*/, "") : "";

  return (
    <div className="rv-box">
      <div className={`verdict ${TONE[r.verdict.tone]}`}>
        <strong>{r.verdict.level}</strong>
        <span>{r.verdict.reason}</span>
      </div>

      <dl className="rv-core">
        <div><dt>하는 일</dt><dd>{what || "문서에서 찾지 못함"}</dd></div>
        <div><dt>납품물</dt><dd>{deliver || "문서에서 찾지 못함"}{r.unit && <em> — {r.unit.replace(/\s*\(.*\)$/, "")}</em>}</dd></div>
        {period && <div><dt>기간</dt><dd>{period}</dd></div>}
        {pres && <div><dt>발표</dt><dd>{pres}</dd></div>}
      </dl>

      {key.length > 0 && (
        <ul className="risks">
          {key.slice(0, 5).map((x, i) => (
            <li key={i}>
              <span className={`lv lv-${x.level === "높음" ? "hi" : "mid"}`}>{x.level}</span>
              <div>
                <b>{x.item}</b>
                {has(x.detail) && <p>{short(x.detail, 90)}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {minor.length > 0 && <p className="rv-minor">참고: {minor.join(" · ")}</p>}

      {r.checklist?.length > 0 && (
        <p className="rv-check"><b>입찰 전 확인</b> {r.checklist.slice(0, 3).join(" / ")}</p>
      )}

      <div className="an-foot">
        <span>{a.sources?.length ? `읽은 파일 ${a.sources.length}개` : "첨부를 읽지 못해 공고 정보로만 판단"}</span>
        <button className="mini" onClick={() => an.retry(true)} disabled={an.working}>{an.working ? "재분석 진행 중" : "다시 분석"}</button>
      </div>
    </div>
  );
}

/* ───────── 일정표: 제안 마감이 겹치는지, 수행 기간·인력이 겹치는지 한눈에 ───────── */
const DAYMS = 864e5;
const kstDay = (d) => { const x = new Date(d); return new Date(x.toLocaleDateString("en-CA", { timeZone: "Asia/Seoul" }) + "T00:00:00+09:00"); };
const md = (d) => (!d ? "공고 확인" : new Date(d).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" }).replace(/\.\s*$/, ""));
const endOf = (a) => {
  const m = String(a?.period || "").match(/(20\d{2})\s*[.\-년/]\s*(\d{1,2})\s*[.\-월/]\s*(\d{1,2})/);
  return m ? new Date(`${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}T00:00:00+09:00`) : null;
};
const ST = { new: "신규", review: "검토", join: "참여" };
/** 제안 일정 마일스톤 — 발표일은 문서에 적힌 날짜만 (예상일은 쓰지 않음) */
const milestonesOf = (b) => {
  const m = b.analysis?.milestones || {};
  const close = m.close || b.close_at;
  // 제출·발표는 마감 전날 ~ 마감 후 60일 안의 날짜만 (문서의 다른 날짜를 잘못 읽은 값 제외)
  const near = (d) => d && close && new Date(d) >= new Date(new Date(close).getTime() - 864e5) && new Date(d) <= new Date(new Date(close).getTime() + 60 * 864e5) ? d : null;
  const present = m.present && !m.presentEst ? near(m.present) : null;
  return { qualify: m.qualify, close, submit: near(m.submit) || close, open: m.open, present };
};
const monthLabel = (d, edge) => {
  const x = new Date(d), day = x.getDate();
  const part = day <= 10 ? "초" : day <= 20 ? "중순" : "말";
  return `${x.getMonth() + 1}월 ${part}`;
};

function ScheduleBoard({ bids, onOpen }) {
  const headRef = useHeightVar("--sc-head-h");
  const today = kstDay(Date.now());
  const [pick, setPick] = useState("all"); // 성격별 하위 분류
  const live = bids
    .map((b) => ({ b, ms: milestonesOf(b) }))
    .filter(({ ms }) => ms.close && new Date(ms.close) >= today)
    .sort((x, y) => new Date(x.ms.close) - new Date(y.ms.close));
  const buckets = kindBuckets(live.map((x) => x.b));
  const cur = buckets.some((t) => t.key === pick) ? pick : (buckets[0]?.key ?? "all");
  const rows = cur === "all" ? live : live.filter(({ b }) => kindBucketOf(b) === cur);
  const sameDay = (x, y) => x && y && +kstDay(x) === +kstDay(y);

  return (
    <div className="schedule">
      <section className="sc-block">
        <div id="sc-mark" aria-hidden="true" />
        <div ref={headRef} className="sc-top">
          <h3>제안 일정 <small>마감이 가까운 순 · 날짜는 공고문에 적힌 것만</small></h3>
          {buckets.length > 0 && (
            <div className="type-tabs" role="tablist" aria-label="공고 성격별">
              {buckets.map((t) => (
                <button key={t.key} role="tab" aria-selected={cur === t.key} className={cur === t.key ? "on" : ""}
                  onClick={() => { setPick(t.key); snapUnder("#sc-mark", ".sc-top"); }} title={t.hint}>
                  {t.label} <span>{t.n}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        {!rows.length ? <p className="sc-empty">예정된 마감 없음</p> : (
          <table className="sc-table">
            <thead>
              <tr>
                <th className="t-dday">남은 기간</th>
                <th className="t-name">공고명</th>
                <th>게시</th>
                <th>자격등록</th>
                <th className="t-close">입찰 마감</th>
                <th>제안서 제출</th>
                <th>PT 발표</th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ b, ms }) => {
                const left = Math.floor((new Date(ms.close) - Date.now()) / DAYMS);
                return (
                  <tr key={b.key} className={left <= 3 ? "soon" : ""}>
                    <td className="t-dday"><b>D-{Math.max(0, left)}</b></td>
                    <td className="t-name">
                      <button className="sc-link" onClick={() => onOpen(b)} title={b.title}>
                        <span className={`sc-st st-${b.status}`}>{ST[b.status]}</span>
                        <span className="sc-t">{b.title}<small>{clientOf(b)}</small></span>
                      </button>
                    </td>
                    <td data-l="게시">{b.posted_at ? md(b.posted_at) : "-"}</td>
                    <td data-l="자격등록">{ms.qualify ? md(ms.qualify) : "-"}</td>
                    <td className="t-close" data-l="입찰 마감"><b>{md(ms.close)}</b></td>
                    <td data-l="제안서 제출">{ms.submit ? (sameDay(ms.submit, ms.close) ? "마감과 동일" : md(ms.submit)) : "-"}</td>
                    <td data-l="PT 발표">{ms.present ? md(ms.present) : "-"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </section>
    </div>
  );
}

function AnalyzeProgress({ started }) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const sec = Math.max(0, Math.round((now - (started || now)) / 1000));
  const steps = ["첨부 목록·제안요청서 확인", "제안요청서·과업지시서 내려받기", "문서 전체 읽기 (표·요구사항 포함)", "분량·인력·비용 항목 추출", "원가·마진·걸리는 점 산정"];
  const at = sec < 4 ? 0 : sec < 15 ? 1 : sec < 60 ? 2 : sec < 100 ? 3 : 4;
  return (
    <div className="an-progress">
      <div className="ap-head"><span className="dot on" aria-hidden /> 제안요청서 분석 진행 중 · {Math.floor(sec / 60) ? `${Math.floor(sec / 60)}분 ` : ""}{sec % 60}초</div>
      <ol>{steps.map((x, i) => <li key={i} className={i < at ? "done" : i === at ? "now" : ""}>{x}</li>)}</ol>
      <p>문서가 길면 1~4분 걸립니다. 다른 공고를 보셔도 되고, 끝나면 "리포트 보기" 알림이 뜹니다.</p>
    </div>
  );
}

/** 회사 원가 기준 (모든 리포트에 공통 적용) */
function CostEditor({ model, onSaved, say }) {
  const M = costModel(model);
  const pc = (x) => Math.round(x * 100);
  const init = {
    internalPeople: M.internalPeople, internalMonthly: M.internalMonthly, ownFacility: M.ownFacility ? 1 : 0,
    rateHigh: M.rate.고급, rateMid: M.rate.중급, rateLow: M.rate.초급, days: M.days, teamMax: M.teamMax,
    ownerGA: pc(M.ownerGA), ownerProfit: pc(M.ownerProfit), laborShare: pc(M.laborShare), burden: pc(M.burden), overhead: pc(M.overhead), rework: pc(M.rework), contingency: pc(M.contingency),
    fixedMonthly: Math.round(M.fixedMonthly / 10000), pmPerMonth: M.pmPerMonth, proposalMM: M.proposalMM,
  };
  for (const k of Object.keys(UNIT)) { init[`mm_${k}`] = M.units[k].mm; init[`direct_${k}`] = Math.round(M.units[k].direct / 10000); }
  const [f, setF] = useState(init);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    const body = {
      ...f, ownerGA: Number(f.ownerGA) / 100, ownerProfit: Number(f.ownerProfit) / 100, laborShare: Number(f.laborShare) / 100, burden: Number(f.burden) / 100, overhead: Number(f.overhead) / 100, rework: Number(f.rework) / 100,
      contingency: Number(f.contingency) / 100, fixedMonthly: Number(f.fixedMonthly) * 10000,
    };
    for (const k of Object.keys(UNIT)) body[`direct_${k}`] = Number(f[`direct_${k}`]) * 10000;
    try { onSaved(await api("/api/cost-model", { method: "PUT", body: JSON.stringify(body) })); }
    catch (e) { say(e.message, true); }
  };
  // 입력 중 포커스가 풀리지 않도록 컴포넌트가 아닌 함수로 그림
  const F = (k, label, unit) => (
    <label key={k}><span>{label}</span><input className="field" inputMode="decimal" value={f[k]} onChange={set(k)} /><em>{unit}</em></label>
  );
  return (
    <div className="cost-edit">
      <p>발주처 예산 = 순원가(노무비 + 경비) × (1 + 일반관리비) × (1 + 이윤) 기준 역산 · 노무비만큼 인력 배치. 산출내역서 우선, 없으면 과업지시서의 인원·수량·기간 적용. 기준 수정 시 전체 공고 즉시 재계산.</p>
      <div className="ce-grid">
        {F("rateHigh", "고급 1일 노임 (책임자·PM)", "원")}
        {F("rateMid", "중급 1일 노임 (실무)", "원")}
        {F("rateLow", "초급 1일 노임 (보조)", "원")}
        {F("ownFacility", "자체 시설·장비 (1=보유)", "")}
        {F("internalPeople", "내부 인력", "명")}
        {F("internalMonthly", "내부 인력 월 인건비 (0=노임단가)", "원")}
        {F("days", "월 근무일수", "일")}
        {F("teamMax", "동시 가용 인력", "명")}
        {F("ownerGA", "발주처 일반관리비율", "%")}
        {F("ownerProfit", "발주처 이윤율", "%")}
        {F("laborShare", "발주처 순원가 중 노무비 비중", "%")}
        {F("burden", "법정부담금 (노임단가 인력 · 0=노임단가에 포함)", "%")}
        {F("overhead", "회사 간접비 (직접인건비 대비)", "%")}
        {F("rework", "수정·검수 대응", "%")}
        {F("contingency", "예비비", "%")}
        {F("fixedMonthly", "월 고정경비", "만원")}
        {F("pmPerMonth", "PM 최소 투입", "M/M/월")}
        {F("proposalMM", "제안·계약 대응", "M/M")}
      </div>
      <details className="ce-more">
        <summary>콘텐츠 제작(이러닝·영상) 공고에만 쓰는 단위 기준</summary>
        <div className="ce-grid">
          {Object.entries(UNIT).flatMap(([k, u]) => [F(`mm_${k}`, `${u.label} 1개`, "M/M"), F(`direct_${k}`, `${k} 1개 경비`, "만원")])}
        </div>
      </details>
      <button className="btn primary" onClick={save}>저장</button>
    </div>
  );
}

/** 검토·분석 / 참여: 분석 리포트 형식 */
function ReportCard({ bid: b, onUpdate, an, focused, section, say, model, onModel, onLocal }) {
  const d = dday(b.close_at);
  const a = b.analysis;
  const r = a?.review;
  const ws = winScore(b, a, model);
  const toggleCheck = async (id) => {
    const next = new Set(a?.checked || []);
    next.has(id) ? next.delete(id) : next.add(id);
    onLocal(b.key, { analysis: { ...a, checked: [...next] } }); // 누르자마자 반영
    try {
      const res = await api(`/api/bids/${encodeURIComponent(b.key)}`, { method: "PATCH", body: JSON.stringify({ checked: [...next] }) });
      onLocal(b.key, { analysis: res.analysis });
    } catch (e) { say(e.message, true); }
  };
  const risks = r ? reviewRisks(b, a, model) : [];
  const checklist = (r?.checklist || []).filter((x) => !BOILERPLATE.test(x));
  const est = r ? estimateCost(b, a, model) : null;
  const [editCost, setEditCost] = useState(false);
  const keyRisks = risks.filter((x) => x.level !== "참고").slice(0, 3).map((x) => x.item);
  const inf = new Set(a?.inferred || []);
  const short = (x, k) => (String(x).length > k ? String(x).slice(0, k - 1) + "…" : String(x));
  const Est = ({ k }) => (inf.has(k) ? <em className="est">추정</em> : null);
  const fs = a?.fileStatus || [];
  const readOk = fs.filter((x) => /읽음/.test(x.status)).length;
  const why = !(b.files || []).length ? "첨부파일이 없는 공고"
    : !fs.length ? "문서에서 찾지 못함"
    : readOk === 0 && fs.every((x) => /받기 실패/.test(x.status)) ? "첨부를 내려받지 못함"
    : readOk === 0 && fs.some((x) => /스캔/.test(x.status)) ? "스캔 이미지 문서라 글자를 읽지 못함"
    : readOk === 0 ? "읽을 수 있는 문서 형식이 아님"
    : "문서에 해당 내용이 없거나 양식이 달라 찾지 못함";
  const has = (x) => (Array.isArray(x) ? x.length > 0 : !!x && x !== "문서에 없음");
  const staff = (a?.staff || []).filter((x) => has(x?.role)).map((x) => (has(x.detail) ? `${x.role} (${x.detail})` : x.role));
  const period = has(a?.period) ? a.period.replace(/^\S*기간\s*[:：]?\s*/, "") : "";
  const revised = String(b.bid_ord || "").replace(/0/g, "") !== "";
  const lvClass = (lv) => (lv === "높음" ? "hi" : lv === "주의" ? "mid" : "lo");
  const no = { n: 0 };
  const H = ({ children }) => <h3 className="rp-h"><span>{String(++no.n).padStart(2, "0")}</span>{children}</h3>;

  return (
    <article id={`bid-${b.key}`} data-key={b.key} className={`report ${focused ? "focused" : ""}`}>
      <header className="rp-head">
        <div className="rp-kicker">
          <span>{section === "join" ? "참여 결정 공고" : "입찰 검토 리포트"}</span>
          <span className={`rp-dday ${d.tone}`}>{d.big}</span>
          {(() => {
            // 제안요청서와 같은 역할의 문서(사업안내서·과업지시서 등)도 함께 인정
            const RFP = /제안\s*요청|사업\s*안내서|사업\s*설명서|제안\s*안내서|과업\s*(?:지시|내용)서/;
            const rfp = (a?.fileStatus || []).find((x) => RFP.test(x.name));
            const hasRfp = (b.files || []).some((x) => RFP.test(x.name));
            const label = rfp && !/제안\s*요청/.test(rfp.name) ? (rfp.name.match(RFP)?.[0] || "제안요청서").replace(/\s+/g, "") : "제안요청서";
            if (rfp && /읽음/.test(rfp.status)) return <span className="rfp ok">{label} 분석 완료</span>;
            if (rfp) return <span className="rfp ng">{label} {rfp.status}</span>;
            if (hasRfp) return <span className="rfp ng">제안요청서 미분석</span>;
            return a ? <span className="rfp ng">제안요청서 없음</span> : null;
          })()}
          {r && !an.working && (
            <button type="button" className="rp-print" onClick={() => {
              const el = document.getElementById(`bid-${b.key}`);
              document.body.dataset.print = "1";
              if (el) el.dataset.printMe = "1";
              const done = () => { delete document.body.dataset.print; if (el) delete el.dataset.printMe; window.removeEventListener("afterprint", done); };
              window.addEventListener("afterprint", done);
              setTimeout(() => window.print(), 50);
            }}>인쇄 · PDF 저장</button>
          )}
        </div>
        <a className="rp-title" href={b.url} target="_blank" rel="noreferrer">
          {revised && <span className="revised">정정</span>}
          {b.title}
        </a>

      </header>

      <div style={{padding:"12px 20px"}}><a className="btn primary" href={"/proposal?key="+encodeURIComponent(b.key)}>배점 분석 · 제안서 작성</a> <a className="btn" href={"/?key="+encodeURIComponent(b.key)}>진행 현황</a></div>
      {r && !an.working && (
        <p className="rp-meta">
          <span><b>{clientOf(b)}</b>{/조달청/.test(b.org || "") && b.demand_org ? " (조달청 대행)" : ""}</span>
          <span>{b.price ? `${(b.price / 1e8).toFixed(b.price >= 1e9 ? 0 : 2).replace(/\.?0+$/, "")}억원` : "가격 미공개"}</span>
          {b.region && b.region !== "전국" && <span>참가지역 {b.region}</span>}
          <a href={b.url} target="_blank" rel="noreferrer">공고 원문 ↗</a>
        </p>
      )}
      {r && !an.working && a?.readRetry && (
        <p className="rp-retry">
          {a.readRetry.noFiles ? "첨부 문서 미게시" : `첨부 문서 ${a.readRetry.missed?.length || ""}개 미판독`}
          {" · "}판독 완료 시까지 10분 간격 자동 재시도
          <small>{a.readRetry.tries}회째 · 마지막 시도 {at(a.readRetry.at)}</small>
        </p>
      )}

      {(!r || an.working) ? (
        <div className="rp-body">
          <CompanyFit fit={b.companyFit}/>
          {an.error ? (
            <div className="an-wait an-err">분석 실패: {an.error} <button className="mini" onClick={() => an.retry(true)}>다시 시도</button></div>
          ) : (
            an.working ? <AnalyzeProgress started={an.started} /> : <div className="an-wait"><span className="dot" aria-hidden />분석 대기 중</div>
          )}
        </div>
      ) : (
        <div className="rp-body">
          {(() => {
            const ms = milestonesOf(b);
            const pay = normPayment(a.payment);
            const cash = est ? cashNeed(pay, est) : null;
            const top = risks.filter((x) => x.level !== "참고").slice(0, 3);
            const gate = (a.precheck?.gate || []);
            const done = new Set(a.checked || []);
            const pct = (x) => `${Math.round(x * 100)}%`;
            return (
              <section className="rp-summary">
                {a.gate?.ok === false && (
                  <div className="gate-block" role="alert">
                    <b>참가 불가 · {a.gate.item}</b>
                    <p>{a.gate.detail}</p>
                    {a.gate.quote && <q>{a.gate.quote}</q>}
                    {a.gate.source && <small>근거: {a.gate.source}</small>}
                  </div>
                )}
                <div className={`sum-verdict g-${ws.grade}`}>
                  <b>{ws.grade === "X" ? "불가" : ws.grade}</b>
                  <div><strong>{ws.label}</strong><small>수주 가능성 {ws.score}점</small></div>
                </div>
                {ws.reasons?.length > 0 && (
                  <details className="ws-why">
                    <summary>점수 근거 · 기본 60점</summary>
                    <ul>{ws.reasons.map((x, i) => <li key={i} className={/^-/.test(x) ? "neg" : /^\+/.test(x) ? "pos" : ""}>{x}</li>)}</ul>
                  </details>
                )}
                <div className="sum-kpis">
                  <div className={est?.margin == null ? "" : est.margin < 0.1 || est.fitted ? "warn" : "good"}>
                    <span>예상 마진 <em className="tg est">추정</em></span><b>{est?.margin == null ? "-" : pct(est.margin)}</b>
                    <small>{!est?.revenue ? "가격 미공개" : est.fitted ? "산정 원가 예산 초과 · 인건비 조정" : est.useOwner ? "근거 부족 · 발주처 원가 구조 가정" : `매출 대비 · 낙찰률 ${(est.award.rate * 100).toFixed(1)}% 기준`}</small>
                  </div>
                  <div><span>투입 인력 <em className="tg est">추정</em></span><b>{est && est.periodKnown ? `${est.heads}명` : "-"}</b><small>{!est ? "" : est.periodKnown ? `${est.months}개월 · 평균 투입률 ${pct(est.avgRatePlan)}` : "사업 기간 미확인 · 기간 확인 후 산정"}</small></div>
                  <div><span>입찰 마감 <em className="tg fact">공고</em></span><b>{md(ms.close)}</b><small>{ms.present ? `PT 발표 ${md(ms.present)}` : "PT 발표일 문서에 없음"}</small></div>
                  <div><span>대금 지급 <em className={`tg ${a.payment?.method ? "fact" : "est"}`}>{pay?.method ? "문서" : "미기재"}</em></span><b className="sm">{pay?.method || "문서에 지급 조건 없음"}</b><small>{cash ? (cash.peak < 1e6 ? "선금으로 충당 가능" : `선투입 약 ${est.won(cash.peak)}`) : pay?.method ? "" : "공고문·계약특수조건 확인 필요"}</small></div>
                </div>
                {(() => {
                  // 핵심 검토 항목: 공고문·제안요청서에서 확인된 값만
                  const k = a.keyReview;
                  if (!k) return null;
                  const ev = k.evaluation || {};
                  const lic = k.license;
                  const REL = { 모두: "모두 보유", 택일: "하나 이상 보유", 단일: "보유", 불명확: "관계 원문 확인" };
                  const rows = [
                    lic && ["참가 업종", `${lic.items.map((x) => `${x.name || ""}${x.code ? ` (${x.code})` : ""}`.trim()).join(lic.relation === "택일" ? " 또는 " : " + ")}`, REL[lic.relation], lic],
                    k.directProduction && ["직접생산확인", k.directProduction.value, "", k.directProduction],
                    (ev.method || ev.techPrice) && ["평가 방식", [ev.method?.value, ev.techPrice && `기술 : 가격 ${ev.techPrice.value}`].filter(Boolean).join(" · "), ev.passLine?.value || "", ev.techPrice || ev.method],
                    k.record && ["실적", k.record.value, `${k.record.kind === "배점" ? "평가 배점" : k.record.kind === "자격" ? "참가 자격" : k.record.kind === "자격+배점" ? "참가 자격 + 평가 배점" : k.record.kind}${k.record.points ? ` ${k.record.points}점` : ""}`, k.record],
                    k.scale?.length > 0 && ["과업 규모", k.scale.slice(0, 4).map((x) => x.value).join(" · "), "", k.scale[0]],
                    k.staffing && ["요구 인력", k.staffing.value, "", k.staffing],
                    (() => {
                      const fact = (label) => (a.facts || []).flatMap((g) => g.rows).find((r) => r.label === label && !r.missing);
                      const j = k.joint || fact("공동수급"), sc = k.subcontract || fact("하도급");
                      const strip = (v, w) => String(v || "").replace(new RegExp(`^\\s*[-·]?\\s*${w}\\s*[:：]?\\s*`), "");
                      if (!j && !sc) return null;
                      return ["공동수급 · 하도급", [j && `공동수급 ${strip(j.value, "공동수급")}`, sc && `하도급 ${strip(sc.value, "하도급")}`].filter(Boolean).join(" · "), "", j || sc];
                    })(),
                    k.presentation && ["제안 발표", k.presentation.value, "", k.presentation],
                  ].filter(Boolean);
                  if (!rows.length) return null;
                  return (
                    <div className="sum-box key">
                      <h4>핵심 검토 항목 <small>공고문·제안요청서 원문 기준</small></h4>
                      <dl className="kr">
                        {rows.map(([label, value, note, src]) => (
                          <div key={label}>
                            <dt>{label}</dt>
                            <dd>
                              <span>{value}{note && note.length <= 24 && <em className="kr-note">{note}</em>}</span>
                              {note && note.length > 24 && <small className="kr-sub">{note}</small>}
                              {src?.quote && <details className="qt"><summary>원문</summary>“{src.quote}” <small>{src.source}</small></details>}
                            </dd>
                          </div>
                        ))}
                      </dl>
                    </div>
                  );
                })()}
                {(() => {
                  const wm = a.workMix?.level ? a.workMix : workMix(b, a, "");
                  if (!wm) return null;
                  return (
                    <div className="sum-box work">
                      <h4>과업 구성 <small>{wm.basis}</small></h4>
                      <ul className="wm">
                        {wm.mix.map((x, i) => (
                          <li key={x.key} className={`wm-c${Math.min(i, 3)}`}>
                            <b>{x.pct}%</b>
                            <span>{x.label}{x.hint && <small>{x.hint}</small>}</span>
                          </li>
                        ))}
                      </ul>
                      {wm.mix.some((x) => x.why?.length) && (
                        <details className="wm-why">
                          <summary>이 비율의 근거</summary>
                          <ul>
                            {wm.mix.filter((x) => x.why?.length).map((x) => (
                              <li key={x.key}><b>{x.label}</b>{x.why.map((w, i) => <span key={i}>{w}</span>)}</li>
                            ))}
                          </ul>
                          {!wm.exact && <p>문서에 분량 미기재 · 개략 배분값 · 제안요청서·과업지시서 확인 필요</p>}
                        </details>
                      )}
                    </div>
                  );
                })()}
                {(() => {
                  const j = a.joint || jointReview("", b, a);
                  if (!j) return null;
                  if (!j.applies) return (
                    <div className="sum-box jv">
                      <h4>공동수급 <small>단독 참여만 가능</small></h4>
                      <p className="jv-note">{j.note}</p>
                    </div>
                  );
                  return (
                    <div className="sum-box jv">
                      <h4>공동사업이라면 <small>우리 몫·경계부터 — 여기서 틀어지면 사업이 엎어집니다</small></h4>
                      <ul className="jv-list">
                        {j.items.map((x, i) => (
                          <li key={i} className={x.missing ? "miss" : ""}>
                            <b>{x.label}</b>
                            <span>{x.value}</span>
                            {x.note && <small>{x.note}</small>}
                          </li>
                        ))}
                      </ul>
                    </div>
                  );
                })()}
                {top.length > 0 && (
                  <div className="sum-box">
                    <h4>걸리는 점 <small>“문서” = 공고문에 적힌 내용 · “추정” = 원가·일정 계산 결과</small></h4>
                    <ul>{top.map((x, i) => (
                      <li key={i}>
                        <span className={`lv lv-${x.level === "높음" ? "hi" : "mid"}`}>{x.level}</span>{x.item}
                        <em className={`tg ${x.core ? "est" : "fact"}`}>{x.core ? "추정" : "문서"}</em>
                        {!x.core && x.detail && <small className="q">“{x.detail}”</small>}
                      </li>
                    ))}</ul>
                  </div>
                )}
                {gate.length > 0 && (
                  <div className="sum-box">
                    <h4>입찰 가능 여부 <small>{gate.filter((g) => done.has(g.id)).length}/{gate.length} 확인 · 항목을 누르면 확인 표시</small></h4>
                    <ul className="sum-gate">{gate.map((g) => (
                      <li key={g.id} className={done.has(g.id) ? "ok" : g.level === "block" ? "no" : ""}>
                        <button type="button" className="pc-hit" aria-pressed={done.has(g.id)} onClick={() => toggleCheck(g.id)}>
                          <span className="gi">{g.item}</span>
                        </button>
                        {g.evidence?.[0] && <small className="q">“{g.evidence[0]}”</small>}
                      </li>
                    ))}</ul>
                  </div>
                )}
                {/* 유사용역 실적 — 못 채우면 입찰 자체가 막히므로 조건을 하나씩 */}
                {(() => {
                  const rec = a.record;
                  if (!rec) return (
                    <div className="sum-box rec">
                      <h4>유사용역 실적 <small>{(a.sources || []).length ? `읽은 문서 ${(a.sources || []).length}개에 실적 관련 문구 없음` : "문서를 읽지 못함"}</small></h4>
                      <p className="rec-note">{(a.sources || []).length
                        ? "공고문·제안요청서에 실적 조건 없음 · 첨부 외 입찰공고문 본문 확인 필요"
                        : "첨부 문서 미판독 · 실적 조건 확인 불가 · 공고 원문 확인 필요"}</p>
                    </div>
                  );
                  const tone = rec.kind === "자격" || rec.kind === "둘다" ? "bad"
                    : rec.kind === "없음" || rec.kind === "자격아님" ? "good" : "warn";
                  return (
                    <div className={`sum-box rec r-${tone}`}>
                      <h4>유사용역 실적 <small>{rec.kind === "자격" ? "참가 자격 — 못 채우면 입찰 불가"
                        : rec.kind === "둘다" ? "참가 자격 + 평가 배점"
                        : rec.kind === "배점" ? "평가 배점 — 자격 제한은 아님"
                        : rec.kind === "없음" ? "실적 제한 없음 — 문서에 명시"
                        : rec.kind === "자격아님" ? "참가 자격 제한 없음 — 평가 반영은 미확인"
                        : rec.kind === "제안서" ? "제안서 기재 — 정성평가 참고"
                        : "자격인지 배점인지 문서에 불분명"}</small></h4>
                      <p className="rec-note">{rec.note}</p>
                      <ul className="rec-list">
                        {rec.rows.map((r, i) => (
                          <li key={i}>
                            <b>{r.label}</b>
                            <span>{r.value}</span>
                            <small>“{r.quote}” <em>{r.source}</em></small>
                          </li>
                        ))}
                      </ul>
                      {rec.lines?.length > 0 && (
                        <details className="wm-why">
                          <summary>문서에 나온 실적 관련 문장 전체 ({rec.lines.length})</summary>
                          <ul>{rec.lines.map((l, i) => <li key={i}><span>{l.quote}</span><small>{l.source}</small></li>)}</ul>
                        </details>
                      )}
                    </div>
                  );
                })()}
                <p className="rp-disclaimer">자동 분석 <b>검토 참고 자료</b> · 추정값 포함 · 원문 대조 후 최종 판단</p>
              </section>
            );
          })()}

          <BidPrice bid={b} H={H} />

          {a.facts ? (
            <section className="rp-facts">
              <H>공고 주요 내용 <small className="hs">공고문·제안요청서에 적힌 그대로 · 없는 항목은 비워 둠</small></H>
              {a.facts.map((g) => (
                <div key={g.group} className="fx-group">
                  <h4>{g.group}</h4>
                  <dl>
                    {g.rows.map((r, i) => (
                      <div key={i} className={r.missing ? "miss" : ""}>
                        <dt>{r.label}</dt>
                        <dd>
                          {r.value}
                          {!r.missing && r.source && <small className="src">{r.source}</small>}
                          {!r.missing && r.quote && r.quote !== r.value && <details className="qt"><summary>원문</summary>“{r.quote}”</details>}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ))}
            </section>
          ) : (
            <section>
            <H>사업 개요</H>
            {has(a.summary) && !/AI 요약 아님|찾지 못했습니다/.test(a.summary) && <p className="rp-lead">{a.summary}</p>}
            <div className="rp-two">
              <div>
                <h4>수행 업무 <Est k="tasks" /></h4>
                {has(a.tasks) ? <ol>{a.tasks.slice(0, 4).map((x, i) => <li key={i}>{x}</li>)}</ol> : <p className="na">{why}</p>}
              </div>
              <div>
                <h4>최종 납품물 <Est k="deliverables" /></h4>
                {has(a.deliverables) ? <ul>{a.deliverables.slice(0, 3).map((x, i) => <li key={i}>{x}</li>)}</ul> : <p className="na">{why}</p>}

              </div>
            </div>
          </section>
          )}

          {est && (
            <details className="rp-fold"><summary>원가 · 인력 상세 <small>{est.owner ? "발주처 원가 역산 · " : ""}역할별 투입·비용 항목</small></summary>
              
              {est.confidence === "낮음" && (
                <p className="rp-warn">투입 인력·수량 문서 미확인 · 발주처 예산 구조 기준 산정 · 마진·점수 오차 가능 · 과업지시서의 인원·수량·기간 확인 필요</p>
              )}
              {est.owner && (
                <>
                  <p className="rp-plan-note">발주처 예산 구조 ({est.owner.source}) · 수행 원가는 {est.useOwner ? <b>발주처 노무비·경비 기준 (문서 근거 부족)</b> : <b>문서 산출량·인력 기준 필요 투입</b>}</p>
                  <div className="tbl"><table className="rp-mm rp-owner">
                    <thead><tr><th>발주처 원가</th><th>내용</th><th>금액</th></tr></thead>
                    <tbody>
                      <tr><td>노무비</td><td>발주처 기준 투입 약 <b>{Math.round(est.owner.mm * 10) / 10}M/M</b> ({est.months}개월)</td><td>{est.won(est.owner.L0)}</td></tr>
                      <tr><td>경비</td><td>{est.model.kind === "cnstwk" ? "재료비·장비·안전관리비 등" : "자재·장비·외주·출장 등"}</td><td>{est.won(est.owner.E0)}</td></tr>
                      <tr><td>{est.owner.gaLabel}</td><td></td><td>{est.won(est.owner.G0)}</td></tr>
                      <tr><td>{est.owner.pLabel}</td><td></td><td>{est.won(est.owner.P0)}</td></tr>
                      <tr className="sum"><td>추정가격</td><td>부가세 제외</td><td>{est.fmt.supply}</td></tr>
                    </tbody>
                  </table></div>
                </>
              )}
              <div className="rp-kpis">
                <div><span>투입 인력 (발주처 산정)</span><b>{est.heads}명</b><small>평균 투입률 {Math.round(est.avgRatePlan * 100)}% × {est.months}개월</small></div>
                <div className={est.intensity === null ? "" : est.intensity <= 1.3 ? "good" : "warn"}>
                  <span>회사 기준 필요량</span><b>{est.intensity === null ? "-" : `${Math.round(est.intensity * 100)}%`}</b>
                  <small>{est.intensity === null ? "가격 미공개" : `발주처 산정 대비 (필요 투입률 ${Math.round(est.avgRateNeed * 100)}%)`}</small>
                </div>
                <div><span>우리 수행 원가</span><b>{est.fmt.total}</b><small>인건비 {est.fmt.labor} · 경비 {est.fmt.direct}</small></div>
                <div className={est.margin === null ? "" : est.margin < 0.1 || est.fitted ? "warn" : "good"}><span>예상 마진</span><b>{est.margin === null ? "-" : `${Math.round(est.margin * 100)}%`}</b>
                  <small>{est.margin === null ? "가격 미공개" : `순이익 ${Math.round((est.net / est.revenue) * 100)}%`}</small></div>
              </div>
              <div className="tbl"><table className="rp-mm rp-roles">
                <thead><tr><th>역할 (수행 계획)</th><th>등급</th><th>인원</th><th>투입률</th><th>필요 투입률</th><th>인건비</th></tr></thead>
                <tbody>
                  {est.table.map((x, i) => <tr key={i}><td>{x.role}<small className="mon">월 {Math.round(x.monthly / 10000).toLocaleString("ko-KR")}만원{x.wage ? " · 직종 임금" : " · 노임단가"}</small></td><td>{x.grade}</td><td>{x.heads}명</td><td>{Math.round(x.rate * 100)}%</td><td className={x.needRate > x.rate * 1.25 ? "neg" : ""}>{Math.round(x.needRate * 100)}%</td><td>{est.won(x.cost)}</td></tr>)}
                  {est.inMM > 0 && <tr className="sub"><td>└ 내부 제작 인력</td><td>회사 설정 인건비</td><td></td><td></td><td>{est.inMM}</td><td>{est.won(est.inLabor)}</td></tr>}
                  {est.inMM > 0 && <tr className="sub"><td>└ 그 외</td><td>노임단가</td><td></td><td></td><td>{est.exMM}</td><td>{est.won(est.exLabor)}</td></tr>}
                  <tr className="sum"><td>① 직접인건비</td><td></td><td>{est.heads}명</td><td>평균 {Math.round(est.avgRatePlan * 100)}%</td><td>평균 {Math.round(est.avgRateNeed * 100)}%</td><td>{est.fmt.labor}</td></tr>
                  <tr><td>② 법정부담금</td><td colSpan={4}>{est.burdenNote}</td><td>{est.fmt.burden}</td></tr>
                  <tr><td>③ 직접경비</td><td colSpan={4}>{est.model.ownFacility ? "자체 시설·장비 사용(임차 제외), 자재·외주·소모품" : "자재·장비·외주·출장 등"} + 월 고정경비 {Math.round(est.model.fixedMonthly / 10000)}만원 × {est.months}개월</td><td>{est.fmt.direct}</td></tr>
                  <tr className="sum"><td>직접원가 (①+②+③)</td><td colSpan={4}></td><td>{est.fmt.total}</td></tr>
                  {est.revenue && <>
                    <tr><td>④ 간접비</td><td colSpan={4}>회사 관리 인력·사무실 등, ①의 {Math.round(est.model.overhead * 100)}%</td><td>{est.fmt.overhead}</td></tr>
                    <tr><td>추정가격</td><td colSpan={4}>부가세 제외</td><td>{est.fmt.supply}</td></tr>
                    <tr><td>예상 매출</td><td colSpan={4}>추정가격 × 예상 낙찰률 {(est.award.rate * 100).toFixed(1)}% · {est.award.basis}</td><td>{est.fmt.revenue}</td></tr>
                    <tr className="sum"><td>영업이익 (마진)</td><td colSpan={4}>예상 매출 − 직접원가 − 간접비 ({Math.round(est.margin * 100)}%)</td><td>{est.fmt.margin}</td></tr>
                    <tr className="sub"><td>└ 예비비</td><td colSpan={4}>수정·지연 대비, 직접원가의 {Math.round(est.model.contingency * 100)}%</td><td>{est.fmt.contingency}</td></tr>
                    <tr className="sub"><td>└ 순이익</td><td colSpan={4}>영업이익 − 예비비 ({Math.round((est.net / est.revenue) * 100)}%)</td><td className={est.net < 0 ? "neg" : ""}>{est.fmt.net}</td></tr>
                  </>}
                </tbody>
              </table></div>
              {est.items?.length > 0 && (
                <div className="rp-items">
                  <h4>제안요청서에서 찾은 비용 항목 <small>체크를 끄면 원가에서 뺍니다</small></h4>
                  <div className="tbl"><table className="rp-mm rp-itemtbl">
                    <thead><tr><th></th><th>항목</th><th>근거 (제안요청서)</th><th>반영</th></tr></thead>
                    <tbody>
                      {est.items.map((x) => (
                        <tr key={x.key} className={x.off ? "off" : ""}>
                          <td><input type="checkbox" checked={!x.off} disabled={x.auto} onChange={async (e) => {
                            const offNow = new Set(a.costOff || []);
                            e.target.checked ? offNow.delete(x.key) : offNow.add(x.key);
                            try {
                              const res = await api(`/api/bids/${encodeURIComponent(b.key)}`, { method: "PATCH", body: JSON.stringify({ costOff: [...offNow] }) });
                              onLocal(b.key, { analysis: res.analysis });
                            } catch (err) { say(err.message, true); }
                          }} /></td>
                          <td><b>{x.label}</b><br /><small>{x.type === "expense" ? "외부 지출" : "추가 작업"} · {x.how}</small></td>
                          <td className="ev">{x.evidence}</td>
                          <td>{x.type === "expense" ? (x.amount ? est.won(x.amount) : "-") : (x.mm ? `+${x.mm}M/M` : "-")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table></div>
                </div>
              )}
              <p className="rp-period">
                수행기간 <b>{est.months}개월</b>
                {est.start && est.monthsSource === "문서" && est.endText
                  ? ` (계약 예정 ${new Date(est.start).toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric" })} ~ ${est.endText}, 시작일 = ${est.startBasis})`
                  : ` (${est.monthsSource})`} ·{" "}
                <button className="mini" onClick={async () => {
                  const v = window.prompt("실제 수행기간(개월)", String(est.months));
                  if (v === null) return;
                  try {
                    const res = await api(`/api/bids/${encodeURIComponent(b.key)}`, { method: "PATCH", body: JSON.stringify({ periodMonths: Number(v) }) });
                    onLocal(b.key, { analysis: res.analysis });
                    say(`수행기간 ${v}개월 적용`);
                  } catch (e) { say(e.message, true); }
                }}>기간 수정</button>
              </p>
              <p className={`rp-conf c-${est.confidence}`}>추정 신뢰도 <b>{est.confidence}</b> — {est.basis}</p>
              {est.notes.map((x, i) => <p key={i} className="rp-note">{x}</p>)}
              <p className="rp-assume">
                인건비는 적정 최대치: 책임자 고급 {est.model.rate.고급.toLocaleString("ko-KR")}원, 실무 중급 {est.model.rate.중급.toLocaleString("ko-KR")}원, 보조 초급 {est.model.rate.초급.toLocaleString("ko-KR")}원/일 × {est.model.days}일
                {est.model.custom ? " (회사 설정)" : ` (${LABOR.source})`}, 가용 인력 {est.model.teamMax}명.
                {" "}<button className="mini" onClick={() => setEditCost(!editCost)}>{editCost ? "닫기" : "원가 기준 수정"}</button>
              </p>
              {editCost && <CostEditor model={model} onSaved={(m) => { onModel(m); setEditCost(false); say("원가 기준 저장 · 전체 리포트 즉시 반영"); }} say={say} />}
            </details>
          )}

          {est && (() => {
            const p = normPayment(a.payment) || {};
            const cash = cashNeed(p, est);
            const Row = ({ k, v, ev }) => <tr><td>{k}</td><td>{v}{ev && <><br /><small className="ev">“{ev}”</small></>}</td></tr>;
            return (
              <details className="rp-fold"><summary>대금 지급 · 운영 조건 <small>{p.method || "읽은 문서에 지급 조건 없음"}</small></summary>
                
                <div className="tbl"><table className="rp-mm rp-pay">
                  <tbody>
                    <Row k="지급 방식" v={<b>{p.method || "문서에 지급 조건 없음"}</b>} />
                    <Row k="선금" v={p.advance ? (p.advance.has ? "문서에 선금 조항 있음 (아래 원문)" : "선금 미지급 (아래 원문)") : "문서에서 확인되지 않음"} ev={p.advance?.text} />
                    <Row k="기성(중간 지급)" v={p.progress ? (p.progress.period ? `${p.progress.period === 3 ? "분기별" : "월별"} 대가 지급 (아래 원문)` : "문서에 기성 조항 있음 (아래 원문)") : "문서에서 확인되지 않음"} ev={p.progress?.text} />
                    <Row k="잔금 지급 시기" v={p.final ? (p.final.days ? `검사·검수 후 ${p.final.days}일 이내 (아래 원문)` : "아래 원문 참고") : "문서에서 확인되지 않음"} ev={p.final?.text} />
                    {p.contractBond && <Row k="계약보증금" v={`${p.contractBond.pct ?? "-"}%`} ev={p.contractBond.text} />}
                    {p.warrantyBond && <Row k="하자보수보증금" v={`${p.warrantyBond.pct ?? "-"}%`} ev={p.warrantyBond.text} />}
                    {p.warrantyPeriod && <Row k="하자담보 기간" v={`${p.warrantyPeriod.months}개월`} ev={p.warrantyPeriod.text} />}
                    {p.lateFee && <Row k="지체상금" v={p.lateFee.rate ? `1일 ${p.lateFee.rate}` : "있음"} ev={p.lateFee.text} />}
                    {cash && <tr className="sum"><td>자금 선투입</td><td>대금 받기 전 회사가 먼저 쓰는 돈 약 <b>{est.won(cash.peak)}</b> (월 약 {est.won(cash.monthly)} × {cash.cycle ? `지급 주기·검수 ${Math.round(cash.cycle * 10) / 10}개월` : `${est.months}개월`}{cash.adv > 0 ? `, 선금 ${est.won(cash.adv)} 반영` : ""}) · 수령까지 약 {Math.round(cash.waitMonths * 10) / 10}개월</td></tr>}
                  </tbody>
                </table></div>
              </details>
            );
          })()}



          {a.joint?.applies && a.joint.checks?.length > 0 && (
            <details className="rp-fold"><summary>공동수급 협정 전 합의할 것 <small>{a.joint.checks.length}가지</small></summary>
              <p className="jv-note">{a.joint.note}</p>
              <ol className="jv-checks">{a.joint.checks.map((c, i) => <li key={i}>{c}</li>)}</ol>
            {a.joint.items.filter((x) => x.quote).map((x, i) => (
                <p key={i} className="jv-q"><b>{x.label}</b> “{x.quote}”</p>
              ))}
            </details>
          )}
          {risks.length > 0 && (
          <details className="rp-fold"><summary>걸리는 점 전체 <small>{risks.length}건</small></summary>
              
              <div className="tbl"><table className="rp-risk">
                <thead><tr><th>수준</th><th>항목</th><th>근거</th></tr></thead>
                <tbody>
                  {risks.map((x, i) => (
                    <tr key={i} className={x.core ? "core" : ""}>
                      <td><span className={`lv lv-${lvClass(x.level)}`}>{x.level}</span></td>
                      <td><b>{x.item}</b></td>
                      <td>{x.detail || "-"}</td>
                    </tr>
                  ))}
                </tbody>
              </table></div>
            </details>
          )}

          {(a.precheck || checklist.length > 0) && (() => {
            const pc = a.precheck || { gate: checklist.map((x, i) => ({ id: `c${i}`, item: x, evidence: [] })), prep: [] };
            const done = new Set(a.checked || []);
            const toggle = toggleCheck;
            const gateDone = pc.gate.filter((g) => done.has(g.id)).length;
            const Item = ({ x, n }) => (
              <li className={`${done.has(x.id) ? "ok" : ""} ${x.level === "block" ? "block" : ""}`}>
                <button type="button" className="pc-hit" aria-pressed={done.has(x.id)} onClick={() => toggle(x.id)}>
                  <span className="ci">{n ? <em>{n}</em> : null}<b>{x.item}</b>{x.detail && <small> — {x.detail}</small>}</span>
                </button>
                {x.evidence?.length > 0 && <ul className="ev">{x.evidence.map((e, i) => <li key={i}>“{e}”</li>)}</ul>}
              </li>
            );
            return (
              <details className="rp-fold"><summary>입찰 준비 체크리스트 <small>입찰 가능 여부 → 경영지원팀 제출 순서</small></summary>
                
                <div className="pc-step gate">
                  <h4>1단계 · 입찰 가능 여부 <small>{gateDone}/{pc.gate.length} 확인</small></h4>
                  <ul className="pc">{pc.gate.map((x) => <Item key={x.id} x={x} />)}</ul>
                </div>
                {pc.prep.length > 0 && (
                  <div className={`pc-step ${gateDone < pc.gate.length ? "locked" : ""}`}>
                    <h4>2단계 · 경영지원팀 제출 체크리스트</h4>
                    <ul className="pc">{pc.prep.map((x, i) => <Item key={x.id} x={x} n={i + 1} />)}</ul>
                  </div>
                )}
              </details>
            );
          })()}

          <details className="rp-fold"><summary>조건 · 일정</summary>
            
            <ul className="rp-brief">
              {period && <li><b>기간</b>{short(period, 50)} <Est k="period" /></li>}
              {a.presenter && <li><b>발표</b>{a.presenter}</li>}
              {has(a.evaluation) && <li><b>평가</b>{short(String(a.evaluation), 60)}</li>}
              {has(a.schedule) && <li><b>일정</b>{a.schedule.slice(0, 3).map((x) => short(x, 40)).join(" · ")}</li>}
            </ul>
          </details>
        </div>
      )}

      {r && !an.working && <details className="rp-fold"><summary>첨부 문서 <small>{(b.files || []).length}개</small></summary>
        
        <a className="btn" href={"/?key="+encodeURIComponent(b.key)}>진행 현황</a>
        <Files files={b.files || []} detailUrl={b.url} loading={an.working} />
        {fs.length > 0 && (
          <ul className="fstat">
            {fs.map((x, i) => (
              <li key={i} className={/읽음/.test(x.status) ? "ok" : "ng"}>
                <span>{/읽음/.test(x.status) ? "✓" : /(받기 실패|읽기 실패|시간 초과|읽기 오류)/.test(x.status) ? "↻" : "✕"}</span>{x.name} — {x.status}{/(받기 실패|읽기 실패|시간 초과|읽기 오류)/.test(x.status) ? " · 읽을 때까지 자동 재시도" : ""}
              </li>
            ))}
          </ul>
        )}
      </details>}

      {r && !an.working && <footer className="rp-foot">
        <span className="rp-src">
          {a?.sources?.length ? `분석 근거: ${a.sources.join(", ")}` : r ? "첨부를 읽지 못해 공고 정보로만 판단" : ""}
          {r && <button className="mini" onClick={() => an.retry(true)} disabled={an.working}>{an.working ? "재분석 진행 중" : "다시 분석"}</button>}
        </span>
        <Stamps bid={b} onUpdate={onUpdate} an={an} say={say} section={section} />
      </footer>}
    </article>
  );
}

/** 불참 사유: 고르기 전에는 불참이 확정되지 않음 */
const PASS_REASONS = [
  ["qual", "참가 자격 미충족", "업종 등록·실적·지역·인력 요건"],
  ["profit", "수익성 부족", "예산 대비 원가·마진이 맞지 않음"],
  ["capacity", "일정·인력 부족", "다른 사업과 겹치거나 투입 인력이 없음"],
  ["fit", "주력 분야 아님", "회사가 하는 일·강점과 거리가 멂"],
  ["terms", "요구 조건 부담", "과업량·기간·발표·대금 조건 등이 과함"],
];
function PassDialog({ bid: b, onClose, onConfirm }) {
  const [pick, setPick] = useState("");
  const [etc, setEtc] = useState("");
  useEffect(() => {
    const k = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  const reason = pick === "etc" ? etc.trim() : (PASS_REASONS.find((r) => r[0] === pick) || [])[1];
  return (
    <div className="dlg-back" onClick={onClose}>
      <div className="dlg" role="dialog" aria-modal="true" aria-label="불참 사유" onClick={(e) => e.stopPropagation()}>
        <h3>불참 사유 선택</h3>
        <p className="dlg-sub">{b.title}</p>
        <div className="reasons">
          {PASS_REASONS.map(([id, label, hint]) => (
            <button key={id} type="button" className={`reason ${pick === id ? "on" : ""}`} onClick={() => setPick(id)}>
              <b>{label}</b><small>{hint}</small>
            </button>
          ))}
          <button type="button" className={`reason ${pick === "etc" ? "on" : ""}`} onClick={() => setPick("etc")}>
            <b>기타</b><small>직접 입력</small>
          </button>
          {pick === "etc" && <input className="field" autoFocus placeholder="불참 사유" value={etc} onChange={(e) => setEtc(e.target.value)} maxLength={80} />}
        </div>
        <div className="dlg-act">
          <button type="button" className="btn" onClick={onClose}>취소</button>
          <button type="button" className="btn primary" disabled={!reason} onClick={() => onConfirm(reason)}>불참 확정</button>
        </div>
      </div>
    </div>
  );
}

function Stamps({ bid: b, onUpdate, an, say, section }) {
  const [asking, setAsking] = useState(false); // 불참 사유 선택 창
  // 신규 공고: 검토만 (누르면 분석 시작)
  if (section === "bids") {
    return (
      <div className="stamps solo" aria-label="검토">
        <button className="stamp review" title="검토·분석으로 보내고 원가·일정 분석 시작"
          onClick={() => { onUpdate(b.key, { status: "review" }); say("검토·분석으로 이동 · 분석 시작 · 완료 후 참여·불참 선택"); an.retry(false); }}>
          검토
        </button>
        <span className="stamp-hint">누르면 분석</span>
      </div>
    );
  }
  return (
    <div className="stamps" aria-label="검토 상태">
      {STAMPS.filter(([id]) =>
        // 검토·분석: 참여·불참 / 참여: 참여(해제)·불참
        id !== "review"
      ).map(([id, label]) => {
        const on = b.status === id;
        return (
          <button
            key={id} className={`stamp ${id} ${on ? "on" : ""}`} aria-pressed={on}
            title={on ? `${label} 해제` : `${label}(으)로 표시`}
            onClick={() => {
              if (id === "pass") { setAsking(true); return; } // 사유를 골라야 확정
              // 참여 해제는 검토·분석으로 되돌림
              onUpdate(b.key, { status: on ? (id === "join" ? "review" : "new") : id });
              if (!on && id === "join") say("참여로 이동");
              if (!on && id === "review") {
                say("검토·분석 추가 · 분석 시작");
                an.retry(false);
              }
            }}
          >
            {label}
          </button>
        );
      })}
      {asking && (
        <PassDialog bid={b} onClose={() => setAsking(false)} onConfirm={(reason) => {
          const prev = { status: b.status, memo: b.memo || "" };
          setAsking(false);
          onUpdate(b.key, { status: "pass", memo: `불참 사유: ${reason}` });
          say(`불참 처리 (${reason})`, false, () => onUpdate(b.key, prev));
        }} />
      )}
    </div>
  );
}

function BidRow({ bid: b, onUpdate, an, focused, detail, say, section }) {
  const d = dday(b.close_at);
  const revised = String(b.bid_ord || "").replace(/0/g, "") !== "";

  return (
    <article id={`bid-${b.key}`} className={`bid st-${b.status} ${focused ? "focused" : ""}`}>
      <div className={`dday ${d.tone}`} title={`입찰마감 ${when(b.close_at)}`}>
        <b>{d.big}</b>
        <small>{d.small || when(b.close_at).replace(/\s\d{2}:\d{2}$/, "")}</small>
      </div>

      <div className="body">
        <a className="title" href={b.url} target="_blank" rel="noreferrer">
          {revised && <span className="revised">정정</span>}
          {b.title}
        </a>
        <div className="meta">
          <span>{clientOf(b)}{/조달청/.test(b.org || "") && b.demand_org ? " (조달청 대행)" : ""}</span>
          <span className="price" title={b.price ? `${b.price.toLocaleString("ko-KR")}원` : ""}>{money(b.price)}</span>
          <span>마감 {when(b.close_at)}</span>
          {b.region && b.region !== "전국" && <span className="region">참가지역 {b.region}</span>}
          <span>게시 {at(b.posted_at)}</span>
        </div>
        <div className="chips">
          {b.companyFit&&<span className="chip by-rule">{b.companyFit.budget.label} · {b.companyFit.decision}</span>}
          {b.keywords.map((k) => <span key={k} className="chip by-rule">{k}</span>)}
        </div>

        <Files files={b.files || []} detailUrl={b.url} loading={an.working} />
        {detail && <Review bid={b} an={an} />}
      </div>

      <Stamps bid={b} onUpdate={onUpdate} an={an} say={say} section={section} />
    </article>
  );
}
