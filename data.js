let counts = new Map(),
  lookup = new Map(),
  records = [],
  items = [],
  favorites = new Set(JSON.parse(localStorage.chuiFav || "[]")),
  only = false,
  reverse = false,
  editing,
  photo,
  admin = false,
  enabled = true,
  client,
  guest,
  boss,
  kind,
  parentId,
  back,
  loading = false;
let readingCopy = false;
const cacheKey = "chui-public-v1:" + location.pathname.replace(/index\.html$/, "");
const notice = document.createElement("div");
notice.id = "networkNotice";
notice.hidden = true;
notice.role = "status";
$("nav").after(notice);
const demo = !!window.demoSeed,
  office = $("#office"),
  detail = $("#detail"),
  statusEl = $("#status");
const find = (id) => lookup.get(id),
  roots = new Map(),
  rootOf = (x) => roots.get(x.num);

const choices = {
  asc: "编号升序",
  desc: "编号降序",
  recent: "最近更新",
  old: "最早更新",
  photos: "图片最多",
  versions: "版本最多",
  by: "投稿人",
};
let metrics = new Map();
function sorter(sel, key, options, fallback, change) {
  sel.setAttribute("aria-label", "排序方式");
  for (let k of options) sel.add(new Option(choices[k], k));
  let value = localStorage.getItem(key);
  sel.value = options.includes(value) ? value : fallback;
  sel.onchange = () => {
    localStorage.setItem(key, sel.value);
    change();
  };
}
sorter(
  $("#sort"),
  "chuiFront",
  ["asc", "desc", "recent", "old", "photos", "versions"],
  "asc",
  render,
);
function compareRows(k, front = false) {
  const time = (x) => (front ? metrics.get(x.num)?.[2] || 0 : Date.parse(x.updated) || 0);
  return (a, b) => {
    let v =
      k === "asc"
        ? a.num - b.num
        : k === "desc"
          ? b.num - a.num
          : k === "old"
            ? time(a) - time(b)
            : k === "recent"
              ? time(b) - time(a)
              : k === "by"
                ? (a.nickname || "").localeCompare(b.nickname || "", "zh-CN")
                : (metrics.get(b.num)?.[+(k === "photos")] || 0) -
                  (metrics.get(a.num)?.[+(k === "photos")] || 0);
    return v || (["recent", "desc"].includes(k) ? b.id - a.id : a.id - b.id);
  };
}
function visible(x) {
  return x?.state === "公开" && (!x.parent || visible(find(x.parent)));
}
function el(box, tag, text, cls) {
  let n = document.createElement(tag);
  n.textContent = text || "";
  if (cls) n.className = cls;
  box.append(n);
  return n;
}
function fail(e) {
  let msg = e.message || String(e);
  if (panel.open || inDesk()) alert(msg);
  else statusEl.textContent = msg;
}
function btn(box, label, run, cls) {
  let n = el(box, "button", label, cls);
  n.type = "button";
  n.onclick = async () => {
    n.disabled = true;
    try {
      await run();
    } catch (e) {
      fail(e);
    } finally {
      n.disabled = false;
    }
  };
  return n;
}
function mode(node, title) {
  if (inDesk() && node === form) return editor(title);
  [form, detail, office].forEach((n) => (n.hidden = node !== n));
  $("#contribute").hidden = true;
  $("#heading").textContent = title;
  office.replaceChildren();
  openPanel();
}
function local(op, a) {
  let d = JSON.parse(localStorage.chuiTrial || "null") || {
    enabled: true,
    events: [],
    items: demoSeed.map((text, i) => ({
      id: i + 1,
      num: i + 1,
      kind: "quote",
      text,
      state: "公开",
      image: i === 30 || i === 6,
      rev: 1,
    })),
  };
  let r = d.items.find((x) => x.id === a.id),
    action;
  if (op === "list") {
    let intro = d.items.find((x) => x.id === 7);
    if (intro && intro.photo === undefined && intro.rev === 1) intro.image = true;
    return { ...d, admin };
  }
  if (op === "comments")
    return d.items
      .filter(
        (x) =>
          x.kind === "comment" &&
          x.parent === a.id &&
          x.state === "公开" &&
          r?.state === "公开" &&
          (!a.before || x.id < a.before),
      )
      .reverse()
      .slice(0, 21);
  if (op === "image")
    return (
      r.photo ||
      (r.id === 7 && r.photo === undefined && r.rev === 1 ? window.demoIntro : null) ||
      (r.id === 31 && r.image ? demoImage : null)
    );
  if (op === "feed")
    return {
      latest: d.events[0]?.seq,
      events: (a.oldest ? [...d.events].reverse() : d.events)
        .filter(
          (x) =>
            (!a.before || (a.oldest ? x.seq > a.before : x.seq < a.before)) &&
            (!a.unread || !x.seen),
        )
        .slice(0, 50),
      unread: d.events.filter((x) => !x.seen).length,
    };
  if (op === "toggle") d.enabled = a.enabled;
  if (op === "read")
    d.events.forEach((x) => {
      if (x.seq === a.seq || x.seq <= a.through) x.seen = true;
    });
  if (op === "moderate") {
    r.state = a.state;
    action = a.state;
    d.events.forEach((x) => {
      if (x.item === r.id) x.seen = true;
    });
  }
  if (op === "add" || op === "edit") {
    if (!d.enabled && !admin) throw Error("投稿已暂停");
    if (op === "add") {
      r = {
        num: a.kind === "quote" ? Math.max(...d.items.map((x) => x.num)) + 1 : r.num,
        id: d.items.length + 1,
        kind: a.kind,
        parent: a.id,
        mine: true,
        state: "公开",
        rev: 0,
      };
      d.items.push(r);
    }
    if (!r.mine && !admin) throw Error("无法修改");
    Object.assign(r, {
      nickname: a.nickname,
      text: a.text,
      raw: a.raw,
      photo: a.photo,
      image: !!a.photo,
      rev: r.rev + 1,
    });
    action =
      op === "edit"
        ? "修改"
        : { quote: "新增语录", version: "新增版本", photo: "添加图片", comment: "发表评论" }[
            a.kind
          ];
  }
  if (action)
    d.events.unshift({
      item: r.id,
      action,
      seq: d.events.length + 1,
      at: new Date().toISOString(),
      seen: admin,
    });
  if (action) r.updated = new Date().toISOString();
  localStorage.chuiTrial = JSON.stringify(d);
  return r?.id;
}
async function api(op, a = {}) {
  if (demo) return local(op, a);
  if (!client) throw Error("请先配置 config.js");
  if (op === "add" && client === guest && !(await guest.auth.getSession()).data.session) {
    let { error } = await guest.auth.signInAnonymously();
    if (error) throw error;
  }
  let { data, error } = await client.rpc("chui_api", { op, args: a });
  if (error) throw Error(error.message);
  return data;
}
let listTicket = 0;
async function load() {
  let serial = ++listTicket;
  let d;
  if (demo) d = await api("list");
  else {
    let timer;
    try {
      d = await Promise.race([
        api("list"),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error("读取语录超时")), 9000);
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
    if (serial !== listTicket) return;
    if (!Array.isArray(d?.items)) throw Error("暂时无法读取语录");
    if (!d.admin) {
      try {
        localStorage.setItem(
          cacheKey,
          JSON.stringify({
            at: Date.now(),
            rows: d.items
              .filter((x) => x.kind === "quote" && x.state === "公开")
              .map(({ num, text, id }) => ({ num, text, id, kind: "quote", state: "公开" })),
          }),
        );
      } catch {}
    }
  }
  readingCopy = false;
  notice.hidden = true;
  $("#manage").hidden = false;
  applyList(d);
}
function applyList(d) {
  items = d.items;
  roots.clear();
  for (let x of items) if (x.kind === "quote") roots.set(x.num, x);
  admin = d.admin;
  enabled = d.enabled;
  lookup = new Map(items.map((x) => [x.id, x]));
  counts.clear();
  let totals = (metrics = new Map());
  for (let x of items) {
    if (x.kind === "comment" || !visible(x)) continue;
    let info = totals.get(x.num) || [0, 0, 0];
    info[2] = Math.max(info[2], Date.parse(x.updated) || 0);
    if (x.kind === "version") info[0]++;
    if (x.image) info[1]++;
    totals.set(x.num, info);
  }
  for (let [n, [v, p]] of totals)
    if (v || p)
      counts.set(n, [v && v + 1 + " 个版本", p && p + " 张图"].filter(Boolean).join(" · "));
  $("#supplement").hidden = $("#add").hidden = !enabled && !admin;
  const lead = find(7),
    verse = $("#verse");
  $("#intro").hidden = !visible(lead);
  verse.querySelector("span").textContent = visible(lead) ? lead.text : "";
  verse.querySelector("svg").hidden = !counts.has(7) || readingCopy;
  verse.disabled = readingCopy;
  verse.title = readingCopy ? "" : "查看引言原文";
  verse.onclick = () => show(lead).catch(fail);
  records = items
    .filter((x) => x.kind === "quote" && x.num !== 7 && visible(x))
    .sort((a, b) => a.num - b.num);
  // Published positions are independent of stable quote keys, filters and sorting.
  displayNumbers.clear();
  records.forEach((x, i) => displayNumbers.set(x.num, String(i + 1).padStart(3, "0")));
  statusEl.textContent =
    (demo ? "本机演示 · " : "") + (admin ? "管理员已登录" : enabled ? "可投稿" : "投稿暂停");
  if (!inDesk()) render();
}
