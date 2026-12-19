// Each quote has one discussion shared by its versions. Keep drafts only in this tab.
const drafts = new Map();
function renderComments(root) {
  const host = $("#comments");
  host.replaceChildren();
  const top = el(host, "div", "", "discussionHead");
  el(top, "h3", "评论");
  const refresh = btn(top, "刷新", () => read());
  const composer = el(host, "form", "", "composer");
  const text = el(composer, "textarea");
  text.placeholder = "说说你对这则语录的看法…";
  text.setAttribute("aria-label", "评论内容");
  text.maxLength = 500;
  text.rows = 2;
  text.required = true;
  text.value = drafts.get(root.id)?.text || "";
  const bar = el(composer, "div", "", "composerBar");
  const nick = el(bar, "input");
  nick.placeholder = "署名（可匿名）";
  nick.setAttribute("aria-label", "评论署名");
  nick.maxLength = 24;
  nick.value = drafts.get(root.id)?.nick ?? "";
  const send = el(bar, "button", "发表评论", "solid");
  const feedback = el(composer, "small", "", "danger");
  feedback.role = "status";
  composer.hidden = !enabled && !admin;
  if (composer.hidden) el(host, "small", "评论已暂停");
  let sending = false;
  function sync() {
    send.disabled = sending || !text.value.trim();
    if (text.value) drafts.set(root.id, { text: text.value, nick: nick.value });
    else drafts.delete(root.id);
  }
  composer.oninput = sync;
  sync();
  const thread = el(host, "div", "", "thread"),
    status = el(host, "small");
  status.role = "status";
  let serial = 0;
  async function read(before) {
    const stamp = ++serial;
    refresh.disabled = true;
    status.textContent = "正在读取评论…";
    try {
      const page = await api("comments", { id: root.id, before });
      if (stamp !== serial || !thread.isConnected) return;
      if (!Array.isArray(page)) throw Error();
      if (!before) thread.replaceChildren();
      for (const item of page.slice(0, 20)) {
        const row = el(thread, "div", "", "commentRow");
        const meta = el(row, "div", "", "commentMeta");
        el(meta, "strong", item.nickname || "匿名");
        if (item.updated)
          el(
            meta,
            "time",
            new Date(item.updated).toLocaleString("zh-CN", {
              month: "numeric",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
            }),
          );
        el(row, "p", item.text);
      }
      status.textContent = thread.childElementCount ? "" : "还没有评论";
      if (page.length > 20) btn(status, "查看更多评论", () => read(page[19].id));
    } catch {
      if (stamp !== serial) return;
      status.textContent = "暂时无法读取评论 ";
      btn(status, "重试", () => read(before));
    } finally {
      if (stamp === serial) refresh.disabled = false;
    }
  }
  composer.onsubmit = async (e) => {
    e.preventDefault();
    if (sending || !text.value.trim()) return;
    sending = true;
    sync();
    nick.disabled = text.disabled = true;
    send.textContent = "发布中…";
    feedback.textContent = "";
    try {
      await api("add", {
        id: root.id,
        kind: "comment",
        text: text.value.trim(),
        nickname: nick.value.trim(),
      });
      text.value = "";
      drafts.delete(root.id);
      if (thread.isConnected) {
        await read();
        if (!thread.childElementCount) {
          feedback.textContent = "评论已发布，请刷新评论查看。";
        }
      }
    } catch (err) {
      feedback.textContent = err.message || "发布失败，请重试";
    } finally {
      sending = false;
      nick.disabled = text.disabled = false;
      send.textContent = "发表评论";
      sync();
    }
  };
  read();
}
