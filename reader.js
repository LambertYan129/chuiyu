const $ = (s) => document.querySelector(s);
const icon = (p) => '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + p + '"/></svg>',
  mark = icon("M6 4Q6 3 7 3H17Q18 3 18 4V21L12 17L6 21Z"),
  panel = $("#panel"),
  form = $("form"),
  zoom = $("#zoom"),
  list = $("#list");
$("b").innerHTML = icon("M17 10A7 7 0 1 1 3 10A7 7 0 0 1 17 10M15 15L21 21");
$("#close").innerHTML = icon("M5 5L19 19M19 5L5 19");
const number = (i) => (i === 7 ? "引言" : displayNumbers.get(i) || "—");
const displayNumbers = new Map();
const rowCache = new WeakMap();
function render() {
  let key = $("#query").value.trim().toLowerCase(),
    rows = records.filter(
      (v) =>
        (!only || favorites.has(v.num)) &&
        [number(v.num), v.text, v.raw || ""].join(" ").toLowerCase().includes(key),
    );
  $("#count").textContent = "共收录 " + records.length + " 则";
  $("#all").setAttribute("aria-pressed", !only);
  $("#fav").setAttribute("aria-pressed", only);
  let fragment = document.createDocumentFragment();
  rows.sort(compareRows($("#sort").value, true));
  for (let v of rows) {
    let cached = rowCache.get(v);
    if (cached) {
      cached.flag();
      fragment.append(cached.a);
      continue;
    }
    let a = document.createElement("article");
    a.innerHTML = "<span>" + number(v.num) + "</span><p></p><button>" + mark + "</button>";
    let p = a.querySelector("p"),
      b = a.querySelector("button");
    p.textContent = v.text;
    let info = counts.get(v.num);
    if (!readingCopy && (info || v.raw || v.mine || v.num > 31)) {
      p.dataset.sub = info || "详情";
      a.dataset.open = v.num;
      p.tabIndex = 0;
      p.role = "button";
      p.onclick = () => show(v).catch(fail);
      p.onkeydown = (e) => {
        if (["Enter", " "].includes(e.key)) {
          e.preventDefault();
          show(v).catch(fail);
        }
      };
    }
    function flag() {
      let on = favorites.has(v.num);
      b.className = on ? "marked" : "";
      b.title = (on ? "取消收藏" : "收藏") + "第 " + number(v.num) + " 则";
    }
    flag();
    b.onclick = () => {
      if (favorites.has(v.num)) favorites.delete(v.num);
      else favorites.add(v.num);
      try {
        localStorage.chuiFav = JSON.stringify([...favorites]);
      } catch {}
      flag();
      if (only) render();
    };
    rowCache.set(v, { a, flag });
    fragment.append(a);
  }
  list.replaceChildren(fragment);
  if (!rows.length)
    list.innerHTML =
      '<div class="center">' +
      (key ? "没有匹配的语录" : "还没有收藏，点击语录右侧的书签即可收藏") +
      "</div>";
}
let searchFrame;
$("#query").oninput = () => {
  cancelAnimationFrame(searchFrame);
  searchFrame = requestAnimationFrame(render);
};
$("#fav").onclick = () => {
  only = true;
  render();
};
$("#all").onclick = () => {
  only = false;
  render();
};
function openPanel() {
  if (!panel.open) {
    panel.showModal();
  }
  panel.querySelector("div").scrollTop = 0;
}
$("#close").onclick = () => panel.close();
panel.onclick = (e) => {
  let r = panel.getBoundingClientRect();
  if (
    e.target === panel &&
    (e.clientX < r.left || e.clientY < r.top || e.clientX > r.right || e.clientY > r.bottom)
  )
    panel.close();
};
