"use strict";
const find = (selector) => document.querySelector(selector);
const all = (selector) => [...document.querySelectorAll(selector)];

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, run) {
  const b = element("button", text);
  b.type = "button";
  b.onclick = run;
  return b;
}

let snapshot = null,
  state = null,
  today = localDay(),
  current = "home",
  selected = today,
  month = today.slice(0, 7);
const form = find("#entry"),
  fields = form.elements,
  modal = find("dialog");
const tabs = ["home", "month", "sheet", "settings"];
const weekNames = "日月火水木金土";
const weekDay = (d) => new Date(d + "T12:00:00Z").getUTCDay();
const get = (d) => record(state, d);
const headerRow = (left, right) => {
  const row = element("label", left);
  row.append(element("span", right));
  return row;
};
function error(e) {
  find("#problem").hidden = false;
  find("#problem").textContent = e.message || String(e);
}
function commit(change, backup = false) {
  try {
    const next = structuredClone(state);
    change(next);
    state = save(next, backup);
    find("#problem").hidden = true;
    return true;
  } catch (e) {
    error(e);
    window.alert("未保存です。" + e.message);
    return false;
  }
}
function dialog(title, text = "", choices = [], bottom = false) {
  modal.close();
  modal.classList.toggle("bottom", bottom);
  find("#title").textContent = title;
  find("#message").textContent = text;
  find("#panel").replaceChildren();
  find("#actions").replaceChildren();
  for (const [name, fn] of choices)
    find("#actions").append(
      button(name, () => {
        modal.close();
        fn();
      }),
    );
  modal.querySelector("form button").textContent = bottom ? "あとで確認する" : "閉じる";
  modal.showModal();
  return find("#panel");
}
function row(parent, text, fn) {
  const b = button(text, fn);
  b.className = "line";
  b.append(element("span", "〉"));
  parent.append(b);
}
function input(parent, label, type, value, changed) {
  const wrap = element("label", label, "line"),
    el = element("input");
  el.type = type;
  el.value = value;
  el.onchange = () => changed?.(el.value);
  wrap.append(el);
  parent.append(wrap);
  return el;
}
function choose(parent, label, items, value, onchange) {
  const wrap = element("label", label, "line"),
    el = element("select");
  items.forEach(([v, t]) => el.add(new Option(t, v)));
  el.value = value;
  el.onchange = () => onchange(el.value);
  wrap.append(el);
  parent.append(wrap);
}
function go(page) {
  current = page;
  all("section").forEach((s) => (s.hidden = s.id !== page));
  find("nav").hidden = ["edit", "setup"].includes(page);
  all("nav button").forEach((b, i) =>
    b.setAttribute(
      "aria-current",
      tabs[i] === (page === "cycles" ? "sheet" : page) ? "page" : "false",
    ),
  );
  refresh();
  window.scrollTo(0, 0);
}
function refresh() {
  if (!state) return;
  const render = {
    home: homeView,
    month: () => calendar(false),
    sheet: sheetView,
    cycles: cyclesView,
    settings: settingsView,
  };
  render[current]?.();
}
