// Clark Roofing chatbot — widget rendering, history and receipt download.
(function () {
  const { config: C, createBot, view, addDays, dow } = window.ClarkChat;
  const KEY = "clark_chat_v1", MAX_AGE = 864e5, MAX_MSG = 120;
  const ICON = {
    chat: '<path d="M21 11.5a8.5 8.5 0 0 1-12.3 7.600L3 21l1.900-5.700A8.500 8.500 0 1 1 21 11.500z"/>',
    send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>', min: '<path d="M5 12h14"/>', close: '<path d="M18 6 6 18M6 6l12 12"/>',
    restart: '<path d="M3 12a9 9 0 1 0 3-6.700L3 8M3 3v5h5"/>', roof: '<path d="M3 11.500 12 4l9 7.500M6 10v10h12V10"/>', check: '<path d="M20 6 9 17l-5-5"/>', prev: '<path d="m15 18-6-6 6-6"/>', next: '<path d="m9 18 6-6-6-6"/>',
  };
  const svg = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[n]}</svg>`;
  function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function button(cls, text, fn) { const b = el("button", cls, text); b.type = "button"; b.addEventListener("click", fn); return b; }
  // Bot text supports **bold** and [label](link) only; everything else is inserted as plain text.
  function rich(node, text) {
    text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\((?:tel:|sms:|mailto:|https:|[a-z]+\.html)[^)\s]*\))/).forEach((p) => {
      const l = p.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (l) { const a = el("a", "", l[1]); a.href = l[2]; if (/^https:/.test(l[2])) { a.target = "_blank"; a.rel = "noopener"; } node.append(a); }
      else if (/^\*\*.+\*\*$/.test(p)) node.append(el("strong", "", p.slice(2, -2)));
      else node.append(p);
    });
  }

  /* ---------- Session (history survives page changes for 24 hours) ---------- */
  let S = null;
  try { const v = JSON.parse(localStorage.getItem(KEY)); if (v && Date.now() - v.at < MAX_AGE && Array.isArray(v.log)) S = v; } catch (e) { /* start fresh */ }
  const fresh = () => ({ log: [], ui: {}, bot: null, view: "closed" });
  S = S || fresh();
  const opts = { page: location.pathname.split("/").pop() || "index.html" };
  let bot = createBot(S.bot, opts);
  const persist = () => { S.at = Date.now(); S.bot = bot.state; S.log = S.log.slice(-MAX_MSG); try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* chat still works in memory */ } };

  /* ---------- Shell ---------- */
  const root = el("div", "ck"); root.id = "clarkChat";
  root.innerHTML = `
    <button type="button" class="ck-launch" aria-label="Open chat with ${C.company}" aria-controls="ckWin" aria-expanded="false">${svg("chat")}<span></span></button>
    <section class="ck-win" id="ckWin" role="dialog" aria-label="${C.company} assistant" hidden>
      <header class="ck-head"><i>${svg("roof")}</i><div><strong>${C.company}</strong><small>Virtual assistant</small></div>
        <button type="button" data-a="restart" aria-label="Restart chat" title="Restart chat">${svg("restart")}</button>
        <button type="button" data-a="min" aria-label="Minimize chat" title="Minimize">${svg("min")}</button>
        <button type="button" data-a="close" aria-label="Close chat" title="Close">${svg("close")}</button></header>
      <div class="ck-ask" hidden><p>Restart the chat? This clears the conversation and any unfinished booking.</p><div><button type="button" class="ck-chip ck-primary" data-a="restart-yes">Restart</button><button type="button" class="ck-chip" data-a="restart-no">Keep chatting</button></div></div>
      <div class="ck-log" tabindex="0"><div class="ck-msgs" role="log" aria-live="polite" aria-label="Conversation"></div><div class="ck-tail"></div></div>
      <form class="ck-form"><input type="text" aria-label="Your message" maxlength="600" autocomplete="off" enterkeyhint="send"><button aria-label="Send message">${svg("send")}</button></form>
      <p class="ck-demo">Demo: saved in this browser only. No real appointment is made.</p>
    </section>`;
  document.body.append(root);
  const $ = (q) => root.querySelector(q);
  const launch = $(".ck-launch"), win = $(".ck-win"), log = $(".ck-log"), msgs = $(".ck-msgs"), tail = $(".ck-tail"), form = $(".ck-form"), input = $(".ck-form input"), askBar = $(".ck-ask");
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches, small = matchMedia("(max-width: 639px)");

  /* ---------- Cards ---------- */
  function rowsList(rows) {
    const dl = el("dl", "ck-rows");
    rows.forEach((r) => { const [k, v] = r.slice(-2), d = el("div"); d.append(el("dt", "", k), el("dd", "", v)); dl.append(d); });
    return dl;
  }
  function card(m) {
    const c = el("div", "ck-card ck-card-" + m.card);
    if (m.card === "summary") c.append(el("h4", "", "Inspection request"), rowsList(m.rows));
    if (m.card === "success") {
      const h = el("h4"); h.innerHTML = svg("check"); h.append("Request saved");
      c.append(h, el("p", "ck-ref", m.booking.id), rowsList(m.rows), button("ck-chip ck-primary", "Download receipt", () => download(m.booking)));
    }
    if (m.card === "email") {
      const d = el("details"), s = el("summary", "", "Office email preview");
      s.append(el("span", "ck-tag", "Demo, not sent"));
      d.append(s, rowsList([["To", m.mail.to], ["Subject", m.mail.subject]]), rowsList(m.mail.rows)); d.open = true; c.append(d);
    }
    return c;
  }
  function draw(m, animate) {
    const w = el("div", `ck-msg ck-${m.from}${animate ? " ck-in" : ""}`), b = el("div", "ck-bubble");
    if (m.from === "bot") rich(b, m.text); else b.textContent = m.text;
    w.append(b); if (m.card) w.append(card(m));
    msgs.append(w); return w;
  }

  /* ---------- Quick replies, date and time pickers ---------- */
  const D = (iso, o) => new Date(iso + "T00:00:00Z").toLocaleDateString("en-US", Object.assign({ timeZone: "UTC" }, o));
  function datePicker(ui) {
    const box = el("div", "ck-pick"), first = addDays(ui.today, [6, 0].includes(dow(ui.today)) ? (8 - dow(ui.today)) % 7 : 1 - dow(ui.today));
    let start = first;
    while (ui.from && addDays(start, 7) <= ui.from) start = addDays(start, 7);
    const paint = () => {
      box.textContent = "";
      const nav = el("div", "ck-nav"), p = button("", "", () => { start = addDays(start, -14); if (start < first) start = first; paint(); }), n = button("", "", () => { start = addDays(start, 14); paint(); });
      p.innerHTML = svg("prev"); n.innerHTML = svg("next"); p.setAttribute("aria-label", "Earlier dates"); n.setAttribute("aria-label", "Later dates");
      p.disabled = start <= first; n.disabled = addDays(start, 14) > ui.max;
      nav.append(p, el("span", "", `${D(start, { month: "short", day: "numeric" })} – ${D(addDays(start, 11), { month: "short", day: "numeric", year: "numeric" })}`), n);
      const g = el("div", "ck-days");
      ["Mon", "Tue", "Wed", "Thu", "Fri"].forEach((x) => g.append(el("small", "", x)));
      [0, 1, 2, 3, 4, 7, 8, 9, 10, 11].forEach((i) => {
        const iso = addDays(start, i), b = button("", "", () => send(iso, D(iso, { weekday: "long", month: "long", day: "numeric", year: "numeric" })));
        b.append(el("b", "", +iso.slice(8)), el("span", "", D(iso, { month: "short" })));
        b.setAttribute("aria-label", D(iso, { weekday: "long", month: "long", day: "numeric" }));
        b.disabled = iso < ui.today || iso > ui.max; g.append(b);
      });
      box.append(nav, g);
    };
    paint(); return box;
  }
  function drawTail() {
    tail.textContent = "";
    const ui = S.ui || {};
    if (ui.widget === "date") tail.append(datePicker(ui));
    if (ui.widget === "time") { const g = el("div", "ck-slots"); (ui.slots || []).forEach((s) => g.append(button("ck-chip", s, () => send(s)))); tail.append(g); }
    if (ui.chips && ui.chips.length) {
      const c = el("div", "ck-chips");
      ui.chips.forEach((x) => {
        const cls = "ck-chip" + (x.primary ? " ck-primary" : "");
        if (x.href) { const a = el("a", cls, x.label); a.href = x.href; c.append(a); }
        else c.append(button(cls, x.label, () => (x.action === "download-draft" ? download(bot.state.data) : send(x.label))));
      });
      tail.append(c);
    }
    input.placeholder = ui.placeholder || "Type your message…";
    input.inputMode = ui.inputType || "text";
  }
  // Keep the top of a tall new message in view instead of jumping past it.
  function scroll(node) {
    const bottom = log.scrollHeight - log.clientHeight;
    const top = node ? node.offsetTop - 12 : bottom;
    log.scrollTo({ top: Math.min(top, bottom), behavior: calm ? "auto" : "smooth" });
  }

  /* ---------- Conversation ---------- */
  let queue = Promise.resolve(), epoch = 0;
  const wait = (ms) => new Promise((r) => setTimeout(r, calm ? 60 : ms));
  function push(m, animate) { S.log.push(m); return draw(m, animate); }
  async function reply(out, mine) {
    let first;
    S.next = out; persist(); // finished on the next page if the visitor navigates mid-reply
    while (out.messages.length) {
      const m = out.messages[0];
      const dots = el("div", "ck-msg ck-bot ck-typing"); dots.innerHTML = '<div class="ck-bubble"><i></i><i></i><i></i></div>'; dots.setAttribute("aria-hidden", "true");
      msgs.append(dots); scroll();
      await wait(Math.min(900, 350 + m.text.length * 3));
      dots.remove();
      if (mine !== epoch) return;
      out.messages.shift();
      const n = push(Object.assign({ from: "bot" }, m), true); first = first || n; scroll(first);
    }
    S.ui = out.ui; S.next = null; persist(); drawTail(); scroll(first);
  }
  function send(text, label) {
    text = text.trim(); if (!text) return;
    const mine = epoch;
    tail.textContent = ""; S.ui = {}; // stops a double click from submitting twice
    push({ from: "user", text: label || text }, true); scroll();
    queue = queue.then(async () => {
      if (mine !== epoch) return;
      let out;
      try { out = await bot.handle(text); }
      catch (e) { console.error(e); out = { messages: [{ text: `Something went wrong on my side, but your details are safe. Please try again, or call us at ${C.phone}.` }], ui: {} }; }
      if (mine !== epoch) return;
      await reply(out, mine);
    });
  }
  function restart() {
    epoch++; S = Object.assign(fresh(), { view: "open" }); bot = createBot(null, opts); msgs.textContent = ""; tail.textContent = ""; askBar.hidden = true; input.value = "";
    queue = reply(bot.welcome(), epoch);
  }

  /* ---------- Receipt ---------- */
  function download(b) {
    const h = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const rows = view(b).map(([, k, v]) => `<tr><th>${h(k)}</th><td>${h(v)}</td></tr>`).join("");
    const when = b.submittedAt ? new Date(b.submittedAt).toLocaleString("en-US", { timeZone: C.timeZone, dateStyle: "long", timeStyle: "short" }) + " (Central)" : "Not submitted";
    const html = `<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${h(b.id || "Inspection details")} | ${h(C.company)}</title><style>body{font:15px/1.5 Inter,system-ui,sans-serif;color:#141a24;max-width:640px;margin:40px auto;padding:0 20px}header{border-bottom:3px solid #f26a1b;padding-bottom:16px}h1{font:700 24px Sora,system-ui,sans-serif;margin:0}h2{color:#b4400d;margin:24px 0 4px}table{width:100%;border-collapse:collapse;margin:20px 0}th,td{text-align:left;vertical-align:top;padding:10px 0;border-bottom:1px solid #dde3ea;overflow-wrap:anywhere}th{width:38%;color:#4a5566;font-weight:500}footer{color:#4a5566;font-size:13px}</style><header><h1>${h(C.company)}</h1>${h(C.site.address)} · ${h(C.site.phone.text)}</header><h2>${h(b.id || "Unsaved request")}</h2>Free roof inspection request<table>${rows}<tr><th>Submitted</th><td>${h(when)}</td></tr></table><footer>Demo receipt. No real appointment has been made. The date and time are preferences only.</footer></html>`;
    const a = el("a"); a.href = URL.createObjectURL(new Blob([html], { type: "text/html" })); a.download = `${C.company.toLowerCase().replace(/\W+/g, "-")}-${b.id || "inspection-details"}.html`;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ---------- Open, minimize, close ---------- */
  function fit() { // follow the on-screen keyboard on phones
    const v = window.visualViewport, on = v && small.matches && !win.hidden;
    win.style.height = on ? v.height + "px" : ""; win.style.top = on ? v.offsetTop + "px" : "";
  }
  function setView(v, focus) {
    S.view = v; const open = v === "open";
    win.hidden = !open; launch.hidden = open; launch.setAttribute("aria-expanded", open);
    launch.classList.toggle("ck-pill", v === "min"); launch.querySelector("span").textContent = v === "min" ? "Continue chat" : "";
    document.documentElement.classList.toggle("ck-lock", open && small.matches);
    askBar.hidden = true;
    if (open) { if (!S.log.length) queue = reply(bot.welcome(), epoch); fit(); log.scrollTop = log.scrollHeight; if (focus && !small.matches) input.focus(); }
    else if (focus) launch.focus();
    if (S.log.length) persist();
  }
  launch.addEventListener("click", () => setView("open", true));
  root.addEventListener("click", (e) => {
    const b = e.target.closest("[data-a]"); if (!b) return;
    const a = b.dataset.a;
    if (a === "min") setView("min", true);
    if (a === "close") setView("closed", true);
    if (a === "restart") { askBar.hidden = false; askBar.querySelector("button").focus(); }
    if (a === "restart-no") { askBar.hidden = true; input.focus(); }
    if (a === "restart-yes") { restart(); if (!small.matches) input.focus(); }
  });
  win.addEventListener("keydown", (e) => { if (e.key === "Escape") setView("min", true); });
  form.addEventListener("submit", (e) => { e.preventDefault(); const v = input.value; input.value = ""; send(v); });
  if (window.visualViewport) { visualViewport.addEventListener("resize", fit); visualViewport.addEventListener("scroll", fit); }
  small.addEventListener("change", () => { fit(); document.documentElement.classList.toggle("ck-lock", S.view === "open" && small.matches); });

  // Complete a reply that a page change interrupted.
  if (S.next) { S.next.messages.forEach((m) => S.log.push(Object.assign({ from: "bot" }, m))); S.ui = S.next.ui; S.next = null; }
  S.log.forEach((m) => draw(m)); drawTail();
  setView(S.view === "open" && small.matches ? "min" : S.view || "closed");
})();
