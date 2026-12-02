// Home page behavior: the ask-my-career console, scroll reveals, project filters
// and a command palette. Everything works without it; this only adds motion.
(function () {
  document.documentElement.classList.remove("no-js");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- Reveal on scroll ---------- */
  const io = "IntersectionObserver" in window
    ? new IntersectionObserver((entries) => {
        entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
      }, { threshold: 0.15 })
    : null;
  document.querySelectorAll(".rv").forEach((el) => (io ? io.observe(el) : el.classList.add("in")));

  /* ---------- Ask my career ---------- */
  const dataEl = document.getElementById("metrics-data");
  const out = document.getElementById("console-out");
  const form = document.getElementById("ask-form");
  if (dataEl && out && form) {
    const metrics = JSON.parse(dataEl.textContent);
    const input = document.getElementById("ask-input");
    const chips = [...document.querySelectorAll(".chip-q")];
    let token = 0;

    const STOP = new Set(["the", "a", "an", "and", "or", "to", "of", "in", "on", "for", "with", "how", "what", "do", "did", "does", "you", "your", "is", "are", "was", "can", "have", "has", "me", "about", "i", "it"]);
    const words = (s) => s.toLowerCase().replace(/[^a-z0-9\s-]/g, " ").split(/\s+/).filter((w) => w && !STOP.has(w));

    function route(q) {
      const ws = words(q);
      let best = null, bestScore = 0;
      for (const m of metrics) {
        let score = 0;
        for (const w of ws) {
          for (const k of m.keywords) {
            if (w === k) score += 2;
            else if (w.length > 3 && (k.startsWith(w) || w.startsWith(k))) score += 1;
          }
        }
        if (score > bestScore) { best = m; bestScore = score; }
      }
      return bestScore >= 2 ? best : null;
    }

    const escHtml = (s) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

    async function type(el, html, my) {
      if (reduce) { el.innerHTML = html; return; }
      // Type plain text, then swap in the highlighted version.
      const tmp = document.createElement("div");
      tmp.innerHTML = html;
      const text = tmp.textContent;
      for (let i = 0; i <= text.length; i += 2) {
        if (my !== token) return;
        el.innerHTML = escHtml(text.slice(0, i)) + '<span class="cursor"></span>';
        await new Promise((r) => setTimeout(r, 12));
      }
      el.innerHTML = html;
    }

    async function ask(q) {
      const my = ++token;
      const m = route(q);
      out.innerHTML = '<div class="q"></div><pre></pre><div class="result" aria-live="polite"></div>';
      const [qEl, pre, res] = out.children;
      qEl.textContent = "› " + q;
      const sql = m
        ? `<span class="kw">SELECT</span> <span class="fn">value</span>, <span class="fn">source</span>\n<span class="kw">FROM</span> governed_metrics\n<span class="kw">WHERE</span> name = <span class="id">'${m.name}'</span>;`
        : `<span class="kw">SELECT</span> <span class="fn">value</span>\n<span class="kw">FROM</span> governed_metrics\n<span class="kw">WHERE</span> name = <span class="id">?</span>;  <span class="q">-- no metric matched</span>`;
      await type(pre, sql, my);
      if (my !== token) return;
      if (m) {
        res.innerHTML = `<b>${escHtml(m.value)}</b><p>${escHtml(m.detail)}</p><span class="src">source: <a href="${m.href}">${escHtml(m.source)}</a></span>`;
      } else {
        res.classList.add("refuse");
        res.innerHTML = `<b>I don't have a metric for that.</b><p>Rather than guess, this console only answers from governed definitions. Try one of the suggested questions, or ask me directly.</p><span class="src">route: none · <a href="mailto:jen@aiwithjen.com">email Jen</a></span>`;
      }
      requestAnimationFrame(() => res.classList.add("show"));
    }

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const q = input.value.trim();
      if (!q) return;
      chips.forEach((c) => c.setAttribute("aria-pressed", "false"));
      ask(q);
    });
    chips.forEach((c) =>
      c.addEventListener("click", () => {
        chips.forEach((x) => x.setAttribute("aria-pressed", String(x === c)));
        input.value = c.textContent;
        ask(c.textContent);
      }),
    );
    // Start with the first question answered.
    chips[0]?.setAttribute("aria-pressed", "true");
    ask(chips[0] ? chips[0].textContent : metrics[0].ask);
  }

  /* ---------- Project filters ---------- */
  const filters = [...document.querySelectorAll(".filter")];
  filters.forEach((f) =>
    f.addEventListener("click", () => {
      filters.forEach((x) => x.setAttribute("aria-pressed", String(x === f)));
      const g = f.dataset.group;
      document.querySelectorAll(".proj").forEach((p) => (p.hidden = g !== "all" && p.dataset.group !== g));
    }),
  );

  /* ---------- Command palette ---------- */
  const pal = document.getElementById("palette");
  if (pal) {
    const pin = pal.querySelector("input");
    const items = [...pal.querySelectorAll("li")];
    let sel = 0;
    const visible = () => items.filter((li) => !li.hidden);
    const mark = () => visible().forEach((li, i) => li.firstElementChild.setAttribute("aria-selected", String(i === sel)));
    const open = () => { pal.classList.add("open"); pin.value = ""; items.forEach((li) => (li.hidden = false)); sel = 0; mark(); pin.focus(); };
    const close = () => pal.classList.remove("open");
    document.querySelectorAll("[data-palette]").forEach((b) => b.addEventListener("click", open));
    document.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") { e.preventDefault(); pal.classList.contains("open") ? close() : open(); }
      if (!pal.classList.contains("open")) return;
      if (e.key === "Escape") close();
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const v = visible();
        sel = (sel + (e.key === "ArrowDown" ? 1 : -1) + v.length) % v.length;
        mark();
      }
      if (e.key === "Enter") { const v = visible()[sel]; if (v) { close(); v.firstElementChild.click(); } }
    });
    pin.addEventListener("input", () => {
      const q = pin.value.toLowerCase();
      items.forEach((li) => (li.hidden = !li.textContent.toLowerCase().includes(q)));
      sel = 0; mark();
    });
    pal.addEventListener("click", (e) => { if (e.target === pal) close(); });
    items.forEach((li) => li.firstElementChild.addEventListener("click", close));
  }
})();
