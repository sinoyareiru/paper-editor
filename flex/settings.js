function stockPicker(parent, left = 28, packs = 0) {
  const grid = element("div", "", "grid pick");
  const remainingInput = input(parent, "使用中の残り錠数", "number", left);
  remainingInput.min = 0;
  remainingInput.max = 28;
  parent.append(element("p", "次に使う錠剤をタップして調整", "hint"), grid);
  const packInput = input(parent, "未開封シート数", "number", packs);
  packInput.min = 0;
  function paint() {
    grid.replaceChildren();
    for (let i = 0; i < 28; i++) {
      const b = button("", () => {
        remainingInput.value = 28 - i;
        paint();
      });
      b.setAttribute("aria-label", "残り" + (28 - i) + "錠");
      b.append(element("i", "", "pill " + (i >= 28 - Number(remainingInput.value) ? "full" : "")));
      grid.append(b);
    }
  }
  remainingInput.oninput = paint;
  paint();
  return () => makeStock(remainingInput.valueAsNumber, packInput.valueAsNumber, today);
}
function setup() {
  go("setup");
  const first = find("#first"),
    nth = find("#nth"),
    pause = find("#restStart");
  first.value = first.max = pause.max = today;
  first.oninput = () => {
    if (first.value) nth.value = gap(today, first.value) + 1;
  };
  pause.oninput = () => {
    nth.max = pause.value ? 124 : 120;
  };
  nth.oninput = () => {
    if (nth.valueAsNumber >= 1 && nth.valueAsNumber <= Number(nth.max))
      first.value = add(today, 1 - nth.valueAsNumber);
  };
  const stock = stockPicker(find("#stockInit"));
  find("#initial").onsubmit = (e) => {
    e.preventDefault();
    if (pause.value && (pause.value <= first.value || gap(today, pause.value) > 3))
      return window.alert("休薬中の開始日と今回の開始日を確認してください。");
    try {
      const next = createState(first.value, today, stock());
      if (pause.value)
        next.rests.push({ from: pause.value, to: add(pause.value, 3), reason: "初期設定" });
      state = save(next);
      go("home");
    } catch (e) {
      error(e);
    }
  };
  find("#restoreFirst").onclick = () => loadFile(false);
}
function manageStock() {
  const panel = dialog("在庫管理", "未開封シートを追加します。");
  for (const n of [1, 2, 3])
    row(panel, "＋ " + n + " シート", () => {
      if (
        confirm("未開封を " + (state.stock.packs + n) + " シートにしますか？") &&
        commit((s) => {
          s.stock.packs += n;
        })
      ) {
        modal.close();
        refresh();
      }
    });
  row(panel, "残数を実物に合わせる", () => {
    const area = dialog(
      "在庫を訂正",
      "今日の記録を含めた実数を入力。以前の錠剤位置は退避されます。",
    );
    const stock = stockPicker(area, state.stock.left, state.stock.packs);
    row(area, "実数で確定", () => {
      if (
        commit((s) => {
          s.stock = stock();
        }, true)
      ) {
        modal.close();
        refresh();
      }
    });
  });
}
function editRests() {
  const panel = dialog(
    "開始日・休薬の設定",
    "予定と実績が異なる場合は登録内容を見直してください。",
  );
  const start = input(panel, "記録の起点", "date", state.start);
  row(panel, "起点を変更", () => {
    if (!dateOK(start.value) || start.value > today) return alert("開始日を確認してください");
    if (
      confirm("記録を残して周期の起点を変更しますか？") &&
      commit((s) => {
        s.start = start.value;
        s.tracking = s.start;
      }, true)
    ) {
      modal.close();
      refresh();
    }
  });
  function edit(r) {
    const area = dialog("休薬期間", "記録用です。処方時の指示をご確認ください。");
    const from = input(area, "開始", "date", r?.from || today);
    const to = input(area, "終了", "date", r?.to || add(today, 3));
    const why = input(area, "理由（任意）", "text", r?.reason || "");
    from.onchange = () => {
      if (!r && from.value) to.value = add(from.value, 3);
    };
    row(area, "期間を保存", () => {
      if (!dateOK(from.value) || !dateOK(to.value) || from.value > to.value)
        return alert("日付を確認してください");
      if (
        commit((s) => {
          s.rests = s.rests.filter((v) => v.from !== r?.from);
          s.rests.push({ from: from.value, to: to.value, reason: why.value });
        }, true)
      ) {
        modal.close();
        refresh();
      }
    });
    if (r)
      row(area, "この期間を取り消す", () => {
        if (
          confirm("休薬期間の登録を取り消しますか？") &&
          commit((s) => {
            s.rests = s.rests.filter((x) => x.from !== r.from);
          }, true)
        ) {
          modal.close();
          refresh();
        }
      });
  }
  row(panel, "休薬期間を追加", () => edit(null));
  for (const r of [...state.rests].sort((a, b) => b.from.localeCompare(a.from)))
    row(panel, fmt(r.from) + " 〜 " + fmt(r.to), () => edit(r));
}
function editSymptoms() {
  const panel = dialog(
    "体調項目",
    "項目を選んで順番や表示を変更できます。取り消し線は非表示です。過去の記録は残ります。",
  );
  const addBar = element("div", "", "line symptom-add");
  const name = element("input");
  name.type = "text";
  name.placeholder = "追加する名前";
  name.setAttribute("aria-label", name.placeholder);
  const list = element("div", "", "symptom-list");
  const tools = element("div", "", "symptom-tools");
  function render(selected) {
    const { symptoms, hidden } = state.settings;
    list.replaceChildren();
    tools.replaceChildren();
    for (const value of symptoms) {
      const chip = button(value, () => render(value));
      chip.classList.toggle("inactive", hidden.includes(value));
      chip.setAttribute("aria-pressed", value === selected);
      list.append(chip);
    }
    const i = symptoms.indexOf(selected);
    if (i < 0) return;
    for (const j of [i - 1, i + 1]) {
      const move = button(j < i ? "↑ 前へ" : "↓ 後ろへ", () => {
        if (
          commit(({ settings: { symptoms: items } }) => {
            [items[i], items[j]] = [items[j], items[i]];
          })
        )
          render(selected);
      });
      move.disabled = j < 0 || j >= symptoms.length;
      tools.append(move);
    }
    const hide = hidden.includes(selected);
    tools.append(
      button(hide ? "再表示" : "非表示", () => {
        if (
          commit(({ settings }) => {
            settings.hidden = hide ? hidden.filter((x) => x !== selected) : [...hidden, selected];
          })
        )
          render(selected);
      }),
    );
  }
  addBar.append(
    name,
    button("＋ 追加", () => {
      const value = name.value.trim();
      if (!value) return;
      if (
        !state.settings.symptoms.includes(value) &&
        !commit(({ settings }) => settings.symptoms.push(value))
      )
        return;
      name.value = "";
      render(value);
    }),
  );
  panel.append(addBar, list, tools);
  render(state.settings.symptoms[0]);
}
function download(asCSV) {
  const blob = new Blob([asCSV ? "\uFEFF" + csv(state) : JSON.stringify(state, null, 2)], {
    type: asCSV ? "text/csv;charset=utf-8" : "application/json",
  });
  const a = element("a");
  a.href = URL.createObjectURL(blob);
  a.download = "Flex-" + today + (asCSV ? ".csv" : ".json");
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  if (!asCSV) {
    commit((s) => {
      s.lastExport = today;
    });
    refresh();
  }
}
function previewFile(raw, merge) {
  const input = JSON.parse(raw);
  const list = Object.keys(input.days || {}).sort();
  const summary = list.length
    ? list.length + "日分　" + list[0] + " 〜 " + list.at(-1)
    : "日別記録なし";
  if (merge) {
    const { fresh, conflicts } = mergeHistory(state, input);
    const n = Object.keys(fresh).length;
    const area = dialog(
      "履歴追加の確認",
      summary +
        "\n追加 " +
        n +
        "日 ／ 同一 " +
        (list.length - n - conflicts.length) +
        "日\n競合・在庫基準以降 " +
        conflicts.length +
        "日（除外）",
    );
    if (n)
      row(area, "新規の記録だけ追加", () => {
        if (
          commit((s) => {
            Object.assign(s.days, fresh);
          }, true)
        ) {
          modal.close();
          refresh();
        }
      });
    area.append(element("p", conflicts.join("、")));
  } else {
    validate(input);
    const area = dialog(
      "完全復元の確認",
      summary + "\n設定・在庫・全履歴を置き換えます。現在のデータは1世代退避します。",
    );
    row(area, "全データを復元", () => {
      try {
        state = save(input, true);
        find("#problem").hidden = true;
        find("main").hidden = false;
        modal.close();
        selected = today;
        month = today.slice(0, 7);
        go("home");
      } catch (e) {
        alert(e.message);
      }
    });
  }
}
function loadFile(merge) {
  const file = element("input");
  file.type = "file";
  file.accept = ".json,application/json";
  file.onchange = async () => {
    if (!file.files.length) return;
    try {
      previewFile(await file.files[0].text(), merge);
    } catch {
      alert("読み込めません。ファイルの種類・形式・版を確認してください。");
    }
  };
  file.click();
}
function manageData() {
  const panel = dialog(
    "データ管理",
    "ファイルは暗号化されません。書き出し後は保存先で開けるか確認してください。",
  );
  row(panel, "完全バックアップ（JSON）", () => download(false));
  row(panel, "バックアップから完全復元", () => loadFile(false));
  row(panel, "過去の履歴を追加", () => loadFile(true));
  row(panel, "一覧を書き出す（CSV）", () => download(true));
  const before = localStorage.getItem(KEY + ":before");
  if (before) row(panel, "退避した1世代を確認", () => previewFile(before, false));
}
function settingsView() {
  const panel = find("#prefs"),
    p = state.settings;
  panel.replaceChildren();
  find("#exported").textContent = state.lastExport
    ? fmt(state.lastExport) + "　" + gap(today, state.lastExport) + "日前"
    : "未実施";
  function set(key, v) {
    commit((s) => {
      s.settings[key] = v;
    });
    settingsView();
  }
  panel.append(element("h2", "服薬と在庫"));
  input(panel, "服薬予定時刻", "time", p.time, (v) => set("time", v));
  input(panel, "残数通知（錠）0でオフ", "number", p.threshold, (v) =>
    set("threshold", Number(v)),
  ).min = 0;
  row(panel, "開始日・休薬の設定", editRests);
  panel.append(element("h2", "表示と記録"));
  choose(
    panel,
    "週の始まり",
    Array.from(weekNames, (x, i) => [i, x + "曜日"]),
    p.week,
    (v) => set("week", Number(v)),
  );
  row(panel, "体調項目の編集", editSymptoms);
  panel.append(element("h2", "データ管理"));
  choose(
    panel,
    "バックアップ催促",
    [
      [0, "なし"],
      [7, "7日ごと"],
      [14, "14日ごと"],
      [30, "30日ごと"],
    ],
    p.remind,
    (v) => set("remind", Number(v)),
  );
  row(panel, "過去の記録を取り込む", () => loadFile(true));
  row(panel, "CSVを書き出す", () => download(true));
  find("#manage").onclick = manageData;
}
