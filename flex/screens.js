function description(d) {
  const r = get(d),
    rest = restAt(state, d);
  return [
    rest ? "登録した休薬期間" : "",
    taken(r)
      ? "服薬済み　" + (r.date ? fmt(r.date) : "実日不明") + " " + (r.time || "時刻不明")
      : r.status,
    ...r.extra.map((x) => "追加記録　" + x.date + " " + x.time),
    r.blood === true ? "出血あり" : r.blood === false ? "出血なし" : "",
    r.symptoms.join("・"),
    r.memo,
  ]
    .filter(Boolean)
    .join("\n");
}
const taken = (r) => doses(r) > 0;
function inspectDay(d) {
  if (current === "month") {
    selected = d;
    calendar(false);
    return;
  }
  dialog(fmt(d) + " 分", description(d), d <= today ? [["記録を編集", () => openEditor(d)]] : []);
}
// A scroll or pointer cancellation must never open the editor.
function bindDay(node, day) {
  let timer,
    held = false;
  const stop = () => clearTimeout(timer);
  node.onpointerdown = (event) => {
    held = false;
    if (day > today) return;
    const { clientX, clientY } = event;
    node.onpointermove = (e) => {
      if (Math.hypot(e.clientX - clientX, e.clientY - clientY) > 9) stop();
    };
    timer = setTimeout(() => {
      held = true;
      openEditor(day);
    }, 550);
  };
  node.onpointerup = node.onpointerleave = node.onpointercancel = stop;
  node.oncontextmenu = (e) => e.preventDefault();
  node.onclick = (e) => {
    if (!held || e.detail === 0) inspectDay(day);
    held = false;
  };
}

function calendar(weekly) {
  const grid = find(weekly ? "#week" : "#calendar"),
    start = state.settings.week;
  const base = weekly ? today : month + "-01",
    off = (weekDay(base) + 7 - start) % 7;
  const next = add(base, 32).slice(0, 7) + "-01";
  grid.replaceChildren();
  for (let i = 0; i < 7; i++) grid.append(element("small", weekNames[(i + start) % 7]));
  if (!weekly) {
    find("#ym").value = month;
    for (let i = 0; i < off; i++) grid.append(element("div"));
  }
  for (const d of span(weekly ? add(base, -off) : base, weekly ? 7 : gap(next, base))) {
    const r = get(d),
      cell = element("button", Number(d.slice(8)));
    cell.dataset.day = d;
    if (taken(r)) cell.classList.add("taken");
    if (restAt(state, d) || r.status === "休薬") cell.classList.add("rest");
    if (d === today) cell.classList.add("today");
    if (!weekly && selected === d) cell.classList.add("selected");
    const marks = element("span", "", "marks");
    if (r.blood) marks.append(find("#moon").content.cloneNode(true));
    if (r.memo || r.symptoms.length) marks.append(find("#paper").content.cloneNode(true));
    cell.append(marks);
    cell.setAttribute("aria-label", fmt(d) + " " + description(d));
    bindDay(cell, d);
    grid.append(cell);
  }
  if (!weekly) {
    const panel = find("#detail");
    panel.replaceChildren(
      element("h2", fmt(selected) + " 分"),
      element("p", description(selected)),
    );
    if (selected <= today) row(panel, "記録を編集", () => openEditor(selected));
  }
}
function move(d) {
  if (!dateOK(d)) return;
  month = d.slice(0, 7);
  selected = d;
  go("month");
}
function cyclesView() {
  const c = cycle(state, today),
    rows = history(state, today),
    stats = find("#stats"),
    panel = find("#history");
  find("#progress").textContent = c.rest
    ? "休薬中"
    : fmt(c.start) + " 〜 " + fmt(today) + "　" + c.no + "日目";
  stats.replaceChildren();
  panel.replaceChildren();
  const nums = summarize(rows);
  ["平均", "最長", "最短"].forEach((x, i) => {
    const cell = element("div");
    cell.append(element("small", x), element("br"), element("strong", nums[i]), " 日");
    stats.append(cell);
  });
  find("#basis").textContent =
    "終了した" + rows.filter((r) => r.valid).length + "周期を集計。進行中・要確認は除外。";
  let year = "",
    group;
  for (const r of rows) {
    if (year !== r.start.slice(0, 4)) {
      year = r.start.slice(0, 4);
      group = element("details");
      group.open = year === today.slice(0, 4);
      group.append(element("summary", year + "年"));
      panel.append(group);
    }
    const f = r.end.startsWith(year) ? md : fmt,
      item = element("details"),
      title = element("summary"),
      line = element("div", f(r.start) + " 〜 " + f(r.end), "period");
    line.append(element("span", r.valid ? r.length + "日間" : "要確認"));
    title.append(line);
    item.append(title, element("p", "休薬　" + fmt(r.rest.from) + " 〜 " + fmt(r.rest.to)));
    group.append(item);
  }
}
function sheetView() {
  const st = state.stock,
    grid = find("#pack");
  find("#inventory").replaceChildren(
    "残り " + st.left + "錠",
    element("span", "未開封 " + st.packs + "シート"),
  );
  find("#periods span").textContent = "詳細 〉";
  find("#stockHint").textContent = st.review
    ? "過去の変更があります。実物と残数を照合してください。"
    : "空欄は初期設定前の使用分です。";
  grid.replaceChildren();
  tabletDates(state, today).forEach((d, i) => {
    const b = element("button", d ? md(d) : "—");
    b.append(
      element("i", "", "pill " + (st.slots[i] ? "" : "full") + (d === today ? " target" : "")),
    );
    if (d) bindDay(b, d);
    else b.disabled = true;
    grid.append(b);
  });
  find("#cover").hidden = st.left !== 0;
  find("#openPack").textContent = st.packs ? "次のシートを開ける" : "在庫管理を開く";
}
function showNotice(n) {
  if (!n) return;
  if (n.plan || n.review) {
    dialog(
      n.reason,
      n.plan
        ? fmt(n.plan.from) + " 〜 " + fmt(n.plan.to) + "\n再開予定 " + fmt(add(n.plan.to, 1))
        : "記録と処方時の指示を確認してください。判断に迷う場合は処方医・薬剤師にご相談ください。",
      [
        ["カレンダーを開く", () => move(today)],
        ["休薬設定", editRests],
      ],
    );
    return;
  }
  dialog(
    n.reason,
    "休薬予定　" +
      fmt(n.from) +
      " 〜 " +
      fmt(n.to) +
      "\n再開予定　" +
      fmt(add(n.to, 1)) +
      "\n処方時の指示と照合してください。",
    [
      [
        "休薬予定を登録",
        () => {
          if (commit((s) => s.rests.push({ from: n.from, to: n.to, reason: n.reason }), true))
            refresh();
        },
      ],
      ["記録を見直す", () => move(today)],
    ],
    true,
  );
}
function afterChange(d) {
  refresh();
  const n = notice(state, today);
  if (n && !n.plan) showNotice(n);
  else if (d < today && get(d).blood && !restAt(state, d)) {
    for (const key of [d, add(d, 1), add(d, 2)]) {
      if (key >= today) break;
      if (span(add(key, -2), 3).every((x) => get(x).blood)) {
        dialog(
          "過去の出血記録を確認",
          fmt(key) +
            "までの3日間に出血の記録があります。実績は変更していません。判断に迷う場合は処方医・薬剤師に確認してください。",
        );
        break;
      }
    }
  }
}
function homeView() {
  const c = cycle(state, today),
    r = get(today),
    st = state.stock,
    p = state.settings,
    n = notice(state, today);
  const info = find("#cycleInfo"),
    take = find("#take"),
    stock = find("#stock"),
    alertBar = find("#alert");
  find("#dayTitle").textContent =
    Number(today.slice(5, 7)) +
    "月" +
    Number(today.slice(-2)) +
    "日（" +
    weekNames[weekDay(today)] +
    "）";
  find("#year").textContent = today.slice(0, 4) + "年";
  calendar(true);
  info.replaceChildren();
  find("#dayCard").classList.toggle("pause", !!c.rest);
  if (c.rest) {
    const { from, to } = c.rest,
      len = gap(to, from) + 1,
      days = element("div", "", "days");
    info.append(headerRow("休薬中", gap(today, from) + 1 + "日目 / " + len + "日間"));
    if (len <= 4)
      for (const d of span(from, len)) {
        const item = element("span", Number(d.slice(8)) + "日", d === today ? "here" : "");
        item.append(element("br"), element("small", gap(d, from) + 1 + "日目"));
        days.append(item);
      }
    info.append(
      days,
      headerRow("再開予定", fmt(add(to, 1)) + "　あと" + (gap(to, today) + 1) + "日"),
    );
  } else {
    const line = headerRow("今回の周期", "日目");
    line.lastChild.prepend(element("strong", c.no + " "));
    info.append(line);
  }
  alertBar.hidden = !n;
  if (n) {
    alertBar.textContent = "ⓘ　" + n.reason + " 〉";
    alertBar.onclick = () => showNotice(n);
  }
  const warn = st.review || (p.threshold && st.left + 28 * st.packs <= p.threshold);
  stock.classList.toggle("warn", !!warn);
  stock.textContent =
    (warn ? "ⓘ　" : "") +
    "残り " +
    st.left +
    "錠 ＋ " +
    st.packs +
    "シート　" +
    (st.review ? "要確認" : "在庫") +
    " 〉";
  take.hidden = find("#state").hidden = !!c.rest;
  find("#state").replaceChildren("今日の分　" + r.status, element("small", "予定　" + p.time));
  take.classList.toggle("done", taken(r));
  take.textContent = taken(r)
    ? "✓　" + (r.time || "時刻不明") + "　服薬済み　〉"
    : n || r.status !== "未記録"
      ? "今日の記録を確認"
      : "服薬を記録する";
  find("#toggle").checked = !!r.blood;
  find("#health").replaceChildren(
    "体調",
    element("span", (r.symptoms.join("・") || "症状を選ぶ") + " 〉"),
  );
  find("#note").replaceChildren("備考", element("span", (r.memo || "書き込む") + " 〉"));
  find("#reminder").hidden = !p.remind || gap(today, state.lastExport || state.tracking) < p.remind;
}
let editing, origin, draft, initial;
function readForm() {
  const status = fields.status.value,
    used = status === "服薬済み";
  return {
    status,
    date: used ? fields.date.value : "",
    time: used ? fields.time.value : "",
    blood: draft.blood,
    symptoms: all("#chips [aria-pressed=true]").map((b) => b.textContent),
    memo: fields.memo.value,
    extra: used ? draft.extra : [],
  };
}
function dirty() {
  return current === "edit" && JSON.stringify(readForm()) !== initial;
}
function updateForm() {
  const r = readForm();
  find("#actual").hidden = find("#extras").hidden = !taken(r);
  find("#vtarget").textContent = fmt(editing);
  find("#vstatus").textContent = r.status;
  find("#vdate").textContent = r.date ? fmt(r.date) : "実日不明";
  find("#vtime").textContent = r.time || "時刻不明";
  const note = find("#dateNote");
  note.hidden = !taken(r) || !r.date || r.date === editing;
  note.textContent = "カレンダーには " + fmt(editing) + " 分として表示します";
  find("#bloodLabel").textContent = r.blood ? "あり" : "なし";
  find("#count").textContent = r.symptoms.length + "件選択";
}
function extraView() {
  const box = find("#extras");
  box.replaceChildren();
  draft.extra.forEach((x, i) => {
    input(box, "追加の実日", "date", x.date, (v) => (x.date = v));
    input(box, "時刻", "time", x.time, (v) => (x.time = v));
    row(box, "追加記録を削除", () => {
      draft.extra.splice(i, 1);
      extraView();
    });
  });
  row(box, "実際に服用した分を追加", () => {
    if (confirm("追加服用の推奨ではありません。実際にもう1錠服用した記録を追加しますか？")) {
      draft.extra.push({ date: editing, time: clock() });
      extraView();
    }
  });
}
function openEditor(d) {
  if (d > today || current === "edit") return;
  origin = current;
  loadEditorDay(d);
}
function loadEditorDay(d) {
  fields.target.max = fields.date.max = today;
  editing = d;
  draft = structuredClone(get(d));
  fields.target.value = d;
  for (const k of ["status", "date", "time", "memo"]) fields[k].value = draft[k];
  fields.blood.checked = !!draft.blood;
  const chips = find("#chips");
  chips.replaceChildren();
  const p = state.settings;
  for (const name of new Set([
    ...p.symptoms.filter((x) => !p.hidden.includes(x)),
    ...draft.symptoms,
  ])) {
    const chip = button(name, () => {
      chip.setAttribute("aria-pressed", chip.getAttribute("aria-pressed") !== "true");
      updateForm();
    });
    chip.setAttribute("aria-pressed", draft.symptoms.includes(name));
    chips.append(chip);
  }
  extraView();
  updateForm();
  initial = JSON.stringify(readForm());
  go("edit");
}
function initEditor() {
  fields.target.onchange = () => {
    const d = fields.target.value;
    if (
      !dateOK(d) ||
      d > today ||
      d === editing ||
      (dirty() && !confirm("未保存の変更を破棄して、" + fmt(d) + " の記録を開きますか？"))
    ) {
      fields.target.value = editing;
      return;
    }
    if (origin === "month") {
      selected = d;
      month = d.slice(0, 7);
    }
    loadEditorDay(d);
  };
  fields.date.required = false;
  fields.date.max = today;
  fields.status.onchange = () => {
    if (fields.status.value === "服薬済み" && !fields.date.value) fields.date.value = editing;
    updateForm();
  };
  form.oninput = () => {
    if (fields.blood.checked !== !!draft.blood) draft.blood = fields.blood.checked;
    updateForm();
  };
  find("#cancel").onclick = () => {
    if (!dirty() || confirm("変更を破棄しますか？")) go(origin);
  };
  window.addEventListener("beforeunload", (e) => {
    if (dirty()) {
      e.preventDefault();
      e.returnValue = "";
    }
  });
  form.onsubmit = (e) => {
    e.preventDefault();
    const r = readForm();
    if (taken(r) && r.blood === null && !taken(get(editing))) r.blood = false;
    if (
      r.status === "休薬" &&
      get(editing).status !== "休薬" &&
      !confirm(
        "この日だけを休薬実績として記録します。複数日の予定は設定から登録できます。続けますか？",
      )
    )
      return;
    if (r.extra.some((x) => x.date > today)) return alert("追加分の日付を確認してください。");
    if (doses(get(editing)) > doses(r) && !confirm("服薬記録を取り消しますか？")) return;
    if (commit((s) => updateDay(s, editing, r), false)) {
      go(origin);
      afterChange(editing);
    }
  };
}
function register() {
  all("nav button").forEach((b, i) => (b.onclick = () => go(tabs[i])));
  find("#today").onclick = () => move(today);
  find("#next").onclick = () => move(add(month + "-01", 32).slice(0, 7) + "-01");
  find("#prev").onclick = () => move(add(month + "-01", -1).slice(0, 7) + "-01");
  find("#ym").onchange = (e) => move(e.target.value + "-01");
  find("#take").onclick = () => {
    if (localDay() !== today) {
      rollover();
      return;
    }
    const r = get(today);
    if (r.status !== "未記録" || notice(state, today)) return openEditor(today);
    if (
      commit((s) =>
        updateDay(s, today, {
          ...r,
          status: "服薬済み",
          date: today,
          time: clock(),
          blood: r.blood ?? false,
        }),
      )
    )
      afterChange(today);
  };
  find("#toggle").onchange = (e) => {
    if (commit((s) => updateDay(s, today, { ...get(today), blood: e.target.checked })))
      afterChange(today);
    else refresh();
  };
  find("#health").onclick = find("#note").onclick = () => openEditor(today);
  find("#stock").onclick = find("#back").onclick = () => go("sheet");
  find("#periods").onclick = () => go("cycles");
  find("#add").onclick = manageStock;
  find("#reminder").onclick = manageData;
  find("#openPack").onclick = () => {
    if (state.stock.left) return;
    if (!state.stock.packs) return manageStock();
    if (
      commit((s) => {
        s.stock = makeStock(28, s.stock.packs - 1, taken(get(today)) ? add(today, 1) : today);
      }, true)
    )
      refresh();
  };
}
function rollover() {
  if (today === localDay()) return;
  modal.close();
  today = localDay();
  selected = today;
  month = today.slice(0, 7);
  refresh();
}
initEditor();
register();
try {
  snapshot = localStorage.getItem(KEY);
  if (snapshot) {
    state = validate(JSON.parse(snapshot));
    go("home");
  } else setup();
} catch (e) {
  find("main").hidden = find("nav").hidden = true;
  error(new Error("保存データを開けません。上書きを停止しました。" + e.message));
  find("#problem").append(button("正常なJSONから復元", () => loadFile(false)));
}
document.addEventListener("visibilitychange", rollover);
setInterval(rollover, 30000);
if ("serviceWorker" in navigator && location.protocol !== "file:")
  navigator.serviceWorker.register("./sw.js").catch(error);
