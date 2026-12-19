// Share only pending requests. Recheck permissions whenever an image is reopened.
const requests = new Map();
function picture(v) {
  if (!v.image) return Promise.resolve(null);
  if (!requests.has(v))
    requests.set(
      v,
      api("image", { id: v.id }).finally(() => requests.delete(v)),
    );
  return requests.get(v);
}
async function displayPhoto(image, v, token) {
  const note = document.createElement("small");
  note.className = "photoStatus";
  note.role = "status";
  note.textContent = "正在载入图片…";
  image.before(note);
  try {
    const src = await picture(v);
    if (token !== viewToken || !note.isConnected) return;
    if (!src) throw Error();
    image.src = src;
    image.hidden = false;

    note.remove();
  } catch {
    if (token !== viewToken || !note.isConnected) return;
    note.textContent = "图片加载失败 ";
    btn(note, "重试", () => {
      note.remove();
      return displayPhoto(image, v, token);
    });
  }
}
function zoomIn(src) {
  zoom.querySelector("img").src = src;
  zoom.showModal();
}
function imageButton(box, x) {
  let link = btn(box, "查看图片", async () => {
    let src = await picture(x);
    if (src) zoomIn(src);
    else throw Error("图片已下架");
  });
  return link;
}
function controls(box, x, refresh) {
  if (x.kind !== "comment" && (admin || (x.mine && enabled)))
    btn(box, "编辑", () => write(x.kind, x.parent, x, refresh));
  if (!admin) return;
  for (let state of ["公开", "隐藏", "回收站"])
    if (state !== x.state)
      btn(
        box,
        state === "公开" ? "恢复" : state === "回收站" ? "移入回收站" : state,
        async () => {
          if (
            state !== "公开" &&
            !confirm("确定将该内容设为“" + state + "”？关联内容也会停止展示。")
          )
            return;
          await api("moderate", { id: x.id, state });
          await dashboard();
        },
        state === "回收站" ? "danger" : "",
      );
}
let viewToken = 0;
async function show(v, expand = false) {
  let token = ++viewToken,
    root = rootOf(v);
  if (!visible(v)) {
    panel.close();
    return;
  }
  mode(detail, root.num === 7 ? "引言" : "第 " + number(root.num) + " 则");
  let tabs = $("#tabs");
  tabs.replaceChildren();
  let versions = [
    root,
    ...items.filter((x) => x.kind === "version" && x.parent === root.id && visible(x)),
  ];
  if (versions.length > 1)
    versions.forEach((x, i) => btn(tabs, "版本 " + (i + 1), () => show(x), x === v ? "solid" : ""));
  $("#quote").textContent = v.text;
  $("#source").hidden = !v.raw;
  $("#original").textContent = v.raw || "";
  $("#by").hidden = false;
  $("#by").textContent =
    v.num <= 31 && v.kind === "quote" && !v.nickname
      ? "《吹语》原稿"
      : "投稿人 · " + (v.nickname || "匿名");
  const menu = $("#contribute"),
    actions = menu.querySelector(".tools");
  actions.replaceChildren();
  menu.open = expand;
  menu.hidden = !enabled && !admin;
  if (enabled || admin) {
    btn(actions, "添加图片", () => write("photo", v.id, null, () => show(v)), "solid");
    btn(actions, "添加版本", () => write("version", root.id, null, () => show(v)));
  }
  if (!admin) controls(actions, v, () => show(v));
  if (root.num === 7) {
    let fav = btn(actions, favorites.has(7) ? "取消收藏" : "收藏引言", () => {
      if (favorites.has(7)) favorites.delete(7);
      else favorites.add(7);
      localStorage.chuiFav = JSON.stringify([...favorites]);
      fav.textContent = favorites.has(7) ? "取消收藏" : "收藏引言";
      render();
    });
  }
  const gallery = $("#gallery");
  gallery.replaceChildren();
  const pictures = items.filter((x) => x.kind === "photo" && x.parent === v.id && visible(x));
  if (v.image) pictures.unshift(v);
  for (const [i, x] of pictures.entries()) {
    const box = el(gallery, "div", "", "picture");
    if (x !== v && x.raw) el(box, "p", x.raw);
    const im = el(box, "img");
    im.hidden = true;
    im.tabIndex = 0;
    im.role = "button";
    im.decoding = "async";
    im.alt = "图片 " + (i + 1) + "，点击放大";
    im.onclick = () => zoomIn(im.src);
    im.onkeydown = (e) => {
      if (["Enter", " "].includes(e.key)) {
        e.preventDefault();
        im.click();
      }
    };
    displayPhoto(im, x, token);
    if (x !== v && x.nickname) el(box, "small", "投稿人 · " + x.nickname);
    if (x !== v && !admin && x.mine && enabled)
      btn(actions, "编辑图片 " + (i + 1), () => write("photo", v.id, x, () => show(v)));
  }
  renderComments(root);
}
panel.addEventListener("click", (e) => {
  if (e.target.isConnected && !e.target.closest("#contribute")) $("#contribute").open = false;
});
