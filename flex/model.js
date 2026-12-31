"use strict";
const pad = (n) => String(n).padStart(2, "0");
const localDay = (d = new Date()) =>
  [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join("-");
const clock = () => {
  const d = new Date();
  return pad(d.getHours()) + ":" + pad(d.getMinutes());
};
const add = (d, n) => new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10);
const gap = (d, s) => Math.round((Date.parse(d) - Date.parse(s)) / 86400000);
const md = (d) => d.slice(5).replace("-", "/");
const fmt = (d) => d.replaceAll("-", "/");
const span = (d, n) => Array.from({ length: n }, (_, i) => add(d, i));
const empty = () => ({
  status: "未記録",
  date: "",
  time: "",
  blood: null,
  symptoms: [],
  memo: "",
  extra: [],
});
const record = (s, d) => s.days[d] || empty();
const doses = (r) => (r.status === "服薬済み" ? 1 + r.extra.length : 0);
const restAt = (s, d) => s.rests.find((r) => d >= r.from && d <= r.to);
function ranges(s) {
  const list = s.rests.filter((r) => r.to >= s.start).map((r) => ({ ...r }));
  for (const d of Object.keys(s.days).sort()) {
    if (d >= s.start && s.days[d].status === "休薬" && !restAt(s, d)) list.push({ from: d, to: d });
  }
  return list
    .sort((a, b) => a.from.localeCompare(b.from))
    .reduce((a, r) => {
      const prev = a.at(-1);
      if (prev && add(prev.to, 1) >= r.from) prev.to = r.to > prev.to ? r.to : prev.to;
      else a.push(r);
      return a;
    }, []);
}
function cycle(s, today) {
  const pauses = ranges(s),
    past = pauses.filter((r) => r.to < today);
  const start = past.length ? add(past.at(-1).to, 1) : s.start;
  return {
    start,
    no: gap(today, start) + 1,
    rest: pauses.find((r) => r.from <= today && today <= r.to),
  };
}
function uncertain(s, from, end) {
  for (let d = from; d <= end; d = add(d, 1)) {
    if (d < s.tracking && d >= s.start && !s.days[d]) continue;
    if (doses(record(s, d)) !== 1) return true;
  }
  return false;
}
function history(s, today) {
  // Import only demonstrably complete intervals before the user-defined cycle.
  const earliest = Object.keys(s.days).sort()[0] || s.start;
  let start = earliest < s.start ? earliest : s.start,
    rows = [];
  const list = ranges({ ...s, start });
  for (const r of list) {
    if (r.from >= s.start && start < s.start) start = s.start;
    if (r.from > today) break;
    const length = gap(r.from, start);
    if (length > 0)
      rows.push({
        start,
        end: add(r.from, -1),
        length,
        rest: r,
        valid:
          length <= 120 &&
          (start >= s.start || start !== earliest) &&
          !uncertain(s, start, add(r.from, -1)),
      });
    start = add(r.to, 1);
  }
  return rows.reverse();
}
function summarize(rows) {
  const ns = rows.filter((r) => r.valid).map((r) => r.length);
  return ns.length
    ? [Math.round(ns.reduce((a, b) => a + b) / ns.length), Math.max(...ns), Math.min(...ns)]
    : ["—", "—", "—"];
}
// 予定の確認候補のみ。判断や投薬指示を生成しない。
function notice(s, today) {
  const { no, rest, start } = cycle(s, today);
  if (rest || no < 1) return null;
  const check = (message) => ({ reason: message, review: true });
  const scheduled = restAt(s, add(today, 1));
  if (scheduled) return { reason: "休薬予定を確認", plan: scheduled };
  const blood = (d) => record(s, d).blood === true;
  const uncertainDose =
    uncertain(s, start, add(today, -1)) ||
    doses(record(s, today)) > 1 ||
    record(s, today).status === "飲み忘れ";
  if (no > 120) return check("120日を超えています。記録を確認");
  let hit = "";
  for (let i = 25; i <= no; i++) {
    const d = add(start, i - 1);
    if (!blood(d)) continue;
    if (i >= 25 && i <= 26 && blood(add(d, -1)) && blood(add(start, 23)))
      return check("24日目以前からの出血を確認");
    if (i >= 27 && blood(add(d, -1)) && blood(add(d, -2))) {
      hit = d;
      break;
    }
  }
  if (hit && hit < today) return check(fmt(hit) + " の連続出血を確認");
  if (uncertainDose) return check("未記録・服薬状況を確認");
  if (
    no >= 27 &&
    blood(today) &&
    [add(today, -1), add(today, -2)].some((d) => record(s, d).blood === null)
  )
    return check("出血記録の空白を確認");
  if (no === 120 || hit) {
    if (!doses(record(s, today))) return check("今日の服薬記録と休薬条件を確認");
    return {
      reason: no === 120 ? "120日目の記録を確認" : "休薬予定を確認　出血3日間",
      from: add(today, 1),
      to: add(today, 4),
    };
  }
  return null;
}
function createState(start, tracking, stock) {
  return {
    version: 1,
    start,
    tracking,
    days: {},
    rests: [],
    settings: structuredClone(defaults),
    stock,
    lastExport: "",
  };
}
// シートごとに実数を起点にし、変更差だけを反映。過去取り込みでは動かさない。
function updateDay(s, d, r) {
  const prev = record(s, d),
    st = s.stock;
  if (doses(r) && restAt(s, d))
    throw Error("登録した休薬期間と重なります。設定から期間を見直してください。");
  const diff = doses(r) - doses(prev);
  if (diff && d >= st.anchor) {
    if (diff > 0) {
      for (let i = 0; i < diff; i++) {
        if (!st.left)
          throw Error("使用中の残数は0です。記録は未保存です。在庫を確認してください。");
        const original = st.holes[d];
        const preferred = original?.pop();
        const planned = tabletDates(s, d).findIndex((x, i) => x === d && !st.slots[i]);
        const index =
          st.slots[preferred] === "" ? preferred : planned >= 0 ? planned : st.slots.indexOf("");
        for (const [key, ids] of Object.entries(st.holes)) {
          st.holes[key] = ids.filter((x) => x !== index);
          if (!st.holes[key].length) delete st.holes[key];
        }
        st.slots[index] = d;
        st.left--;
      }
    } else
      for (let i = 0; i < -diff; i++) {
        const ix = st.slots.lastIndexOf(d);
        if (ix < 0) {
          st.review = true;
          continue;
        }
        st.slots[ix] = "";
        (st.holes[d] ??= []).push(ix);
        st.left++;
      }
  } else if (diff) st.review = true;
  s.days[d] = r;
}
function makeStock(left, packs, anchor) {
  return {
    left,
    packs,
    anchor,
    slots: Array.from({ length: 28 }, (_, i) => (i < 28 - left ? "used" : "")),
    holes: {},
    review: false,
  };
}
function tabletDates(s, today) {
  const { slots, anchor } = s.stock,
    pauses = ranges(s);
  let next = anchor;
  const reserved = new Set(slots.filter((x) => x && x !== "used"));
  return slots.map((slot) => {
    if (slot === "used") return "";
    if (slot) return slot;
    while (
      pauses.some((r) => next >= r.from && next <= r.to) ||
      reserved.has(next) ||
      doses(record(s, next)) ||
      record(s, next).status === "飲み忘れ"
    )
      next = add(next, 1);
    const d = next;
    next = add(next, 1);
    return d;
  });
}
