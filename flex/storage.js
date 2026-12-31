"use strict";
const KEY = "flex-v1:" + location.pathname.replace(/index\.html$/, "");
const dateOK = (d) =>
  typeof d === "string" &&
  /^(19|20|21)\d\d-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  add(d, 0) === d;
const timeOK = (t) => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);
const object = (x) => x && typeof x === "object" && !Array.isArray(x);
const integer = (x) => Number.isSafeInteger(x) && x >= 0;
const strings = (x) => Array.isArray(x) && x.every((v) => typeof v === "string");
function guard(ok) {
  if (!ok) throw Error("データ形式・日付・バージョンを確認してください。変更は保存していません。");
}
function validateDays(days) {
  guard(object(days));
  for (const [day, r] of Object.entries(days)) {
    guard(
      dateOK(day) && object(r) && ["未記録", "服薬済み", "飲み忘れ", "休薬"].includes(r.status),
    );
    guard(
      [true, false, null].includes(r.blood) && strings(r.symptoms) && typeof r.memo === "string",
    );
    guard((r.date === "" || dateOK(r.date)) && (r.time === "" || timeOK(r.time)));
    guard(Array.isArray(r.extra) && r.extra.every((x) => dateOK(x.date) && timeOK(x.time)));
    if (!doses(r)) guard(!r.extra.length && !r.date && !r.time);
  }
}
function validate(s) {
  guard(s?.version === 1 && dateOK(s.start) && dateOK(s.tracking) && s.start <= s.tracking);
  validateDays(s.days);
  const p = s.settings,
    k = s.stock;
  guard(
    p &&
      strings(p.symptoms) &&
      strings(p.hidden) &&
      integer(p.week) &&
      p.week < 7 &&
      integer(p.threshold) &&
      integer(p.remind) &&
      timeOK(p.time),
  );
  guard(
    k &&
      dateOK(k.anchor) &&
      integer(k.left) &&
      integer(k.packs) &&
      strings(k.slots) &&
      k.slots.length === 28 &&
      k.slots.filter((x) => !x).length === k.left &&
      k.slots.every((x) => !x || x === "used" || dateOK(x)),
  );
  guard(
    k.slots.every(
      (d) =>
        !d ||
        d === "used" ||
        (d >= k.anchor && k.slots.filter((v) => v === d).length <= doses(record(s, d))),
    ),
  );
  guard(
    object(k.holes) &&
      Object.entries(k.holes).every(
        ([d, ids]) =>
          dateOK(d) && Array.isArray(ids) && ids.every((i) => integer(i) && k.slots[i] === ""),
      ) &&
      typeof k.review === "boolean",
  );
  guard(Array.isArray(s.rests) && (s.lastExport === "" || dateOK(s.lastExport)));
  s.rests.forEach((r, i) => {
    guard(dateOK(r.from) && dateOK(r.to) && gap(r.to, r.from) >= 0 && typeof r.reason === "string");
    guard(!s.rests.slice(0, i).some((x) => x.to >= r.from && x.from <= r.to));
  });
  guard(!Object.keys(s.days).some((d) => doses(s.days[d]) && restAt(s, d)));
  return s;
}
function save(next, backup = false) {
  validate(next);
  const old = localStorage.getItem(KEY);
  if (old !== snapshot) throw Error("ほかの画面で変更されました。再読み込みしてください。");
  if (backup && old) localStorage.setItem(KEY + ":before", old);
  const raw = JSON.stringify(next);
  localStorage.setItem(KEY, raw);
  snapshot = raw;
  return next;
}
function mergeHistory(s, input) {
  guard(input?.type === "history" && input.version === 1);
  validateDays(input.days);
  const conflicts = [],
    fresh = {};
  for (const [d, r] of Object.entries(input.days)) {
    if (d >= s.stock.anchor || (doses(r) && restAt(s, d))) conflicts.push(d);
    else if (s.days[d]) {
      if (
        ["date", "time", "status", "symptoms", "memo", "blood", "extra"].some(
          (k) => JSON.stringify(s.days[d][k]) !== JSON.stringify(r[k]),
        )
      )
        conflicts.push(d);
    } else fresh[d] = r;
  }
  return { conflicts, fresh };
}
function csv(s) {
  const quote = (x) =>
    '"' +
    String(x)
      .replace(/^[=+@\-\t\r]/, "'$&")
      .replaceAll('"', '""') +
    '"';
  return (
    "\uFEFF" +
    [
      ["対象日", "状態", "実際の日付", "時刻", "出血", "体調", "備考", "追加記録"],
      ...Object.keys(s.days)
        .sort()
        .map((d) => {
          const r = s.days[d];
          return [
            d,
            r.status,
            r.date,
            r.time,
            r.blood === null ? "" : r.blood ? "あり" : "なし",
            r.symptoms.join("・"),
            r.memo,
            r.extra.map((x) => x.date + " " + x.time).join(" / "),
          ];
        }),
    ]
      .map((row) => row.map(quote).join(","))
      .join("\r\n")
  );
}
