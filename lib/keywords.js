import { db } from "./supabase";
import {TARGET_KEYWORDS,EXCLUDE_KEYWORDS} from './company-policy.mjs';

export const randomTopic = () =>
  "bid-" + Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => b.toString(36).padStart(2, "0")).join("").slice(0, 16);

const uniq = (arr) => [...new Set(arr.map((s) => String(s).trim()).filter(Boolean))];

/**
 * 키워드 설정 1건을 돌려준다.
 * - 규칙이 없으면 새로 만들고
 * - 여러 개면 키워드를 하나로 합친 뒤 나머지는 지우고
 * - 예시 채널 이름(change-me)이면 새 이름으로 바꾼다
 */
export async function getSettings() {
  const supa = db();
  const { data: rules, error } = await supa.from("rules").select("*").order("id");
  if (error) throw error;

  if (!rules.length) {
    const { data, error: e } = await supa
      .from("rules")
      .insert({ name: "키워드 알림", topic: randomTopic(), include: TARGET_KEYWORDS, exclude: EXCLUDE_KEYWORDS, tags:['servc'], active: true })
      .select()
      .single();
    if (e) throw e;
    return data;
  }

  const [main, ...rest] = rules;
  const patch = {};
  if (rest.length) {
    patch.include = uniq(rules.flatMap((r) => r.include));
    patch.exclude = uniq(rules.flatMap((r) => r.exclude));
  }
  if (main.name !== "키워드 알림") patch.name = "키워드 알림";
  if (!main.topic || main.topic.includes("change-me")) patch.topic = randomTopic();

  if (!Object.keys(patch).length) return main;
  const { data, error: e2 } = await supa.from("rules").update(patch).eq("id", main.id).select().single();
  if (e2) throw e2;
  if (rest.length) await supa.from("rules").delete().in("id", rest.map((r) => r.id));
  return data;
}

const norm = (s) => String(s || "").toLowerCase().replace(/\s+/g, "");

/** 키워드·제외어·수집할 업무구분 저장. 새로 추가된 키워드는 최근 30일 공고를 바로 찾아 채운다 */
export async function saveSettings({ include, exclude, kinds }) {
  const supa = db();
  const cur = await getSettings();
  const patch = {};
  if (Array.isArray(include)) patch.include = uniq(include).slice(0, 100);
  if (Array.isArray(exclude)) patch.exclude = uniq(exclude).slice(0, 100);
  if (Array.isArray(kinds)) patch.tags = uniq(kinds).slice(0, 4);
  const { data, error } = await supa.from("rules").update(patch).eq("id", cur.id).select().single();
  if (error) throw error;
  const added = (data.include || []).filter((w) => !(cur.include || []).some((x) => norm(x) === norm(w)));
  return { settings: data, added };
}

/**
 * 새 키워드로 최근 30일 공고를 찾아 '신규'로 담는다 (알림 없음, 이미 있는 공고는 그대로)
 * 단어×업무구분마다 동시에 찾고, 시간 안에 못 끝낸 조합은 failed로 돌려준다 → 화면이 다시 요청
 * pairs: [[단어, 업무구분], ...] (없으면 words × 수집 대상 전부)
 * → { filled, failed: [[단어, 업무구분], ...] }
 */
export async function backfillKeywords(words, settings, { pairs = null, budgetMs = 40000 } = {}) {
  const { searchBids, KINDS, withKindTag } = await import("./g2b");
  const supa = db();
  const kinds = (settings.tags || []).length ? settings.tags : KINDS.map((k) => k.key);
  const ex = (settings.exclude || []).map(norm).filter(Boolean);
  const todo = pairs?.length ? pairs : words.flatMap((w) => kinds.map((k) => [w, k]));
  const rows = new Map();
  const failed = [];
  const late = (ms) => new Promise((_, no) => setTimeout(() => no(new Error("시간 초과")), ms));
  await Promise.all(todo.map(async ([w, k]) => {
    try {
      const list = await Promise.race([searchBids(w, { kind: k, days: 30 }), late(budgetMs)]);
      for (const r of list) {
        if (ex.some((x) => norm(r.title).includes(x))) continue;
        const prev = rows.get(r.key);
        rows.set(r.key, { ...r, keywords: [...new Set([...(prev?.keywords || []), w])] });
      }
    } catch (e) { failed.push([w, k]); console.error("키워드 채우기 지연", w, k, e?.message); }
  }));
  // 못 끝낸 조합은 기록해 두고 10분마다 수집할 때 다시 채운다 (성공한 조합은 기록에서 지움)
  try {
    const key = (x) => `${x[0]}|${x[1]}`;
    const done = new Set(todo.map(key));
    const { data: cur } = await supa.from("app_settings").select("value").eq("key", "fill_pending").maybeSingle();
    const prev = cur?.value ? JSON.parse(cur.value) : [];
    const next = [...prev.filter((x) => !done.has(key(x))), ...failed];
    if (next.length || prev.length) await supa.from("app_settings").upsert({ key: "fill_pending", value: JSON.stringify(next) });
  } catch {}
  if (!rows.size) return { filled: 0, failed };
  const keys = [...rows.keys()];
  const { FRESH_START, RESET_FIELDS } = await import("./fresh");
  // 초기화 이후에 담긴 공고만 '이미 있음'으로 본다 (예전 데이터는 새로 담음)
  const { data: have } = await supa.from("bids").select("key").in("key", keys).gte("updated_at", FRESH_START);
  const known = new Set((have || []).map((x) => x.key));
  const fresh = [...rows.values()].filter((r) => !known.has(r.key)).map((r) => withKindTag({
    ...r, ...RESET_FIELDS, matched_rules: ["키워드"], notified_rule_ids: [settings.id], updated_at: new Date().toISOString(),
  }));
  if (fresh.length) {
    const { error } = await supa.from("bids").upsert(fresh, { onConflict: "key" });
    if (error) throw error;
  }
  return { filled: fresh.length, failed };
}

/** 예전에 못 채운 키워드 조합을 다시 채운다 (수집할 때마다 호출) */
export async function retryPendingFill(budgetMs = 15000) {
  const supa = db();
  const { data: cur } = await supa.from("app_settings").select("value").eq("key", "fill_pending").maybeSingle();
  const prev = cur?.value ? JSON.parse(cur.value) : [];
  if (!prev.length) return null;
  const settings = await getSettings();
  const live = prev.filter(([w]) => (settings.include || []).includes(w)); // 지운 단어는 버림
  if (!live.length) { await supa.from("app_settings").upsert({ key: "fill_pending", value: "[]" }); return null; }
  return backfillKeywords([], settings, { pairs: live, budgetMs });
}
