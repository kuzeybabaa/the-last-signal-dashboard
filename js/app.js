/* THE LAST SIGNAL — development dashboard. Vanilla JS, no build step.
   Everything shown comes from data/project-status.json (built by tools/website/build_status.py). */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const STATES = ["verified", "tested", "coded", "in_progress", "planned"];
  const STATE_ICON = { verified: "✓", tested: "✓", coded: "</>", in_progress: "…", planned: "○" };
  const STATE_COLOR = { verified: "var(--ok)", tested: "var(--blue)", coded: "var(--violet)", in_progress: "var(--warn)", planned: "#3a404d" };

  let D = null;
  let lang = localStorage.getItem("tls-lang") || ((navigator.language || "").toLowerCase().startsWith("tr") ? "tr" : "en");
  const introShown = !sessionStorage.getItem("tls-intro");
  let showAllCommits = false;
  let activeTab = "completed";
  let lastFocus = null;

  const t = (k) => (window.I18N[lang] && window.I18N[lang][k]) || window.I18N.en[k] || k;
  const L = (o, base = "") => (o ? o[base + lang] ?? o[base + "en"] ?? "" : "");
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const pct = (x) => (x * 100).toFixed(1);
  const locale = () => (lang === "tr" ? "tr-TR" : "en-GB");
  const fmtDate = (iso, time) => {
    if (!iso) return "—";
    const d = new Date(iso.length === 10 ? iso + "T12:00:00" : iso);
    return d.toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric", ...(time ? { hour: "2-digit", minute: "2-digit" } : {}) });
  };
  const catName = (id) => {
    const c = D.progress.categories.find((x) => x.id === id);
    return c ? L(c) : t("cat_" + id);
  };
  const chapterOf = (id) => D.progress.chapters.find((c) => c.id === id);
  const itemsById = () => Object.fromEntries(D.items.map((i) => [i.id, i]));
  const stLabel = (s) => t("status_" + s);
  const stBadge = (s) => `<span class="st st--${s}" title="${esc(stLabel(s))}" aria-label="${esc(stLabel(s))}">${esc(STATE_ICON[s])}</span>`;
  const bar = (p) => `<div class="bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct(p)}"><i data-w="${pct(p)}"></i></div>`;

  function itemLi(i, withState = true) {
    const note = i["note_" + lang] || i.note_en;
    const test = i["test_" + lang] || i.test_en;
    return `<li>${stBadge(i.st)}<div>${esc(L(i))}${withState ? ` <span class="st-label">· ${esc(stLabel(i.st))}</span>` : ""}
      ${test ? `<small>${esc(test)}</small>` : ""}${note ? `<small>${esc(note)}</small>` : ""}</div></li>`;
  }

  /* ---------------- static strings ---------------- */
  function applyStatic() {
    document.documentElement.lang = lang;
    $$("[data-i18n]").forEach((el) => (el.textContent = t(el.dataset.i18n)));
    $$("[data-i18n-aria]").forEach((el) => el.setAttribute("aria-label", t(el.dataset.i18nAria)));
    $$(".lang button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.lang === lang)));
  }

  /* ---------------- hero ---------------- */
  const ago = (iso) => {
    const sec = (new Date(iso) - Date.now()) / 1000;
    const rtf = new Intl.RelativeTimeFormat(lang, { numeric: "auto" });
    for (const [u, n] of [["day", 86400], ["hour", 3600], ["minute", 60]]) if (Math.abs(sec) >= n) return rtf.format(Math.round(sec / n), u);
    return rtf.format(Math.round(sec), "second");
  };

  function renderHero() {
    $("#navUpdated").textContent = `${t("updatedWord")} ${ago(D.generatedAt)}`;
    $("#navUpdated").title = fmtDate(D.generatedAt, true);
    $("#releaseDate").textContent = new Date(D.release.date).toLocaleDateString(locale(), { day: "numeric", month: "long", year: "numeric" });
    const lc = D.lastCommit;
    $("#pinText").textContent = lc ? lc[lang] || lc.message : "—";
    $("#pinTime").textContent = lc ? ago(lc.date) : "";
    const gh = $("#ghLink");
    if (D.repo.public) {
      gh.href = D.repo.url;
      gh.removeAttribute("aria-disabled");
      $("span", gh).textContent = t("heroGithub");
    } else {
      gh.removeAttribute("href");
      gh.setAttribute("aria-disabled", "true");
      $("span", gh).textContent = t("heroGithubPrivate");
    }
  }

  // Big progress panel under the hero: number, chips, status-scale bar with chapter markers.
  function renderOP() {
    const P = D.progress;
    const chs = P.chapters.filter((c) => c.id !== "future");
    const lead = chs.reduce((a, c) => (c.progress > a.progress ? c : a), chs[0]);
    const ut = D.unitTests;
    const openBugs = D.bugs.filter((b) => b.status === "open").length;
    const sv = D.statusValues;
    const ticks = ["in_progress", "coded", "tested"].map((s) => `<span class="track__tick" style="left:${sv[s] * 100}%"></span>`).join("");
    const marks = chs.map((c) => {
      const isLead = c === lead;
      const face = c.image ? `<span class="mk__f" style="background-image:url('${esc(c.image)}')"></span>` : `<span class="mk__f"></span>`;
      return `<span class="mk ${isLead ? "mk--lead" : ""}" style="left:${pct(c.progress)}%" title="${esc(L(c))} · ${pct(c.progress)}%">${isLead ? `<span class="mk__tip">${esc(L(c))} · ${pct(c.progress)}%</span>` : ""}${face}</span>`;
    }).join("");
    const lbl = [["in_progress", ""], ["coded", "tl--low"], ["tested", ""]].map(([s, cls]) => `<span class="tl ${cls}" style="left:${sv[s] * 100}%"><b>${Math.round(sv[s] * 100)}%</b><span>${esc(stLabel(s))}</span></span>`).join("");
    const chip = (v, l) => `<div><b>${v}</b><span>${esc(l)}</span></div>`;
    $("#op").innerHTML = `
      <div class="op__head">
        <div>
          <p class="op__label">${esc(t("opLabel"))}</p>
          <div class="op__pct"><span data-count="${pct(P.overall)}">0</span><sup>%</sup></div>
          <p class="op__lead">${esc(t("opLeader"))}: <b>${esc(L(lead))}</b> ${esc(lead["sub_" + lang])} · <kbd>Studio</kbd> ${esc(t("playable"))}.</p>
        </div>
        <div class="op__chips">
          ${chip(esc(t("playableShort")), t("opFurthest"))}
          ${chip(`<span data-count="${P.systemsTested}" data-dec="0">0</span>/${P.systemsTotal}`, t("stTested"))}
          ${chip(ut.ran ? `<span data-count="${ut.passed}" data-dec="0">0</span>/${ut.specs}` : "—", t("stUnit"))}
          ${chip(`<span data-count="${openBugs}" data-dec="0">0</span>`, t("stBugs"))}
        </div>
      </div>
      <div class="track" role="img" aria-label="${esc(t("opLabel"))}: ${pct(P.overall)}%">
        <div class="track__marks">${marks}</div>
        <div class="track__bar"><span class="track__fill" data-fill="${pct(P.overall)}"></span>${ticks}</div>
        <div class="track__labels">${lbl}<span class="tl tl--low tl--zone" style="left:75%">${esc(t("trackZone"))}</span><span class="tl tl--end" style="left:100%"><b>100%</b><span>${esc(stLabel("verified"))}</span></span></div>
      </div>
      <div class="op__foot"><span><b>${esc(t("opSystems").replace("{n}", P.systemsTotal))}</b>${esc(t("opUpdated"))}</span><a class="pillbtn" href="#method">${esc(t("opHow"))} →</a></div>`;
    const recent = D.commits.slice(0, 3);
    $("#wcStrip").innerHTML = `<span class="wc__label">${esc(t("changesTitle"))}</span>` + recent.map((c) =>
      `<a href="#changes"><i></i><time datetime="${esc(c.date)}">${esc(fmtDate(c.date))}</time><span>${esc(c[lang] || c.message)}</span></a>`).join("");
  }

  function tickCountdown() {
    if (!D) return;
    let ms = new Date(D.release.date) - Date.now();
    const box = $("#countdown");
    if (ms <= 0) {
      box.innerHTML = `<div style="grid-column:1/-1"><b>${esc(t("released"))}</b></div>`;
      return;
    }
    const parts = { d: 864e5, h: 36e5, m: 6e4, s: 1e3 };
    for (const [k, v] of Object.entries(parts)) {
      const n = Math.floor(ms / v);
      ms -= n * v;
      const el = $(`[data-cd="${k}"]`, box);
      if (el) el.textContent = String(n).padStart(k === "d" ? 1 : 2, "0");
    }
  }

  /* ---------------- overall ---------------- */
  function renderOverall() {
    const P = D.progress;
    const total = P.systemsTotal;
    const ut = D.unitTests;
    const openBugs = D.bugs.filter((b) => b.status === "open").length;
    const seg = STATES.map((s) => `<i style="background:${STATE_COLOR[s]}" data-w="${((P.stages[s] / total) * 100).toFixed(2)}" title="${esc(stLabel(s))}: ${P.stages[s]}"></i>`).join("");
    const act = D.activity || [];
    const max = Math.max(1, ...act.map((a) => a.n));
    const bw = 100 / Math.max(1, act.length);
    const bars = act.map((a, i) => `<rect x="${(i * bw + bw * 0.15).toFixed(2)}" y="${(56 - (a.n / max) * 52).toFixed(1)}" width="${(bw * 0.7).toFixed(2)}" height="${Math.max(a.n ? 2 : 0, (a.n / max) * 52).toFixed(1)}" rx="0.6" style="transition-delay:${i * 18}ms"><title>${esc(fmtDate(a.date))}: ${a.n}</title></rect>`).join("");
    const lc = D.lastCommit;
    $("#overall").className = "overall overall--flat glass reveal in";
    $("#overall").innerHTML = `
      <div>
        <p class="overall__title">${esc(t("overallTitle"))}</p>
        <p class="overall__scope">${esc(t("overallScope"))}</p>
        <div class="stagebar" role="img" aria-label="${esc(STATES.map((s) => `${stLabel(s)} ${P.stages[s]}`).join(", "))}">${seg}</div>
        <ul class="legend">${STATES.map((s) => `<li><i style="background:${STATE_COLOR[s]}"></i>${esc(stLabel(s))} · ${P.stages[s]}</li>`).join("")}</ul>
        <div class="stats">
          <div class="stat"><b><span data-count="${P.systemsTested}" data-dec="0">0</span><small> / ${total}</small></b><span>${esc(t("stTested"))}</span></div>
          <div class="stat"><b><span data-count="${P.systemsVerified}" data-dec="0">0</span><small> / ${total}</small></b><span>${esc(t("stVerified"))}</span></div>
          <div class="stat"><b><span data-count="${D.checklist.done}" data-dec="0">0</span><small> / ${D.checklist.total}</small></b><span>${esc(t("stChecklist"))} — ${esc(t("stChecklistHint"))}</span></div>
          <div class="stat"><b style="color:${openBugs ? "var(--warn)" : "var(--ok)"}"><span data-count="${openBugs}" data-dec="0">0</span></b><span>${esc(t("stBugs"))}</span></div>
          <div class="stat"><b>${ut.ran ? `<span data-count="${ut.passed}" data-dec="0">0</span><small> / ${ut.specs}</small>` : `<small>${esc(t("stUnitNone"))}</small>`}</b><span>${esc(t("stUnit"))}</span></div>
          <div class="stat"><b>${D.pendingReview}</b><span>${esc(t("stReview"))}</span></div>
          <div class="stat stat--wide"><b>${lc ? esc(lc[lang] || lc.message) : "—"}</b><span>${esc(t("stLastCommit"))} · ${lc ? `<code>${esc(lc.sha)}</code> · ${esc(fmtDate(lc.date, true))}` : ""}</span></div>
          <div class="stat stat--wide"><b>${esc(fmtDate(D.generatedAt, true))}</b><span>${esc(t("stUpdated"))}${D.build ? ` · ${esc(t("build"))} #${esc(D.build.number)}` : ""}</span></div>
        </div>
        <div class="activity"><h3>${esc(t("activityTitle"))}</h3><svg viewBox="0 0 100 56" preserveAspectRatio="none" role="img" aria-label="${esc(t("activityTitle"))}">${bars}</svg></div>
      </div>`;
  }

  /* ---------------- chapters ---------------- */
  function chapterTags(ch) {
    if (ch.id === "future") return `<span class="tag tag--dim">${esc(t("plannedTag"))}</span>`;
    const g = ch.areas.gameplay, e = ch.areas.environment;
    let out = "";
    if (g && g.progress >= 0.8) out += `<span class="tag tag--ok tag--live">${esc(t("playable"))}</span>`;
    else out += `<span class="tag tag--warn tag--live">${esc(t("inDev"))}</span>`;
    if (e && e.items.some((id) => itemsById()[id].st === "in_progress")) out += `<span class="tag tag--violet">${esc(t("needsArt"))}</span>`;
    return out;
  }

  function renderChapters() {
    $("#chapterGrid").innerHTML = D.progress.chapters.map((ch, i) => {
      const done = ch.counts.tested + ch.counts.verified;
      const img = ch.image ? `style="background-image:url('${esc(ch.image)}')"` : "";
      return `<button class="chapter reveal" type="button" data-chapter="${esc(ch.id)}" style="transition-delay:${i * 70}ms" aria-label="${esc(L(ch))}: ${pct(ch.progress)}%">
        <div class="chapter__img ${ch.image ? "" : "chapter__img--future"}" ${img}></div>
        <div class="chapter__body">
          <div class="chapter__top"><h3>${esc(L(ch))}</h3><span class="chapter__pct"><span data-count="${pct(ch.progress)}">0</span>%</span></div>
          <p class="chapter__sub">${esc(ch["sub_" + lang])}</p>
          ${bar(ch.progress)}
          <div class="tags">${chapterTags(ch)}</div>
          <div class="chapter__foot"><span>${done} ${esc(t("done"))} · ${ch.total - done} ${esc(t("pending"))}</span><span>${esc(t("updated"))} ${esc(fmtDate(ch.lastChange))}</span></div>
        </div>
      </button>`;
    }).join("");
  }

  function openChapter(id, push = true) {
    const ch = chapterOf(id);
    if (!ch) return;
    const byId = itemsById();
    const areas = D.areas.map((a) => {
      const s = ch.areas[a.id];
      if (!s) return `<div class="area"><div class="area__head"><h3>${esc(L(a))}</h3><span class="st-label">—</span></div><p class="empty">${esc(t("noItems"))}</p></div>`;
      const its = s.items.map((x) => byId[x]);
      const done = its.filter((i) => i.st === "tested" || i.st === "verified");
      const wait = its.filter((i) => !(i.st === "tested" || i.st === "verified"));
      return `<div class="area"><div class="area__head"><h3>${esc(L(a))}</h3><span><span data-count="${pct(s.progress)}">0</span>%</span></div>${bar(s.progress)}
        <ul class="items">${[...done, ...wait].map((i) => itemLi(i)).join("")}</ul></div>`;
    }).join("");
    $("#drawerBody").innerHTML = `
      <div class="drawer__hero" style="${ch.image ? `background-image:url('${esc(ch.image)}')` : "background:radial-gradient(circle at 30% 40%,rgba(139,92,246,.35),transparent 55%),#0b0d12"}"></div>
      <div class="drawer__content">
        <span class="eyebrow">${esc(ch["sub_" + lang])}</span>
        <h2 id="drawerTitle">${esc(L(ch))} · ${pct(ch.progress)}%</h2>
        <div class="tags" style="margin:12px 0 6px">${chapterTags(ch)}</div>
        ${bar(ch.progress)}
        ${areas}
      </div>`;
    const dr = $("#drawer");
    lastFocus = document.activeElement;
    dr.classList.add("open");
    dr.setAttribute("aria-hidden", "false");
    document.body.style.overflow = "hidden";
    requestAnimationFrame(() => {
      dr.classList.add("show");
      $$(".bar i", dr).forEach((b) => (b.style.width = b.dataset.w + "%"));
      $$("[data-count]", dr).forEach(countUp);
      $(".drawer__panel", dr).focus();
    });
    if (push && location.hash !== "#/chapter/" + id) history.pushState(null, "", "#/chapter/" + id);
  }

  function closeChapter() {
    const dr = $("#drawer");
    if (!dr.classList.contains("open")) return;
    dr.classList.remove("show");
    dr.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    setTimeout(() => dr.classList.remove("open"), reduced ? 0 : 400);
    if (location.hash.startsWith("#/chapter/")) history.replaceState(null, "", "#chapters");
    if (lastFocus) lastFocus.focus();
  }

  /* ---------------- categories ---------------- */
  function catState(p) {
    if (p >= 0.999) return ["verified", "tag--ok"];
    if (p >= 0.75) return ["tested", "tag--blue"];
    if (p >= 0.3) return ["in_progress", "tag--warn"];
    return ["planned", "tag--dim"];
  }

  function renderCats() {
    const byId = itemsById();
    $("#cats").innerHTML = D.progress.categories.map((c, i) => {
      const its = c.items.map((x) => byId[x]);
      const done = its.filter((x) => x.st === "tested" || x.st === "verified");
      const wait = its.filter((x) => !(x.st === "tested" || x.st === "verified"));
      const [st, cls] = catState(c.progress);
      const lcm = c.lastCommit;
      return `<div class="cat reveal" style="transition-delay:${(i % 6) * 50}ms">
        <button type="button" aria-expanded="false" aria-controls="cat-${c.id}">
          <span class="cat__num">${String(i + 1).padStart(2, "0")}</span>
          <span class="cat__name">${esc(L(c))}</span>
          <span class="cat__pct"><span data-count="${pct(c.progress)}">0</span>%</span>
          ${bar(c.progress)}
          <span class="cat__meta"><span class="tag ${cls}">${esc(stLabel(st))}</span>
            <span>${esc(t("testState"))}: ${done.length}/${its.length}</span>
            <span>${esc(t("weight"))} ${c.weight}%</span>
            <span>${esc(t("lastChange"))}: ${esc(fmtDate(lcm && lcm.date > (c.lastChange || "") ? lcm.date : c.lastChange))}</span>
            <svg class="chev" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg></span>
        </button>
        <div class="cat__body" id="cat-${c.id}">
          <h4>${esc(t("completedH"))}</h4>${done.length ? `<ul class="items">${done.map((x) => itemLi(x)).join("")}</ul>` : `<p class="empty">—</p>`}
          <h4>${esc(t("pendingH"))}</h4>${wait.length ? `<ul class="items">${wait.map((x) => itemLi(x)).join("")}</ul>` : `<p class="empty">—</p>`}
          ${lcm ? `<h4>${esc(t("lastChange"))}</h4><p class="cat__last"><code>${esc(lcm.sha)}</code> ${esc(fmtDate(lcm.date))} — ${esc(lcm[lang] || lcm.message)}</p>` : ""}
        </div>
      </div>`;
    }).join("");
  }

  /* ---------------- report ---------------- */
  const GROUPS = ["core", "prologue", "ch01", "ch02", "ch03"];
  function grouped(list) {
    return GROUPS.map((g) => {
      const its = list.filter((i) => i.ch.includes(g));
      if (!its.length) return "";
      const title = g === "core" ? t("coreSystems") : L(chapterOf(g));
      return `<h3 class="group-title">${esc(title)}</h3>${its.map((i) => `<ul class="items">${itemLi(i)}</ul>`).join("")}`;
    }).join("");
  }

  function issueHtml(b) {
    const sev = { critical: ["sevCritical", "tag--err"], high: ["sevHigh", "tag--err"], medium: ["sevMedium", "tag--warn"], low: ["sevLow", "tag--blue"], info: ["sevInfo", "tag--dim"] }[b.severity];
    const text = lang === "en" && b.en ? b.en : b.tr;
    const orig = lang === "en" && !b.en ? ` <small>(${esc(t("origTr"))})</small>` : "";
    return `<div class="issue"><span class="tag ${sev[1]}">${esc(t(sev[0]))}</span><div>${esc(text)}${orig}${b.status !== "open" ? `<small>${esc(b.state_tr)}</small>` : ""}</div></div>`;
  }

  function renderReport() {
    const r1 = D.items.filter((i) => i.scope !== "future");
    const completed = r1.filter((i) => i.st === "verified" || i.st === "tested");
    const dev = r1.filter((i) => i.st === "in_progress" || i.st === "coded");
    const remaining = r1.filter((i) => i.st === "planned");
    const open = D.bugs.filter((b) => b.status === "open");
    const fixed = D.bugs.filter((b) => b.status === "fixed");
    const info = D.bugs.filter((b) => b.status === "info");
    const pf = D.perf;
    const nm = `<b class="nm">${esc(t("notMeasured"))}</b>`;
    const today = new Date().toISOString().slice(0, 10);
    const nextIdx = D.milestones.findIndex((m) => !m.done && m.date >= today);
    const tabs = [
      ["completed", "tabCompleted", completed.length, `<p class="explain">${esc(t("exCompleted"))}</p><div class="cols">${grouped(completed)}</div>`],
      ["dev", "tabDev", dev.length, `<p class="explain">${esc(t("exDev"))}</p><div class="cols">${grouped(dev)}</div>`],
      ["remaining", "tabRemaining", remaining.length, `<p class="explain">${esc(t("exRemaining"))}</p><div class="cols">${grouped(remaining)}</div>`],
      ["issues", "tabIssues", open.length, `<p class="explain">${esc(t("exIssues"))}</p>${open.map(issueHtml).join("") || `<p class="empty">—</p>`}
        <h3 class="group-title" style="margin-top:24px">${esc(t("fixedIssues"))}</h3>${fixed.map(issueHtml).join("")}
        <h3 class="group-title" style="margin-top:24px">${esc(t("infoIssues"))}</h3>${info.map(issueHtml).join("")}`],
      ["tests", "tabTests", D.tests.length, `<p class="explain">${esc(t("exTests"))}</p>${D.tests.map((s, i) => {
        const title = lang === "en" && s.en ? s.en : s.tr;
        const res = s.pass || s.fail ? `<span class="tag ${s.fail ? "tag--err" : "tag--ok"}">${s.pass} ${esc(t("passed"))}${s.fail ? ` · ${s.fail} ${esc(t("failed"))}` : ""}</span>` : `<span class="tag tag--blue">${esc(t("measured"))}</span>`;
        const rows = s.rows.length ? `<table><tbody>${s.rows.map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join("")}</tr>`).join("")}</tbody></table>${lang === "en" ? `<small class="empty">${esc(t("origTr"))}</small>` : ""}` : "";
        return `<div class="test"><button type="button" aria-expanded="false" aria-controls="test-${i}"><span class="test__date">${esc(fmtDate(s.date))}</span><span>${esc(title)}${s.bugsFound ? ` <small class="st-label">· ${s.bugsFound} ${esc(t("bugsFound"))}</small>` : ""}</span>${res}</button><div class="test__rows" id="test-${i}">${rows}</div></div>`;
      }).join("")}`],
      ["perf", "tabPerf", "", `<p class="explain">${esc(t("exPerf"))}</p><div class="perf">
        <div class="stat"><b>${esc(pf.fpsAvg)}</b><span>${esc(t("perfFps"))}</span></div>
        <div class="stat"><b>${esc(pf.frameP99)}</b><span>${esc(t("perfP99"))}</span></div>
        <div class="stat"><b>${esc(pf.frameWorst)}</b><span>${esc(t("perfWorst"))}</span></div>
        <div class="stat">${pf.memory ? `<b>${esc(pf.memory)}</b>` : nm}<span>${esc(t("perfMem"))}</span></div>
        <div class="stat">${pf.loadTime ? `<b>${esc(pf.loadTime)}</b>` : nm}<span>${esc(t("perfLoad"))}</span></div>
        <div class="stat">${pf.mobile ? `<b>${esc(pf.mobile)}</b>` : nm}<span>${esc(t("perfMobile"))}</span></div>
        <div class="stat stat--wide"><b>${esc(L(D.perfDevice))}</b><span>${esc(t("perfDevice"))} · ${esc(pf["source_" + lang])} · ${esc(fmtDate(pf.date))}</span></div>
        ${pf.objects.map((o) => `<div class="stat"><b>${esc(o.v)}</b><span>${esc(t("perfObjects"))} · ${esc(L(chapterOf(o.ch)))}</span></div>`).join("")}
      </div>`],
      ["milestones", "tabMilestones", D.milestones.length, `<p class="explain">${esc(t("exMs"))}</p><ul class="ms">${D.milestones.map((m, i) => `<li class="${m.done ? "done" : i === nextIdx ? "next" : ""}"><span class="test__date">${esc(fmtDate(m.date))}</span><span class="ms__dot"></span><span>${esc(L(m))}</span></li>`).join("")}</ul>`],
    ];
    $("#reportTabs").innerHTML = tabs.map(([id, key, n]) => `<button role="tab" id="tab-${id}" type="button" aria-selected="${id === activeTab}" aria-controls="panel-${id}" tabindex="${id === activeTab ? 0 : -1}" data-tab="${id}">${esc(t(key))}${n !== "" ? `<span class="count">${n}</span>` : ""}</button>`).join("");
    $("#reportPanels").innerHTML = tabs.map(([id, , , html]) => `<div class="tabpanel glass" role="tabpanel" id="panel-${id}" aria-labelledby="tab-${id}" ${id === activeTab ? "" : "hidden"}>${html}</div>`).join("");
  }

  function selectTab(id, focus) {
    activeTab = id;
    $$("#reportTabs [role=tab]").forEach((b) => {
      const on = b.dataset.tab === id;
      b.setAttribute("aria-selected", on);
      b.tabIndex = on ? 0 : -1;
      if (on && focus) b.focus();
    });
    $$("#reportPanels [role=tabpanel]").forEach((p) => (p.hidden = p.id !== "panel-" + id));
  }

  /* ---------------- commits ---------------- */
  function renderCommits() {
    const list = showAllCommits ? D.commits : D.commits.slice(0, 20);
    const repo = D.repo;
    $("#commits").innerHTML = list.map((c, i) => {
      const title = c[lang] || c.message;
      const chTags = (c.chapters || []).map((x) => `<span class="tag tag--violet">${esc(L(chapterOf(x)))}</span>`).join("");
      const link = repo.public ? `<a href="${esc(repo.url)}/commit/${esc(c.full)}" target="_blank" rel="noopener">${esc(t("viewCommit"))} ↗</a>` : `<span>${esc(t("privateRepo"))}</span>`;
      return `<article class="commit glass reveal" style="transition-delay:${(i % 6) * 40}ms">
        <div class="commit__top"><span class="commit__cat">${esc(catName(c.cat))}</span><time datetime="${esc(c.date)}">${esc(fmtDate(c.date, true))}</time></div>
        <p>${esc(title)}</p>
        ${c[lang] && c.message !== title ? `<span class="commit__orig">${esc(c.message)}</span>` : ""}
        <div class="tags">${chTags}${c.reviewed ? "" : `<span class="tag tag--warn">${esc(t("awaitingReview"))}</span>`}</div>
        <div class="commit__foot"><span><code>${esc(c.sha)}</code>${c.files != null ? ` · ${c.files} ${esc(t("files"))}` : ""}</span>${link}</div>
      </article>`;
    }).join("");
    const btn = $("#moreCommits");
    btn.hidden = D.commits.length <= 20;
    btn.textContent = t(showAllCommits ? "showLess" : "viewAll") + (showAllCommits ? "" : ` (${D.commits.length})`);
  }

  /* ---------------- quality ---------------- */
  function renderQA() {
    const s = D.tests;
    const pass = s.reduce((a, x) => a + x.pass, 0);
    const fail = s.reduce((a, x) => a + x.fail, 0);
    const ut = D.unitTests;
    const crit = D.bugs.filter((b) => b.status === "open" && b.severity === "critical").length;
    const lastQa = s.map((x) => x.date).sort().pop();
    const box = (label, val, cls, tab) => `<button type="button" class="stat" data-goto="${tab}"><b class="${cls || ""}">${val}</b><span>${esc(label)}</span></button>`;
    $("#qa").innerHTML = [
      box(t("qaStudio"), s.length, "", "tests"),
      box(t("qaChecks"), pass, "ok", "tests"),
      box(t("qaFailed"), fail, fail ? "err" : "ok", "tests"),
      box(t("qaAuto"), ut.specs, "", "completed"),
      box(t("qaAutoPass"), ut.ran ? `${ut.passed}<small> / ${ut.specs}</small>` : `<small>${esc(t("stUnitNone"))}</small>`, ut.ran && !ut.failed ? "ok" : "warn", "completed"),
      box(t("qaPendingTests"), D.progress.systemsTotal - D.progress.systemsTested, "warn", "remaining"),
      box(t("qaLastQa"), `<small>${esc(fmtDate(lastQa))}</small>`, "", "tests"),
      box(t("qaBuild"), `<small>${esc(fmtDate(D.generatedAt, true))}${D.build ? ` · #${esc(D.build.number)}` : ` · ${esc(t("qaBuildLocal"))}`}</small>`, "", "tests"),
      box(t("qaCritical"), crit, crit ? "err" : "ok", "issues"),
    ].join("");
  }

  /* ---------------- roadmap ---------------- */
  function renderRoad() {
    const byId = itemsById();
    const nameList = (its) => its.slice(0, 5).map((i) => `<li>${esc(L(i))}</li>`).join("") + (its.length > 5 ? `<li>+${its.length - 5}</li>` : "");
    const msFor = (id) => ({ prologue: "2027-03-17", ch01: "2027-03-17", ch02: "2027-03-17", ch03: "2027-03-17", release1: "2027-03-17" })[id];
    $("#road").innerHTML = D.roadmap.map((r, i) => {
      const ch = r.chapter ? chapterOf(r.chapter) : null;
      let its, prog;
      if (ch) { its = ch.items.map((x) => byId[x]); prog = ch.progress; }
      else { its = D.items.filter((x) => x.scope !== "future" && x.ch.includes("core")); prog = D.progress.overall; }
      const done = its.filter((x) => x.st === "tested" || x.st === "verified");
      const wait = its.filter((x) => !(x.st === "tested" || x.st === "verified"));
      const title = ch ? L(ch) : t("firstRelease");
      const fut = r.id === "future";
      const when = fut ? D.milestones.filter((m) => m.date > "2027-03-17").map((m) => fmtDate(m.date)).join(" · ") : fmtDate(msFor(r.id));
      return `<div class="phase reveal ${fut ? "phase--future" : ""}">
        <div class="phase__node">${String(i + 1).padStart(2, "0")}</div>
        <div class="phase__card glass">
          <div class="chapter__top"><h3>${esc(fut ? t("futureDev") : title)}</h3><span class="chapter__pct"><span data-count="${pct(prog)}">0</span>%</span></div>
          <p class="chapter__sub" style="margin-top:2px">${esc(when)}</p>
          ${bar(prog)}
          <div class="phase__grid">
            <div><h4>${esc(t("goal"))}</h4><p style="margin:0">${esc(r["goal_" + lang])}</p></div>
            <div><h4>${esc(t("deps"))}</h4><p style="margin:0;color:var(--muted)">${esc(r["dep_" + lang])}</p></div>
            ${done.length ? `<div><h4>${esc(t("doneList"))} · ${done.length}</h4><ul>${nameList(done)}</ul></div>` : ""}
            <div><h4>${esc(t("waitList"))} · ${wait.length}</h4><ul>${nameList(wait)}</ul></div>
          </div>
        </div>
      </div>`;
    }).join("");
  }

  /* ---------------- method ---------------- */
  function renderMethod() {
    const sv = D.statusValues;
    $("#methodBox").innerHTML = `
      <div>
        <h3>${esc(t("methodTitle"))}</h3>
        <p>${esc(t("methodP1"))}</p>
        <ul class="items">${Object.keys(sv).map((s) => `<li>${stBadge(s)}<div>${esc(stLabel(s))} — <b>${Math.round(sv[s] * 100)}%</b></div></li>`).join("")}</ul>
        <p>${esc(t("methodP2"))}</p>
        <p>${esc(t("methodP3"))}</p>
      </div>
      <div>
        <h3>${esc(t("methodWeights"))}</h3>
        <div class="weights">${D.progress.categories.map((c) => `<span>${esc(L(c))}</span><span>${c.weight}%</span>`).join("")}</div>
      </div>`;
    $("#footGen").textContent = `${t("generated")}: ${fmtDate(D.generatedAt, true)}${D.build ? ` · ${t("build")} #${D.build.number}` : ""}`;
  }

  /* ---------------- animation ---------------- */
  let io;
  function countUp(el) {
    const to = parseFloat(el.dataset.count ?? el.dataset.to);
    const dec = el.dataset.dec != null ? +el.dataset.dec : 1;
    const t0 = performance.now(), dur = reduced ? 900 : 2000;
    el.textContent = (0).toFixed(dec);
    const step = (now) => {
      const k = Math.min(1, (now - t0) / dur);
      el.textContent = (to * (1 - Math.pow(1 - k, 3))).toFixed(dec);
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    // Some embedded or hidden views pause animation frames while reporting "visible": never leave a 0 behind.
    setTimeout(() => (el.textContent = to.toFixed(dec)), dur + 150);
  }
  function animateIn(root) {
    root.classList.add("in");
    $$(".bar i, .stagebar i", root).forEach((b) => (b.style.width = b.dataset.w + "%"));
    $$("[data-count]", root).forEach((el) => { if (!el.dataset.done) { el.dataset.done = 1; countUp(el); } });
    $$("circle[data-offset]", root).forEach((c) => (c.style.strokeDashoffset = c.dataset.offset));
  }
  function observe() {
    io && io.disconnect();
    io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { animateIn(e.target); io.unobserve(e.target); } }), { threshold: 0.12 });
    $$(".reveal, .cat, .test").forEach((el) => (el.classList.contains("in") ? animateIn(el) : io.observe(el)));
  }

  /* ---------------- render all ---------------- */
  function renderAll() {
    applyStatic();
    if (!D) return;
    renderHero();
    renderOP();
    renderOverall();
    renderChapters();
    renderCats();
    renderReport();
    renderCommits();
    renderQA();
    renderRoad();
    renderMethod();
    tickCountdown();
    observe();
    const op = $("#op");
    const go = () => { $$("[data-count]", op).forEach(countUp); $(".track__fill", op).style.width = $(".track__fill", op).dataset.fill + "%"; };
    if (op.dataset.done) { $$("[data-count]", op).forEach((e) => (e.textContent = (+e.dataset.count).toFixed(e.dataset.dec != null ? +e.dataset.dec : 1))); $(".track__fill", op).style.width = $(".track__fill", op).dataset.fill + "%"; }
    else {
      op.dataset.done = 1;
      // A tab opened in the background pauses animation frames: start counting only once the page is seen.
      const start = () => setTimeout(go, introShown && !reduced ? 1900 : 150);
      if (document.visibilityState === "visible") start();
      else document.addEventListener("visibilitychange", function once() { if (document.visibilityState === "visible") { document.removeEventListener("visibilitychange", once); start(); } });
    }
    route();
  }

  function route() {
    const m = location.hash.match(/^#\/chapter\/([\w-]+)/);
    if (m) openChapter(m[1], false);
    else closeChapter();
  }

  /* ---------------- events ---------------- */
  document.addEventListener("click", (e) => {
    const lb = e.target.closest(".lang button");
    if (lb) { lang = lb.dataset.lang; localStorage.setItem("tls-lang", lang); const open = $("#drawer").classList.contains("open"); renderAll(); if (open) route(); return; }
    const ch = e.target.closest("[data-chapter]");
    if (ch) { openChapter(ch.dataset.chapter); return; }
    if (e.target.closest("[data-close]")) { closeChapter(); return; }
    const cat = e.target.closest(".cat > button, .test > button");
    if (cat) { const box = cat.parentElement; const o = box.classList.toggle("open"); cat.setAttribute("aria-expanded", o); return; }
    const tab = e.target.closest("[data-tab]");
    if (tab) { selectTab(tab.dataset.tab); return; }
    const go = e.target.closest("[data-goto]");
    if (go) { selectTab(go.dataset.goto); $("#report").scrollIntoView({ behavior: reduced ? "auto" : "smooth" }); return; }
    if (e.target.closest("#moreCommits")) { showAllCommits = !showAllCommits; renderCommits(); observe(); return; }
    if (e.target.closest("#menuBtn")) { const o = $("#navLinks").classList.toggle("open"); $("#menuBtn").setAttribute("aria-expanded", o); return; }
    if (e.target.closest("#navLinks a")) { $("#navLinks").classList.remove("open"); $("#menuBtn").setAttribute("aria-expanded", "false"); }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeChapter();
    const tab = e.target.closest && e.target.closest("[role=tab]");
    if (tab && (e.key === "ArrowRight" || e.key === "ArrowLeft")) {
      const tabs = $$("#reportTabs [role=tab]");
      const i = tabs.indexOf(tab) + (e.key === "ArrowRight" ? 1 : -1);
      selectTab(tabs[(i + tabs.length) % tabs.length].dataset.tab, true);
    }
    if (e.key === "Tab" && $("#drawer").classList.contains("open")) {
      const f = $$("#drawer button, #drawer [tabindex]").filter((x) => x.offsetParent !== null);
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  window.addEventListener("hashchange", route);
  window.addEventListener("scroll", () => $("#nav").classList.toggle("scrolled", scrollY > 40), { passive: true });
  const navIo = new IntersectionObserver((es) => es.forEach((e) => {
    if (e.isIntersecting) $$("#navLinks a").forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + e.target.id));
  }), { rootMargin: "-45% 0px -50% 0px" });
  $$("main > section").forEach((s) => navIo.observe(s));

  /* ---------------- boot ---------------- */
  applyStatic();
  if (!introShown) { const i = $(".intro"); if (i) i.remove(); }
  sessionStorage.setItem("tls-intro", "1");
  setInterval(() => D && ($("#navUpdated").textContent = `${t("updatedWord")} ${ago(D.generatedAt)}`), 60000);
  setInterval(tickCountdown, 1000);
  fetch("data/project-status.json", { cache: "no-cache" })
    .then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then((d) => { D = d; renderAll(); })
    .catch((err) => {
      console.error(err);
      ["#overall", "#chapterGrid", "#cats", "#commits", "#qa", "#road"].forEach((s) => ($(s).innerHTML = `<div class="error-box" role="alert">${esc(t("loadError"))}</div>`));
      $("#overall").classList.add("in");
    });
})();
