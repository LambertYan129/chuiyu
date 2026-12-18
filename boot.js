function fallback(pending = false) {
  if (demo || inDesk()) return;
  let saved;
  try {
    saved = JSON.parse(localStorage.getItem(cacheKey));
    if (!saved || Date.now() - saved.at > 86400000) saved = null;
  } catch {}
  if (pending && !saved) return;
  readingCopy = true;
  applyList({ items: saved?.rows || [], enabled: false, admin: false });
  $("#manage").hidden = true;
  if (!saved) {
    $("#count").textContent = "连接暂不可用";
    list.replaceChildren();
  }
  statusEl.textContent = saved ? "只读" : "未连接";
  if (pending) {
    statusEl.textContent = "正在同步";
    return;
  }
  notice.hidden = false;
  notice.replaceChildren();
  el(
    notice,
    "span",
    saved
      ? "暂时无法同步，正在显示 " +
          new Date(saved.at).toLocaleString("zh-CN") +
          " 的公开正文。图片和投稿需联网。"
      : "暂时无法读取语录，请检查网络后重试。",
  );
  btn(notice, "重新连接", recover, "solid");
}
async function recover() {
  if (loading) return;
  if (!client) {
    location.reload();
    return;
  }
  loading = true;
  try {
    await load();
  } catch {
    fallback();
  } finally {
    loading = false;
  }
}
window.addEventListener("online", () => {
  if (readingCopy && !inDesk()) recover();
});

async function boot() {
  if (!demo) {
    if (!window.CHUI_URL || !window.CHUI_KEY)
      throw Error("请填写 config.js 中的项目地址和公开密钥");
    let make = (key, storage) =>
      supabase.createClient(CHUI_URL, CHUI_KEY, {
        auth: { storageKey: key, storage, persistSession: true, detectSessionInUrl: false },
      });
    guest = client = make("chui-guest", localStorage);
    boss = make("chui-admin", sessionStorage);
    if ((await boss.auth.getSession()).data.session) client = boss;
  }
  try {
    await load();
  } catch (err) {
    if (demo || client !== boss) throw err;
    client = guest;
    await load();
  }
  if (!demo && client === boss && !admin) {
    client = guest;
    await load();
  }
  if (inDesk()) return route();
  if (location.hash === "#intro" && visible(find(7))) await show(find(7));
  else if (location.hash === "#031" && visible(find(31))) await show(find(31));
}
if (!demo) {
  if (
    (location.protocol === "https:" || location.hostname === "127.0.0.1") &&
    "serviceWorker" in navigator
  )
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  $("#add").hidden = $("#supplement").hidden = true;
  $("#count").textContent = "正在读取语录";
  if (!inDesk()) fallback(true);
}
boot().catch((err) => {
  if (demo || inDesk()) {
    fail(err);
    return;
  }
  fallback();
  if (client && navigator.onLine)
    setTimeout(() => {
      if (readingCopy && !inDesk()) recover();
    }, 2500);
});
