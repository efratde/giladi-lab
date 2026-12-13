/* Giladi Lab — shared site script. Pages declare <body data-page="...">. */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;

const cache = {};
async function load(name) {
  if (!cache[name]) cache[name] = fetch(`data/${name}.json`, { cache: "no-cache" }).then(r => (r.ok ? r.json() : null)).catch(() => null);
  return cache[name];
}

const LOGO = `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true">
  <path d="M16 29V15"/><ellipse cx="16" cy="29.5" rx="1.6" ry="2.2" fill="currentColor" stroke="none"/>
  ${Array.from({ length: 11 }, (_, i) => { const a = Math.PI * (1.05 + i * 0.09); return `<path d="M16 15 L${(16 + 13 * Math.cos(a)).toFixed(1)} ${(15 + 13 * Math.sin(a)).toFixed(1)}"/>`; }).join("")}
</svg>`;

const NAV = [
  ["index.html", "Home"], ["research.html", "Research"], ["people.html", "People"],
  ["publications.html", "Publications"], ["join.html", "Join us"],
];

function chrome() {
  const page = document.body.dataset.page;
  const here = location.pathname.split("/").pop() || "index.html";
  const nav = document.createElement("nav");
  nav.className = "nav" + (page === "home" ? " on-dark" : " solid");
  nav.innerHTML = `<div class="wrap">
    <a class="brand" href="index.html">${LOGO}<span>Giladi Lab</span></a>
    <button class="burger" aria-label="Menu" aria-expanded="false">☰</button>
    <ul>${NAV.map(([h, t]) => `<li><a href="${h}"${here === h || (here === "person.html" && h === "people.html") || (here === "join-he.html" && h === "join.html") ? ' aria-current="page"' : ""}>${t}</a></li>`).join("")}</ul>
  </div>`;
  document.body.prepend(nav);
  const ul = $("ul", nav), burger = $(".burger", nav);
  burger.onclick = () => { ul.classList.toggle("open"); burger.setAttribute("aria-expanded", ul.classList.contains("open")); };
  if (page === "home") {
    const onScroll = () => nav.classList.toggle("scrolled", scrollY > innerHeight * 0.6);
    addEventListener("scroll", onScroll, { passive: true }); onScroll();
  }
  const foot = document.createElement("footer");
  foot.innerHTML = `<div class="wrap">
    <div class="cols">
      <div><h4>Spatial Plant Ecology Lab · Prof. Itamar Giladi</h4>
        Marco and Louise Mitrani Department of Desert Ecology<br>
        Swiss Institute for Dryland Environmental and Energy Research<br>
        Jacob Blaustein Institutes for Desert Research, Ben-Gurion University of the Negev<br>
        Sede Boqer Campus, Midreshet Ben-Gurion 8499000, Israel</div>
      <div><h4>Contact</h4><a href="mailto:itushgi@bgu.ac.il">itushgi@bgu.ac.il</a><br>+972-8-656-3486<br>Ecology labs (B30), room 2</div>
      <div><h4>Explore</h4>${NAV.slice(1).map(([h, t]) => `<a href="${h}">${t}</a>`).join("<br>")}</div>
    </div>
    <div class="fine" id="updated"></div>
  </div>`;
  document.body.append(foot);
  load("meta").then(m => { if (m) $("#updated").textContent = `Publications refresh automatically every week · last update ${m.updated}`; });
}

/* ---------- helpers ---------- */
const norm = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[‐‑–\-.,]/g, " ").toLowerCase().split(/\s+/).filter(Boolean);
function memberMatcher(people) {
  const ps = people.map(p => ({ id: p.id, t: norm(p.name) }));
  return author => {
    const a = norm(author);
    if (a.length < 2) return null;
    const hit = ps.find(p => p.t[0] === a[0] && a.slice(1).some(x => x.length > 2 && p.t.includes(x)));
    return hit ? hit.id : null;
  };
}
function initials(name) { return name.split(/\s+/).filter(w => /^[A-Za-zÀ-ž]/.test(w)).slice(0, 2).map(w => w[0]).join(""); }
function photo(p, cls = "") { return p.photo ? `<img src="${esc(p.photo)}" alt="${esc(p.name)}" loading="lazy">` : `<div class="initials ${cls}">${esc(initials(p.name))}</div>`; }
function avatar(p) { return `<a class="avatar" href="person.html?id=${p.id}"><i>${photo(p)}</i>${esc(p.name)}</a>`; }

function pubHTML(w, isMember, opts = {}) {
  const authors = w.authors || [];
  let a = authors.slice(0, 12).map(n => (isMember(n) ? `<b>${esc(n)}</b>` : esc(n))).join(", ");
  if (authors.length > 12) a += ", et al.";
  const venue = [w.venue, w.volume, w.pages].filter(Boolean).join(", ");
  const links = [
    w.oa_url ? `<a class="pill oa" href="${esc(w.oa_url)}" target="_blank" rel="noopener">Open access</a>` : "",
    w.type === "preprint" ? `<span class="pill pre">Preprint</span>` : "",
    w.doi ? `<a class="pill" href="https://doi.org/${esc(w.doi)}" target="_blank" rel="noopener">DOI</a>` : "",
    w.cited_by ? `<span class="pill" title="Citations (OpenAlex)">${w.cited_by} cit.</span>` : "",
    opts.withPI ? `<span class="pill" title="Co-authored with Itamar Giladi">Lab paper</span>` : "",
  ].join("");
  const title = w.url ? `<a href="${esc(w.url)}" target="_blank" rel="noopener">${w.title}</a>` : w.title;
  return `<div class="pub"><div><div class="t">${title}</div><div class="a">${a}</div><div class="v">${esc(venue)}${opts.showYear ? ` · ${w.year}` : ""}</div></div><div class="links">${links}</div></div>`;
}

function renderPubList(el, works, isMember, opts = {}) {
  if (!works.length) { el.innerHTML = `<p class="muted">No publications match.</p>`; return; }
  const byYear = {};
  works.forEach(w => (byYear[w.year] ||= []).push(w));
  el.innerHTML = Object.keys(byYear).sort((a, b) => b - a)
    .map(y => `<div class="year-group"><h3>${y}</h3>${byYear[y].map(w => pubHTML(w, isMember, { withPI: opts.piTitles && opts.piTitles.has(w.title.toLowerCase()) })).join("")}</div>`).join("");
}

function matchProject(project, title) {
  const t = (title || "").toLowerCase();
  return (project.match || []).some(k => new RegExp("\\b" + k.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).test(t));
}

function reveal() {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12 });
  $$(".reveal").forEach(el => io.observe(el));
}

/* ---------- drifting seeds (hero) ---------- */
function seeds(canvas) {
  const ctx = canvas.getContext("2d");
  let W, H, dpr, list = [], raf;
  const N = innerWidth < 700 ? 14 : 26;
  const make = (fresh) => {
    const z = 0.35 + Math.random() * 0.9;
    return { x: fresh ? Math.random() * W : -60 - Math.random() * W * 0.3, y: Math.random() * H * 0.85,
      z, r: 9 + z * 16, vx: 0.18 + z * 0.55, ph: Math.random() * 6.28, rot: Math.random() * 6.28, vr: (Math.random() - 0.5) * 0.004,
      fil: 13 + Math.floor(Math.random() * 6) };
  };
  function size() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    W = canvas.clientWidth; H = canvas.clientHeight;
    canvas.width = W * dpr; canvas.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  function draw(s) {
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.sin(s.ph) * 0.35 + s.rot * 0.1);
    ctx.globalAlpha = 0.35 + s.z * 0.5;
    ctx.strokeStyle = "rgba(255,250,240,0.95)"; ctx.lineWidth = 0.6 + s.z * 0.35; ctx.lineCap = "round";
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, s.r * 0.9); ctx.stroke();               // beak
    ctx.fillStyle = "rgba(120,86,52,0.95)";
    ctx.beginPath(); ctx.ellipse(0, s.r * 1.15, s.r * 0.07 + 0.8, s.r * 0.26, 0, 0, 6.28); ctx.fill(); // achene
    for (let i = 0; i < s.fil; i++) {                                                         // pappus
      const a = Math.PI * (1.08 + (i / (s.fil - 1)) * 0.84);
      const L = s.r * (0.85 + 0.15 * Math.sin(i * 1.7));
      const ex = Math.cos(a) * L, ey = Math.sin(a) * L;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.quadraticCurveTo(ex * 0.5, ey * 0.55 - 1, ex, ey); ctx.stroke();
      ctx.beginPath(); ctx.arc(ex, ey, 0.5 + s.z * 0.4, 0, 6.28); ctx.fillStyle = "rgba(255,250,240,0.8)"; ctx.fill();
    }
    ctx.restore();
  }
  function tick() {
    ctx.clearRect(0, 0, W, H);
    for (const s of list) {
      s.ph += 0.012 + s.z * 0.004; s.x += s.vx; s.y += Math.sin(s.ph) * 0.35 - 0.06 * s.z; s.rot += s.vr;
      if (s.x > W + 60 || s.y < -60) Object.assign(s, make(false));
      draw(s);
    }
    raf = requestAnimationFrame(tick);
  }
  size(); list = Array.from({ length: N }, () => make(true)).sort((a, b) => a.z - b.z);
  addEventListener("resize", size);
  if (reduceMotion) { list.forEach(draw); return; }
  tick();
  document.addEventListener("visibilitychange", () => { if (document.hidden) cancelAnimationFrame(raf); else tick(); });
}

/* ---------- map ---------- */
async function renderMap(svgHost, listHost) {
  const [m, pj] = await Promise.all([load("map"), load("projects")]);
  if (!m || !pj) return;
  const [x0, y0, w, h] = m.viewBox, [lon0, , , lat1] = m.bounds;
  const P = (lon, lat) => [(lon - lon0) * m.k * m.scale, (lat1 - lat) * m.scale];
  const sites = pj.sites;
  const projBySite = id => pj.projects.filter(p => p.sites.includes(id));
  svgHost.innerHTML = `<svg viewBox="${x0} ${y0} ${w} ${h}" role="img" aria-label="Map of the lab's study sites">
    <rect class="sea" x="0" y="0" width="${w}" height="${h}" rx="18"/>
    <path class="land" d="${m.land}"/><path class="lake" d="${m.lakes}"/>
    ${sites.map(s => { const [x, y] = P(s.lon, s.lat); return `<g class="site" data-id="${s.id}" tabindex="0">
      <circle class="pulse" cx="${x}" cy="${y}" r="9"/><circle class="dot" cx="${x}" cy="${y}" r="8"/>
      <text x="${x + 15}" y="${y + 5}">${esc(s.name)}</text></g>`; }).join("")}
  </svg>`;
  listHost.innerHTML = sites.map(s => `<li data-id="${s.id}"><h3>${esc(s.name)}</h3><p>${esc(s.label)}</p>
    <div class="projs">${projBySite(s.id).map(p => `<a href="research.html#${p.id}">${esc(p.title)}</a>`).join(" · ")}</div></li>`).join("");
  const activate = id => { $$(".site,[data-id]", svgHost).forEach(g => g.classList.toggle("active", g.dataset.id === id)); $$("li", listHost).forEach(li => li.classList.toggle("active", li.dataset.id === id)); };
  $$(".site", svgHost).forEach(g => { g.onmouseenter = g.onfocus = () => activate(g.dataset.id); g.onclick = () => activate(g.dataset.id); });
  $$("li", listHost).forEach(li => li.onmouseenter = () => activate(li.dataset.id));
}

/* ---------- rotating fun facts ---------- */
async function funFacts() {
  const facts = await load("funfacts");
  if (!facts || !facts.length) { $(".fact-band")?.remove(); return; }
  const order = facts.map((_, i) => i).sort(() => Math.random() - 0.5);
  let k = 0, timer;
  const text = $("#fact-text"), src = $("#fact-src"), dots = $("#fact-dots"), img = $("#fact-img");
  dots.innerHTML = order.map((_, i) => `<button aria-label="Fact ${i + 1}"></button>`).join("");
  const show = i => {
    k = (i + order.length) % order.length;
    const f = facts[order[k]];
    text.classList.add("fade"); src.classList.add("fade"); img.classList.add("fade");
    setTimeout(() => {
      text.textContent = f.fact;
      src.textContent = `From: ${f.cite} →`;
      src.href = `https://doi.org/${f.doi}`;
      img.style.backgroundImage = f.image ? `url('${f.image}')` : "";
      img.innerHTML = f.image ? "" : LOGO;
      text.classList.remove("fade"); src.classList.remove("fade"); img.classList.remove("fade");
    }, reduceMotion ? 0 : 350);
    $$("button", dots).forEach((b, j) => b.setAttribute("aria-current", j === k));
  };
  const auto = () => { clearInterval(timer); if (!reduceMotion) timer = setInterval(() => show(k + 1), 10000); };
  $("#fact-next").onclick = () => { show(k + 1); auto(); };
  $$("button", dots).forEach((b, j) => b.onclick = () => { show(j); auto(); });
  const band = $(".fact-band");
  band.onmouseenter = () => clearInterval(timer);
  band.onmouseleave = auto;
  show(0); auto();
}

/* ---------- pages ---------- */
const pages = {
  async home() {
    seeds($(".hero canvas"));
    const [people, pubs, pj, newsSheet, newsAuto] = await Promise.all([load("people"), load("publications"), load("projects"), load("news"), load("news_auto")]);
    const news = [...(newsSheet || []), ...(newsAuto || [])].sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    const current = (people || []).filter(p => p.status === "current");
    $("#stat-pubs").textContent = pubs ? pubs.length : "—";
    $("#stat-people").textContent = current.length;
    $("#stat-projects").textContent = pj ? pj.projects.filter(p => p.status === "current").length : "—";
    $("#home-projects").innerHTML = pj.projects.filter(p => p.status === "current").map(p => `
      <a class="card reveal" href="research.html#${p.id}"><div class="img" style="background-image:url('${p.image}')"></div>
      <div class="body"><span class="tag">Current project</span><h3>${esc(p.title)}</h3><p>${esc(p.teaser)}</p></div></a>`).join("");
    $("#home-news").innerHTML = (news || []).slice(0, 3).map(n => `<article class="reveal"><time>${esc(new Date(n.date).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }))}</time>
      <h3>${n.link ? `<a href="${esc(n.link)}">${esc(n.title)}</a>` : esc(n.title)}</h3><p>${esc(n.text)}</p></article>`).join("") || `<p class="muted">No news yet.</p>`;
    const isM = memberMatcher(people || []);
    $("#home-pubs").innerHTML = (pubs || []).slice(0, 5).map(w => pubHTML(w, isM, { showYear: true })).join("");
    funFacts();
    reveal();
  },

  async research() {
    const [pj, people, pubs] = await Promise.all([load("projects"), load("people"), load("publications")]);
    const byId = Object.fromEntries((people || []).map(p => [p.id, p]));
    const order = [...pj.projects.filter(p => p.status === "current"), ...pj.projects.filter(p => p.status !== "current")];
    $("#projects").innerHTML = order.map(p => {
      const papers = (pubs || []).filter(w => matchProject(p, w.title));
      return `<article class="project reveal" id="${p.id}">
        <div class="media"><img src="${p.image}" alt="${esc(p.alt || p.title)}" loading="lazy">
          ${p.gallery ? `<div class="gallery">${p.gallery.map(g => `<img src="${g}" alt="" loading="lazy">`).join("")}</div>` : ""}</div>
        <div><span class="tag ${p.status === "current" ? "" : "past"}">${p.status === "current" ? "Current project" : "Past project"}</span>
          <h2>${esc(p.title)}</h2><p>${esc(p.text)}</p>
          <div class="who">${p.people.map(id => byId[id]).filter(Boolean).map(avatar).join("")}</div>
          ${p.instagram ? `<p><a class="pill insta" href="${esc(p.instagram)}" target="_blank" rel="noopener">Follow the project on Instagram</a></p>` : ""}
          ${p.collaborators.length ? `<p class="collab"><b>Collaborators:</b> ${p.collaborators.map(c => `${esc(c.name)} (${esc(c.affiliation)})`).join("; ")}</p>` : ""}
          ${papers.length ? `<details class="papers"><summary>${papers.length} related publication${papers.length > 1 ? "s" : ""}</summary><ul>${papers.map(w => `<li>${w.authors[0] ? esc(w.authors[0].split(" ").pop()) + (w.authors.length > 1 ? " et al." : "") : ""} ${w.year}. <a href="${esc(w.url)}" target="_blank" rel="noopener">${w.title}</a></li>`).join("")}</ul></details>` : ""}
        </div></article>`;
    }).join("");
    if (location.hash) setTimeout(() => $(location.hash)?.scrollIntoView(), 50);
    reveal();
  },

  async people() {
    const people = await load("people") || [];
    const cur = people.filter(p => p.status === "current"), alum = people.filter(p => p.status !== "current");
    $("#current").innerHTML = cur.map((p, i) => `<a class="person reveal" href="person.html?id=${p.id}">
      <div class="ph">${photo(p, i % 2 ? "ochre" : "")}</div><h3>${esc(p.name)}</h3><div class="r">${esc(p.role)}</div><div class="p">${esc(p.project || "")}</div></a>`).join("");
    $("#alumni").innerHTML = alum.map(p => `<a href="person.html?id=${p.id}"><div class="mini">${photo(p)}</div><div><b>${esc(p.name)}</b><span>${esc(p.role)}</span></div></a>`).join("");
    reveal();
  },

  async person() {
    const id = new URLSearchParams(location.search).get("id");
    const [people, pj, piPubs] = await Promise.all([load("people"), load("projects"), load("publications")]);
    const p = (people || []).find(x => x.id === id);
    if (!p) { $("#profile").innerHTML = `<p>Person not found. <a href="people.html">Back to people</a></p>`; return; }
    document.title = `${p.name} · Giladi Lab`;
    const works = (await load(`people_pubs/${p.id}`)) || [];
    const isM = memberMatcher(people);
    const projs = (pj?.projects || []).filter(x => x.people.includes(p.id));
    const piTitles = new Set((piPubs || []).map(w => w.title.toLowerCase()));
    const cites = works.reduce((s, w) => s + (w.cited_by || 0), 0);
    $("#profile").innerHTML = `
      <div><div class="ph">${photo(p)}</div></div>
      <div>
        <span class="eyebrow">${esc(p.role)}${p.status !== "current" ? " · Alumni" : ""}</span>
        <h1>${esc(p.name)}</h1>
        <div class="meta">
          ${p.email ? `<a href="mailto:${esc(p.email)}">${esc(p.email)}</a>` : ""}
          ${p.orcid ? `<a href="https://orcid.org/${esc(p.orcid)}" target="_blank" rel="noopener">ORCID</a>` : ""}
          ${p.website ? `<a href="${esc(p.website)}" target="_blank" rel="noopener">Website</a>` : ""}
          ${projs.filter(x => x.instagram).map(x => `<a href="${esc(x.instagram)}" target="_blank" rel="noopener">Instagram: ${esc(x.title.split(" as ")[0])}</a>`).join("")}
          ${projs.map(x => `<a href="research.html#${x.id}">${esc(x.title)}</a>`).join("")}
        </div>
        <p class="lede">${esc(p.bio || "")}</p>
        ${works.length ? `<div class="mini-stats"><div><b>${works.length}</b><span>publications</span></div><div><b>${cites}</b><span>citations</span></div><div><b>${Math.min(...works.map(w => w.year))}</b><span>first paper</span></div></div>` : ""}
      </div>`;
    const host = $("#person-pubs");
    if (works.length) {
      $("#pubs-title").textContent = p.id === "itamar-giladi" ? "Publications" : `All publications by ${p.name.split(" ")[0]}`;
      renderPubList(host, works, isM, { piTitles: p.id === "itamar-giladi" ? null : piTitles });
    } else {
      $("#pubs-title").textContent = "Publications";
      host.innerHTML = `<p class="muted">Publications will appear here automatically once ${esc(p.name.split(" ")[0])}'s ORCID or OpenAlex ID is added to the lab sheet.</p>`;
    }
  },

  async publications() {
    const [pubs, people, pj] = await Promise.all([load("publications"), load("people"), load("projects")]);
    const isM = memberMatcher(people || []);
    const list = pubs || [];
    const years = list.map(w => w.year), y0 = Math.min(...years), y1 = Math.max(...years);
    const counts = {}; years.forEach(y => counts[y] = (counts[y] || 0) + 1);
    const mx = Math.max(...Object.values(counts));
    let state = { q: "", topic: "", year: null };
    const spark = $("#spark");
    spark.innerHTML = Array.from({ length: y1 - y0 + 1 }, (_, i) => y0 + i).map(y => `<div data-y="${y}" data-tip="${y}: ${counts[y] || 0}" style="height:${((counts[y] || 0) / mx) * 100}%"></div>`).join("");
    $("#spark-axis").innerHTML = `<span>${y0}</span><span>${y1}</span>`;
    $("#topics").innerHTML = `<button class="chip" aria-pressed="true" data-t="">All topics</button>` + pj.projects.map(p => `<button class="chip" aria-pressed="false" data-t="${p.id}">${esc(p.title.split(":")[0])}</button>`).join("");
    const draw = () => {
      const q = state.q.toLowerCase();
      const topic = pj.projects.find(p => p.id === state.topic);
      const f = list.filter(w => (!q || (w.title + " " + w.authors.join(" ") + " " + w.venue).toLowerCase().includes(q))
        && (!topic || matchProject(topic, w.title)) && (!state.year || w.year === state.year));
      $("#count").textContent = `${f.length} of ${list.length} publications`;
      $$("div", spark).forEach(d => d.classList.toggle("on", +d.dataset.y === state.year));
      renderPubList($("#pub-list"), f, isM);
    };
    $("#q").oninput = e => { state.q = e.target.value; draw(); };
    $$("#topics .chip").forEach(c => c.onclick = () => { state.topic = c.dataset.t; $$("#topics .chip").forEach(x => x.setAttribute("aria-pressed", x === c)); draw(); });
    $$("div", spark).forEach(d => d.onclick = () => { state.year = state.year === +d.dataset.y ? null : +d.dataset.y; draw(); });
    draw();
  },

  async join() { reveal(); },
};

chrome();
(pages[document.body.dataset.page] || (() => {}))();
