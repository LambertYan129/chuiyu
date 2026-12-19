const desk = el(document.body, "div", "", "desk"),
  homeForm = form.parentNode;
desk.hidden = true;
let tab = "总览",
  filter = "全部",
  term = "",
  page = 0,
  historyPages = [],
  ticket = 0,
  homeScroll = 0;
const inDesk = () => location.hash === "#admin";
function resetForm() {
  if (form.parentNode !== homeForm) {
    form.onpaste = null;
    form.hidden = true;
    homeForm.append(form);
  }
}
function route() {
  ++ticket;
  desk.removeAttribute("aria-busy");
  if (inDesk()) homeScroll = scrollY;
  resetForm();
  panel.close();
  desk.hidden = !inDesk();
  $("main").hidden = inDesk();
  if (inDesk()) {
    scrollTo(0, 0);
    document.title = "吹语 · 管理后台";
    tab = "总览";
    filter = "全部";
    term = "";
    page = 0;
    historyPages = [];
    if (demo) admin = true;
    if (admin) dashboard(true).catch(fail);
    else login();
  } else {
    document.title = "吹语";
    desk.replaceChildren();
    render();
    scrollTo(0, homeScroll);
  }
}
function login() {
  desk.replaceChildren();
  let card = el(desk, "div", "", "login");
  el(card, "h2", "吹语 · 管理登录");
  let f = el(card, "form"),
    email = el(f, "input"),
    pwd = el(f, "input"),
    submit = el(f, "button", "登录", "solid"),
    msg = el(f, "p", "", "danger");
  email.name = "email";
  email.lang = "en";
  email.dir = "ltr";
  email.inputMode = "email";
  email.spellcheck = false;
  email.autocapitalize = "none";
  email.setAttribute("autocorrect", "off");
  email.setAttribute("enterkeyhint", "next");
  pwd.name = "password";
  const normalize = () => {
    const value = email.value
      .replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 65248))
      .replace(/[。｡]/g, ".")
      .trim();
    if (value !== email.value) email.value = value;
  };
  email.addEventListener("input", (e) => {
    if (!e.isComposing) normalize();
  });
  email.addEventListener("compositionend", normalize);
  email.addEventListener("blur", normalize);
  email.type = "email";
  email.placeholder = "管理员邮箱";
  email.autocomplete = "username";
  email.required = true;
  pwd.type = "password";
  pwd.autocomplete = "current-password";
  pwd.placeholder = "密码";
  pwd.required = true;
  btn(card, "返回首页", () => (location.hash = ""));
  f.onsubmit = async (e) => {
    e.preventDefault();
    submit.disabled = true;
    try {
      if (!boss) throw Error("请先配置 Supabase");
      let { error } = await boss.auth.signInWithPassword({
        email: email.value.trim(),
        password: pwd.value,
      });
      if (error) throw Error("登录失败，请检查邮箱和密码");
      client = boss;
      await load();
      if (!admin) throw Error("此账号没有管理权限");
      await dashboard(true);
    } catch (e) {
      client = guest;
      admin = false;
      msg.textContent = e.message;
      if (boss) await boss.auth.signOut({ scope: "local" });
    } finally {
      submit.disabled = false;
    }
  };
}
function editor(title) {
  let area = desk.querySelector(".workarea");
  area.replaceChildren();
  btn(area, "‹ 返回列表", () => dashboard());
  el(area, "h2", title);
  area.append(form);
  form.hidden = false;
  form.onpaste = panel.onpaste;
  scrollTo(0, 0);
}
function jump(t) {
  tab = t;
  page = 0;
  term = "";
  filter = "全部";
  historyPages = [];
  scrollTo(0, 0);
  return dashboard();
}
async function dashboard(hasList = false) {
  if (!inDesk()) {
    location.hash = "admin";
    return;
  }
  let stamp = ++ticket;
  const oldest = tab.endsWith("动态") && localStorage.chuiFeed === "old";
  desk.setAttribute("aria-busy", "true");
  let d;
  try {
    [d] = await Promise.all([
      api("feed", { oldest, before: historyPages.at(-1), unread: tab === "未读动态" }),
      hasList ? null : load(),
    ]);
    if (stamp === ticket && d.events.some((e) => !find(e.item))) await load();
  } finally {
    if (stamp === ticket) desk.removeAttribute("aria-busy");
  }
  if (stamp !== ticket) return;
  if (!admin) return login();
  resetForm();
  desk.replaceChildren();
  const side = el(desk, "aside"),
    area = el(desk, "div", "", "workarea"),
    published = items.filter(visible);
  el(side, "strong", "吹语");
  el(side, "small", demo ? "管理后台 · 演示" : "管理后台");
  const links = el(side, "div", "", "links");
  for (let t of [
    "总览",
    "未读动态",
    "全部动态",
    "语录管理",
    "版本管理",
    "图片管理",
    "评论管理",
    "已隐藏",
    "回收站",
  ]) {
    let link = btn(links, t, () => jump(t), tab === t ? "active" : "");
    if (t === "未读动态" && d.unread) el(link, "b", String(d.unread));
  }
  btn(side, "← 返回首页", () => (location.hash = ""), "return");
  const head = el(area, "div", "", "headrow");
  el(head, "h2", tab === "总览" ? "收录总览" : tab);
  let tools = el(head, "div", "", "tools");
  btn(tools, "刷新", () => dashboard());
  btn(tools, enabled ? "暂停投稿" : "恢复投稿", async () => {
    await api("toggle", { enabled: !enabled });
    await dashboard();
  });
  btn(tools, "退出管理", async () => {
    if (!demo) {
      const { error } = await boss.auth.signOut({ scope: "local" });
      if (error) throw error;
      client = guest;
    }
    admin = false;
    desk.replaceChildren();
    location.hash = "";
    await load();
  });
  const overview = tab === "总览",
    feed = overview || tab.endsWith("动态");
  if (overview) {
    let stats = el(area, "div", "", "stats");
    for (let [label, value, to] of [
      ["公开语录", records.length, "语录管理"],
      ["补充版本", published.filter((x) => x.kind === "version").length, "版本管理"],
      ["公开图片", published.filter((x) => x.image).length, "图片管理"],
      ["未读动态", d.unread, "未读动态"],
    ]) {
      let card = btn(stats, label, () => jump(to));
      el(card, "strong", String(value));
      el(card, "i", "↗");
    }
  }
  const sheet = el(area, "div", "", "sheet"),
    bar = el(sheet, "div", "", "headrow"),
    content = el(sheet, "div");
  let order;
  let recent = overview && d.events.length > 0;
  if (overview) el(bar, "h3", recent ? "最近动态" : "最近收录");
  if (feed && d.unread && d.events.length && !historyPages.length)
    btn(
      bar,
      "全部标为已阅",
      async () => {
        await api("read", { through: d.latest || d.events[0].seq });
        await dashboard();
      },
      "solid",
    );
  if (overview)
    btn(bar, recent ? "全部动态 →" : "全部语录 →", () => jump(recent ? "全部动态" : "语录管理"));
  const activity = feed && (!overview || recent);
  if (!feed) {
    let input = el(bar, "input");
    input.type = "search";
    input.placeholder = "搜索编号、正文或投稿人";
    input.value = term;
    input.oninput = () => {
      term = input.value.trim();
      page = 0;
      draw();
    };
    if (!["已隐藏", "回收站"].includes(tab)) {
      let select = el(bar, "select");
      for (let f of ["全部", "公开", "隐藏", "回收站"]) select.add(new Option(f, f));
      select.value = filter;
      select.onchange = () => {
        filter = select.value;
        page = 0;
        draw();
      };
    }
    if (tab === "语录管理") btn(bar, "＋ 新建语录", () => write("quote", null), "solid");
  }
  if (!overview) {
    order = el(bar, "select");
    if (feed) {
      sorter(order, "chuiFeed", ["recent", "old"], "recent", () => jump(tab));
      order.options[0].text = "最新动态";
      order.options[1].text = "最早动态";
    } else
      sorter(
        order,
        "chuiBack" + tab,
        [
          "recent",
          "old",
          "asc",
          "desc",
          "by",
          ...(tab === "语录管理" ? ["photos", "versions"] : []),
        ],
        "recent",
        () => {
          page = 0;
          draw();
        },
      );
  }
  function draw() {
    content.replaceChildren();
    let rows = activity
      ? d.events.filter((e) => find(e.item)).map((e) => ({ x: find(e.item), e }))
      : items
          .filter((x) => {
            if (overview) return x.kind === "quote" && x.num !== 7 && visible(x);
            if (tab === "已隐藏") return x.state === "隐藏";
            if (tab === "回收站") return x.state === "回收站";
            return (
              (tab === "语录管理"
                ? x.kind === "quote"
                : tab === "版本管理"
                  ? x.kind === "version"
                  : tab === "评论管理"
                    ? x.kind === "comment"
                    : x.image) &&
              (filter === "全部" || (filter === "公开" ? visible(x) : x.state === filter))
            );
          })
          .filter((x) =>
            [number(x.num), x.text, x.raw, x.nickname || "匿名", rootOf(x)?.text]
              .join(" ")
              .includes(term),
          )
          .sort(compareRows(order?.value || "recent"))
          .map((x) => ({ x }));
    let size = overview ? 8 : 15;
    page = Math.min(page, Math.max(0, Math.ceil(rows.length / size) - 1));
    let labels = [
      "编号",
      activity ? "动态与内容" : "内容",
      "投稿人",
      activity ? "操作时间" : "更新时间",
      "状态",
      "操作",
    ];
    let titles = el(content, "div", "", "gridrow titles");
    labels.forEach((s) => el(titles, "div", s));
    for (let { x, e } of rows.slice(page * size, (page + 1) * size)) {
      let line = el(content, "div", "", "gridrow");
      el(line, "div", number(x.num), "num");
      let body = el(line, "div", "", "snippet"),
        name =
          x.kind === "quote"
            ? "语录"
            : x.kind === "version"
              ? "版本"
              : x.kind === "comment"
                ? "评论"
                : "图片";
      if (e || !overview)
        el(
          body,
          "b",
          (e && !e.seen ? "● " : "") + (e?.action === "补充图片" ? "添加图片" : e?.action || name),
        );
      let title = el(body, "div", x.text || find(x.parent)?.text || "图片");
      title.title = title.textContent;
      if (x.kind === "comment") el(body, "small", find(x.parent)?.text);
      if (x.raw) el(body, "small", x.raw);
      if (x.image) imageButton(body, x);
      el(line, "div", x.nickname || (x.kind === "quote" && x.num <= 31 ? "原稿" : "匿名"));
      let at = e?.at || x.updated;
      el(
        line,
        "time",
        at
          ? new Date(at).toLocaleString("zh-CN", {
              month: "2-digit",
              day: "2-digit",
              hour: "2-digit",
              minute: "2-digit",
            })
          : "—",
      );
      el(
        line,
        "div",
        visible(x) ? "公开" : x.state === "公开" ? "上级下架" : x.state,
        visible(x) ? "ok" : "danger",
      );
      let actions = el(line, "div", "", "rowacts");
      if (e && !e.seen)
        btn(actions, "已阅", async () => {
          await api("read", { seq: e.seq });
          await dashboard();
        });
      if (tab === "图片管理" && x.kind !== "photo") {
        btn(actions, "编辑", () => write(x.kind, x.parent, x));
      } else controls(actions, x, () => dashboard());
    }
    if (!rows.length) el(content, "p", activity ? "没有更多动态" : "暂无匹配内容", "empty");
    if (!overview) {
      let foot = el(content, "div", "", "tools");
      el(foot, "span", activity ? "本批 " + rows.length + " 条" : "共 " + rows.length + " 条");
      if (page || historyPages.length)
        btn(foot, "上一页", () => {
          if (page) {
            page--;
            draw();
          } else {
            historyPages.pop();
            page = 3;
            return dashboard();
          }
        });
      if ((page + 1) * size < rows.length || (activity && rows.length === 50))
        btn(foot, "下一页", () => {
          if ((page + 1) * size < rows.length) {
            page++;
            draw();
          } else {
            historyPages.push(d.events.at(-1).seq);
            page = 0;
            return dashboard();
          }
        });
    }
  }
  draw();
}
window.addEventListener("hashchange", route);
$("#manage").onclick = () => (location.hash = "admin");
$("#refresh").onclick = () => (readingCopy ? recover() : load().catch(fail));
