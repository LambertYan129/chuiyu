$("#pic").onkeydown = (e) => {
  if (["Enter", " "].includes(e.key)) {
    e.preventDefault();
    $("#pic").click();
  }
};
for (let el of [$("#preview"), $("#pic")])
  el.onclick = () => {
    zoom.querySelector("img").src = el.src;
    zoom.showModal();
  };
zoom.onclick = () => zoom.close();
function preview(src) {
  photo = src;
  $("#remove").hidden = $("#preview").hidden = !src;
  if (src) $("#preview").src = src;
}
const nickname = $("#nickname"),
  anonymous = $("#anonymous");
nickname.oninput = () => (anonymous.hidden = !nickname.value.trim());
anonymous.onclick = () => {
  nickname.value = "";
  nickname.oninput();
  nickname.focus();
};
$("#remove").onclick = () => {
  preview();
  $("#file").value = "";
};
async function upload(f) {
  if (!f) return;
  $("#save").disabled = true;
  try {
    if (!/^image\/(png|jpeg|webp)$/.test(f.type) || f.size > 15 * 1024 * 1024) throw Error();
    let img = await createImageBitmap(f),
      scale = Math.min(1, 2400 / Math.max(img.width, img.height)),
      c = document.createElement("canvas");
    c.width = Math.max(1, img.width * scale);
    c.height = Math.max(1, img.height * scale);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    img.close();
    let uri = c.toDataURL("image/webp", 0.86);
    while (uri.length > 1400000 && c.width > 150) {
      let tmp = document.createElement("canvas");
      tmp.width = Math.max(1, Math.floor(c.width * 0.75));
      tmp.height = Math.max(1, Math.floor(c.height * 0.75));
      tmp.getContext("2d").drawImage(c, 0, 0, tmp.width, tmp.height);
      c = tmp;
      uri = c.toDataURL("image/webp", 0.8);
    }
    preview(uri);
    $("#error").textContent = "";
  } catch {
    $("#error").textContent = "请选择 15 MB 以内的 PNG、JPEG 或 WebP 图片。";
  } finally {
    $("#save").disabled = false;
  }
}
$("#file").onchange = (e) => upload(e.target.files[0]);
panel.onpaste = (e) => {
  if (!form.hidden && e.clipboardData.files.length) {
    e.preventDefault();
    upload(e.clipboardData.files[0]);
  }
};
async function write(k, id, v, goBack) {
  if (!enabled && !admin) throw Error("投稿已暂停");
  let src = v ? await picture(v) : null;
  kind = k;
  parentId = id;
  editing = v;
  back = goBack;
  nickname.value = v ? v.nickname || "" : localStorage.chuiNickname || "";
  nickname.oninput();
  $("#words").parentElement.hidden = k === "photo";
  $("#words").required = k !== "photo";
  $("#words").value = v?.text || "";
  $("#raw").value = v?.raw || "";
  $("#file").value = "";
  preview(src);
  $("#hint").textContent = demo
    ? "本机演示，内容只保存在此浏览器。"
    : "提交后立即公开。请先遮挡聊天截图中的隐私信息。";
  $("#error").textContent = "";
  $("#save").textContent = v ? "保存修改" : demo ? "保存到本机" : "立即发布";
  mode(
    form,
    (v ? "编辑" : "添加") +
      { quote: "语录", version: "版本", photo: "截图" }[k] +
      (id ? " · " + number(find(id).num) : ""),
  );
  if (k === "photo") nickname.focus();
  else $("#words").focus();
}
$("#supplement").onclick = () => {
  mode(office, "选择要补充的语录");
  const field = el(office, "input"),
    results = el(office, "div");
  field.placeholder = "输入序号或关键词";
  field.type = "search";
  field.setAttribute("aria-label", field.placeholder);
  function choose() {
    results.replaceChildren();
    let q = field.value.trim();
    for (let v of records)
      if (!q || number(v.num).includes(q) || v.text.includes(q))
        btn(results, number(v.num) + "　" + v.text.slice(0, 40), () => show(v, true), "choice");
    if (!results.children.length) el(results, "p", "没有找到这则语录");
  }
  field.oninput = choose;
  choose();
  field.focus();
};
$("#add").onclick = () => write("quote", null).catch(fail);
form.onsubmit = async (e) => {
  e.preventDefault();
  let text = $("#words").value.trim();
  if (kind === "photo" && !photo) {
    $("#error").textContent = "请先选择或粘贴截图";
    return;
  }
  if (kind !== "photo" && !text) return;
  $("#save").disabled = true;
  try {
    let id = await api(editing ? "edit" : "add", {
      id: editing?.id || parentId,
      rev: editing?.rev,
      kind,
      text,
      raw: $("#raw").value.trim(),
      nickname: nickname.value.trim(),
      photo: photo || null,
    });
    if (!editing) localStorage.chuiNickname = nickname.value.trim();
    only = false;
    $("#query").value = "";
    await load();
    let x = find(id);
    if (!x) panel.close();
    if (inDesk()) await dashboard(true);
    else if (x) await show(x.kind === "photo" ? find(x.parent) : x);
  } catch (err) {
    if (panel.open || inDesk()) $("#error").textContent = err.message;
    else fail(err);
  } finally {
    $("#save").disabled = false;
  }
};
