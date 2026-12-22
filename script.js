/* Blacky's Cat World. Shared script: navigation, home, encyclopedia, species, chat, facts, Blacky AI and admin. Blacky sprite added to index.html via blacky-sprite.js. */
const CFG = window.BCW_CFG || { url: "", key: "" };
const sb = window.BCW_SB || (window.BCW_SB = CFG.url && window.supabase ? supabase.createClient(CFG.url, CFG.key) : null);
const R = document.body.dataset.root || "";
const PAGE = document.body.dataset.page || "";
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = d => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/* ---------- Shared data ---------- */
const FACTS = window.BCW_FACTS || ["A cat's nose print is unique, much like a human fingerprint."];
const JOKES = window.BCW_JOKES || ["What is a cat's favourite colour? Purr-ple."];
const ARTICLES = window.BCW_ARTICLES || [];
const SP_IMG = window.SPECIES_IMAGES || {};
const GALLERY = window.BCW_GALLERY || [];
const pick = a => a[Math.floor(Math.random() * a.length)];
const MEMES = window.BCW_MEMES || [];

function toast(text) {
  let t = document.getElementById("toast");
  if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; t.setAttribute("role", "status"); document.body.append(t); }
  t.textContent = text; t.classList.add("on");
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("on"), 2400);
}
async function copyText(text) {
  try { if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; } } catch (e) { }
  try {
    const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.append(ta); ta.select(); const ok = document.execCommand("copy"); ta.remove(); return ok;
  } catch (e) { return false; }
}
function copyDialog(text) {
  const d = document.createElement("dialog");
  d.className = "copy-dialog";
  d.innerHTML = `<form method="dialog"><h3>Copy the details</h3><p class="meta">Your browser blocked the automatic copy. The text is selected below. Press Ctrl+C (or Command+C on a Mac), then close this window.</p><textarea readonly rows="10" aria-label="Text to copy"></textarea><div class="modal-actions"><button class="btn" type="submit">Close</button></div></form>`;
  document.body.append(d);
  const ta = d.querySelector("textarea");
  ta.value = text;
  d.showModal();
  ta.focus(); ta.select();
  d.addEventListener("close", () => d.remove());
}
async function copyWithFallback(text) {
  const ok = await copyText(text);
  if (!ok) copyDialog(text);
  return ok;
}
const STATUS_INFO = {
  "Least Concern": "This species is still widespread and is not currently at high risk of extinction.",
  "Near Threatened": "This species is close to qualifying for a threatened category and needs close watching.",
  "Vulnerable": "This species faces a high risk of extinction in the wild.",
  "Endangered": "This species faces a very high risk of extinction in the wild.",
  "Critically Endangered": "This species faces an extremely high risk of extinction in the wild.",
  "Domestic": "This is a domestic cat breed kept as a companion. It is not a wild species."
};
const statusInfo = s => STATUS_INFO[s.status] || `Conservation status: ${s.status}.`;
function speciesText(s) {
  const rows = [
    `${s.name} (${s.sci})`,
    `Group: ${s.cat === "wild" ? "Wild cat" : "Domestic breed"}`,
    `Conservation status: ${s.status}`,
    `Habitat: ${s.habitat}`,
    `Diet: ${s.diet}`,
    `Typical weight: ${s.weight || s.kg + " kg"}`,
    s.lifespan ? `Lifespan: ${s.lifespan}` : "",
    s.range ? `Range: ${s.range}` : "",
    s.activity ? `Activity: ${s.activity}` : "",
    "",
    `About: ${s.desc}`,
    "",
    "Interesting facts:",
    ...(s.facts || []).map(f => `- ${f}`),
    "",
    `Status: ${statusInfo(s)}`,
    "",
    `Source: Blacky's Cat World - https://blackyscatworld.pages.dev/species/${s.slug}`
  ];
  return rows.filter(x => x !== "").join("\n");
}

/* ---------- Blacky (pixel art sprite) ---------- */
const BLACKY_MOODS = ["neutral", "happy", "excited", "curious", "thinking", "surprised", "confused", "angry", "cool", "in-love", "laughing", "meowing", "sad", "scared", "sick", "sleepy", "wink", "greeting"];
function blacky(mood = "happy", cls = "blacky") {
  const m = BLACKY_MOODS.includes(mood) ? mood : "happy";
  return `<img class="${cls}" src="${R}assets/blacky/${m}.png" alt="" width="300" height="276" data-mood="${m}">`;
}
function setMood(spriteEl, mood) {
  if (!spriteEl) return;
  const m = BLACKY_MOODS.includes(mood) ? mood : 'neutral';
  spriteEl.dataset.mood = m;
  if (spriteEl.tagName === 'IMG') spriteEl.src = `${R}assets/blacky/${m}.png`;
}
function say(spriteEl, text) {
  if (!spriteEl) return;
  const b = document.getElementById('say');
  if (!b) return;
  b.textContent = text || '';
  b.classList.add('on');
  clearTimeout(b._t);
  b._t = setTimeout(() => b.classList.remove('on'), 1800);
}

const pix = s => {
  let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  let r = "";
  for (let y = 0; y < 5; y++) for (let x = 0; x < 3; x++) if ((h >> (y * 3 + x)) & 1) {
    const f = (h >> (16 + y)) & 1 ? "#4A1D3A" : "#B4540F";
    r += `<rect x="${x}" y="${y}" width="1" height="1" fill="${f}"/>` + (x < 2 ? `<rect x="${4 - x}" y="${y}" width="1" height="1" fill="${f}"/>` : "");
  }
  return `<svg viewBox="0 0 5 5" shape-rendering="crispEdges" aria-hidden="true">${r}</svg>`;
};

/* ---------- Species data ---------- */
const SPECIES = window.SPECIES_DATA || [];
const spUrl = s => `${R}species/${encodeURIComponent(s.slug)}`;
async function getSpecies() {
  if (sb) {
    const { data } = await sb.from("species").select("*");
    if (data && data.length) {
      /* Keep the full local list: 41 wild cats and 42 breeds. Local rows hold
         the richer details, and any extra live rows are kept too. */
      const map = new Map(data.map(s => [s.slug, s]));
      SPECIES.forEach(s => map.set(s.slug, s));
      return [...map.values()];
    }
  }
  return SPECIES;
}
const speciesImg = s => { const im = SP_IMG[s.slug]; return im ? `<img src="${R}${im.src}" alt="${esc(im.alt)}" loading="lazy" width="400" height="300">` : pix(s.slug); };
const speciesCard = s => `<a class="card" href="${spUrl(s)}"><div class="thumb">${speciesImg(s)}</div><h3>${esc(s.name)}</h3><span class="tag">${esc(s.status)}</span><p class="meta">${esc(s.desc)}</p></a>`;
const articleCard = a => `<a class="card art-card" href="${R}pages/community.html#articles"><div class="thumb">${a.image ? `<img src="${R}${esc(a.image)}" alt="${esc(a.title)}" loading="lazy" width="400" height="300">` : pix(a.title)}</div><span class="tag">${esc(a.category)}</span><h3>${esc(a.title)}</h3><p class="meta">By ${esc(a.author)}</p></a>`;
const communityArticleCard = p => {
  const first = String(p.body || "").split("\n")[0].trim();
  const title = first ? (first.length > 72 ? first.slice(0, 72) + "…" : first) : "A cat moment";
  return `<a class="card art-card" href="${R}pages/community.html#articles">${p.image_url ? `<div class="thumb"><img src="${esc(p.image_url)}" alt="Cat photo by ${esc(p.author)}" loading="lazy" width="400" height="300"></div>` : ""}<span class="tag">Community</span><h3>${esc(title)}</h3><p class="meta">By ${esc(p.author)}</p></a>`;
};
const memePreviewCard = m => `<a class="meme-card" href="${R}pages/memes.html?q=${encodeURIComponent(m.title)}"><div class="meme-pic"><img src="${R}${esc(m.img)}" alt="${esc(m.alt)}" loading="lazy" width="400" height="300"><span class="meme-top">${esc(m.top)}</span><span class="meme-bottom">${esc(m.bottom)}</span></div><div class="meme-info"><h3>${esc(m.title)}</h3><p class="meta">${esc(m.category)} · ${esc(m.platform)}</p></div></a>`;
const memeCard = m => `<article class="meme-card" id="meme-${esc(m.id)}" data-id="${esc(m.id)}">
  <div class="meme-pic"><img src="${R}${esc(m.img)}" alt="${esc(m.alt)}" loading="lazy" width="400" height="300"><span class="meme-badge">${esc(m.platform)}</span><span class="meme-top">${esc(m.top)}</span><span class="meme-bottom">${esc(m.bottom)}</span></div>
  <div class="meme-info"><h3>${esc(m.title)}</h3><p class="meta">${esc(m.category)} · ${esc(m.views)} views · ${(m.tags || []).map(t => "#" + esc(t)).join(" ")}</p>
  <div class="meme-actions"><button class="btn sm" type="button" data-meme-act="copy">Copy caption</button><button class="btn ghost sm" type="button" data-meme-act="share">Share</button><button class="btn ghost sm" type="button" data-meme-act="save">Save photo</button></div></div></article>`;

/* ---------- Site-wide search: cats, memes, pages, facts and articles ---------- */
const PAGES_INDEX = [
  ["pages/encyclopedia.html", "Cat encyclopedia", "Browse every cat breed and wild cat", "cats encyclopedia breeds wild all"],
  ["pages/species.html", "All cats A to Z", "Full list of every cat on the site", "species list directory all"],
  ["pages/memes.html", "Cat memes", "Trending cat memes and viral human + cat moments. Search Google and social media.", "memes funny viral trend social media google"],
  ["pages/games.html", "Cat games", "Catch the fish, cat memory and cat quiz", "games play fun quiz fish memory"],
  ["pages/community.html", "Community", "Share a cat moment or story and read articles", "community posts stories photos share"],
  ["pages/chat.html", "Chatroom", "Talk with cat lovers", "chat room messages"],
  ["pages/assistant.html", "Blacky AI", "Ask Blacky about any cat", "assistant ai ask blacky"],
  ["pages/facts.html", "Fun facts", "Cat facts and jokes", "facts jokes"],
  ["pages/culture.html", "Cat culture", "Cats in human history and art", "culture history art"],
  ["pages/terms.html", "Terms and conditions", "Rules for using the site", "terms legal conditions"],
  ["pages/privacy.html", "Privacy policy", "How the site uses data", "privacy legal data"]
];
const SEARCH_SYN = {
  panther: ["leopard", "jaguar"], panthers: ["leopard", "jaguar"], kitty: ["house-cat", "domestic"], kitten: ["house-cat", "domestic"],
  "big cat": ["lion", "tiger", "leopard", "jaguar"], "big cats": ["lion", "tiger", "leopard", "jaguar"],
  wild: ["wild"], breed: ["breed"], breeds: ["breed"], pet: ["breed", "domestic"], funny: ["memes", "laughing"], viral: ["memes"]
};
function searchAll(q) {
  const raw = String(q || "").trim().toLowerCase().replace(/\s+/g, " ");
  if (!raw) return [];
  const terms = raw.split(" ").filter(w => w.length > 1);
  const syn = SEARCH_SYN[raw] || terms.flatMap(w => SEARCH_SYN[w] || []);
  const out = [];
  SPECIES.forEach(s => {
    const text = [s.name, s.sci, s.desc, s.habitat, s.diet, s.status, s.cat === "wild" ? "wild cat" : "breed domestic", s.slug, (s.facts || []).join(" "), s.range || "", s.activity || ""].join(" ").toLowerCase();
    const extra = syn.some(w => text.includes(w) || s.slug === w || s.cat === w);
    if (!terms.length || terms.every(w => text.includes(w)) || extra) out.push({ type: "Cat", title: s.name, sub: `${s.cat === "wild" ? "Wild cat" : "Cat breed"} · ${s.status}`, href: spUrl(s), img: SP_IMG[s.slug] ? R + SP_IMG[s.slug].src : "", rank: 1 });
  });
  MEMES.forEach(m => {
    const text = [m.title, m.top, m.bottom, m.category, m.platform, (m.tags || []).join(" ")].join(" ").toLowerCase();
    if (terms.every(w => text.includes(w)) || syn.some(w => text.includes(w))) out.push({ type: "Meme", title: `${m.title}: "${m.top} ${m.bottom}"`, sub: `${m.category} · ${m.platform} · ${m.views} views`, href: `${R}pages/memes.html?q=${encodeURIComponent(m.title)}`, img: R + m.img, rank: 2 });
  });
  PAGES_INDEX.forEach(([p, title, sub, keys]) => {
    const text = (title + " " + sub + " " + keys).toLowerCase();
    if (terms.every(w => text.includes(w)) || syn.some(w => text.includes(w))) out.push({ type: "Page", title, sub, href: R + p, img: "", rank: 2 });
  });
  FACTS.forEach(f => { if (terms.every(w => f.toLowerCase().includes(w))) out.push({ type: "Fact", title: f, sub: "Cat fact", href: `${R}pages/facts.html`, img: "", rank: 3 }); });
  ARTICLES.forEach(a => {
    const text = (a.title + " " + a.category + " " + a.author + " " + String(a.body || "").slice(0, 300)).toLowerCase();
    if (terms.every(w => text.includes(w)) || syn.some(w => text.includes(w))) out.push({ type: "Article", title: a.title, sub: `${a.category} · by ${a.author}`, href: `${R}pages/community.html#articles`, img: "", rank: 3 });
  });
  return out.sort((a, b) => a.rank - b.rank).slice(0, 12);
}
const searchItem = it => `<a class="gs-item" href="${esc(it.href)}">${it.img ? `<img src="${esc(it.img)}" alt="" loading="lazy">` : `<span class="gs-ic">${esc(it.type)}</span>`}<span class="gs-txt"><b>${esc(it.title)}</b><small>${esc(it.sub)}</small></span></a>`;
function resultHTML(items, q) {
  const rows = items.map(searchItem).join("");
  const web = q ? `<a class="gs-web" href="https://www.google.com/search?q=${encodeURIComponent(q + " cat")}" target="_blank" rel="noopener noreferrer">Search the web for "${esc(q)}" ↗</a>` : "";
  const count = q ? `<p class="gs-count">${items.length ? `Showing ${items.length} ${items.length === 1 ? "result" : "results"} for "${esc(q)}"` : `No results for "${esc(q)}"`}</p>` : "";
  return count + (rows || `<p class="gs-empty">No matches inside Blacky's Cat World. You can still search the web below.</p>`) + web;
}
const SEARCH_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/></svg>`;
const CLEAR_ICON = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18"/></svg>`;
/* Adds a search icon and a clear (x) button inside each search field.
   The search logic stays unchanged: the clear button only empties the input
   and sends a normal input event, so each page redraws its own results. */
function enhanceSearch(form) {
  if (!form) return;
  form.querySelectorAll('input[type="search"]').forEach(input => {
    if (input.closest(".search-field")) return;
    const field = document.createElement("span");
    field.className = "search-field";
    input.parentNode.insertBefore(field, input);
    field.appendChild(input);
    const ic = document.createElement("span");
    ic.className = "search-ic"; ic.setAttribute("aria-hidden", "true"); ic.innerHTML = SEARCH_ICON;
    const clear = document.createElement("button");
    clear.type = "button"; clear.className = "search-clear"; clear.title = "Clear search"; clear.setAttribute("aria-label", "Clear search"); clear.innerHTML = CLEAR_ICON;
    field.append(ic, clear);
    clear.addEventListener("click", () => {
      input.value = "";
      input.dispatchEvent(new Event("input", { bubbles: true }));
      input.focus();
    });
  });
}

/* ---------- Shell: nav, footer ---------- */
const LINKS = [
  ["pages/encyclopedia.html", "Encyclopedia", "encyclopedia"],
  ["pages/memes.html", "Memes", "memes"],
  ["pages/games.html", "Games", "games"],
  ["pages/community.html", "Community", "community"],
  ["pages/chat.html", "Chatroom", "chat"],
  ["pages/assistant.html", "Blacky AI", "assistant"],
  ["pages/facts.html", "Fun facts", "facts"],
  ["pages/culture.html", "Cat culture", "culture"]
];
const LEGAL = [
  ["pages/terms.html", "Terms", "terms"],
  ["pages/privacy.html", "Privacy", "privacy"]
];
function shell() {
  if (document.body?.dataset?.page === undefined && !window.BCW_CFG?.url) return;

  const nav = LINKS.map(([h, t, k]) => `<a href="${R}${h}" ${PAGE === k ? 'aria-current="page"' : ""}>${t}</a>`).join("");
  const navEl = $("#nav");
  if (navEl) navEl.innerHTML = `<div class="wrap">
    <a class="logo" href="${R}index.html" aria-label="Blacky's Cat World home"><img src="${R}assets/logo.svg" alt="Blacky's Cat World" width="502" height="120"></a>
    <nav id="site-nav" aria-label="Main"><span class="nav-pill" aria-hidden="true"></span>${nav}</nav>
    <button class="search-toggle" type="button" aria-label="Open search" aria-expanded="false" aria-controls="gsearch"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/></svg></button>
    <button class="menu-btn" type="button" aria-expanded="false" aria-controls="site-nav" aria-label="Menu"><span></span><span></span><span></span></button>
  </div>
  <div class="gsearch" id="gsearch" hidden>
    <div class="wrap">
      <form class="search gsearch-form" id="gsearch-form" role="search" autocomplete="off">
        <input id="gq" name="q" type="search" aria-label="Search cats, memes, games and pages" placeholder="Search cats, memes, games, facts...">
        <button class="btn" type="submit">Search</button>
        <button class="btn ghost sm" type="button" id="gsearch-close">Close</button>
      </form>
      <div class="gsearch-results" id="gs-results" aria-live="polite"></div>
    </div>
  </div>`;
  const hdr = $("#nav"), mbtn = $(".menu-btn", hdr), snav = $("#site-nav", hdr), pill = $(".nav-pill", snav);
  const navLinks = [...snav.querySelectorAll("a")];
  const currentLink = snav.querySelector('a[aria-current="page"]');
  const movePill = a => {
    if (!pill) return;
    if (!a) { pill.style.opacity = "0"; return; }
    if (!a.offsetWidth && !a.offsetHeight) return;
    pill.style.opacity = "1";
    pill.style.width = a.offsetWidth + "px";
    pill.style.height = a.offsetHeight + "px";
    pill.style.transform = `translate(${a.offsetLeft}px, ${a.offsetTop}px)`;
  };
  navLinks.forEach(a => {
    a.addEventListener("pointerenter", () => movePill(a));
    a.addEventListener("focus", () => movePill(a));
    a.addEventListener("pointerdown", () => movePill(a));
    a.addEventListener("click", () => movePill(a));
  });
  snav.addEventListener("pointerleave", () => movePill(currentLink));
  const placePill = () => movePill(currentLink);
  placePill();
  requestAnimationFrame(placePill);
  addEventListener("resize", () => requestAnimationFrame(placePill));

  const setMenu = open => {
    hdr.classList.toggle("open", open);
    mbtn.setAttribute("aria-expanded", String(open));
    mbtn.setAttribute("aria-label", open ? "Close menu" : "Menu");
    placePill();
    requestAnimationFrame(placePill);
  };
  mbtn.addEventListener("click", () => setMenu(!hdr.classList.contains("open")));
  snav.addEventListener("click", e => { if (e.target.closest("a")) setMenu(false); });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && hdr.classList.contains("open")) { setMenu(false); mbtn.focus(); } });
  document.addEventListener("click", e => { if (!hdr.contains(e.target)) setMenu(false); });

  /* Expanding search panel */
  const stog = $(".search-toggle", hdr), gp = $("#gsearch", hdr), gq = $("#gq", hdr), gform = $("#gsearch-form", hdr), gs = $("#gs-results", hdr), gclose = $("#gsearch-close", hdr);
  const drawGlobal = () => {
    if (!gs || !gq) return;
    const v = gq.value.trim();
    if (!v) { gs.innerHTML = `<p class="gs-empty">Search every cat, meme, game, fact and page. Try "tiger", "zoomies", "quiz" or "Persian".</p>`; return; }
    gs.innerHTML = resultHTML(searchAll(v), v);
  };
  const setSearch = open => {
    if (!gp) return;
    gp.hidden = !open;
    stog.setAttribute("aria-expanded", String(open));
    stog.setAttribute("aria-label", open ? "Close search" : "Open search");
    if (open) { setMenu(false); drawGlobal(); requestAnimationFrame(() => gq.focus()); }
  };
  if (stog && gp) {
    stog.addEventListener("click", () => setSearch(gp.hidden));
    gclose.addEventListener("click", () => { setSearch(false); stog.focus(); });
    gq.addEventListener("input", drawGlobal);
    gform.addEventListener("submit", e => { e.preventDefault(); const v = gq.value.trim(); if (v) location.href = `${R}pages/encyclopedia.html?q=${encodeURIComponent(v)}`; });
    gs.addEventListener("click", e => { if (e.target.closest("a")) setSearch(false); });
    gp.addEventListener("keydown", e => { if (e.key === "Escape") { setSearch(false); stog.focus(); } });
    drawGlobal();
  }

  /* Footer links and the WASD credit */
  const footEl = $("#foot-section") || $("#foot"); if (footEl) {
    let wrap = footEl.querySelector(".wrap");
    if (!wrap) { footEl.innerHTML = '<div class="wrap"><p class="big">Blacky</p><div class="row"><p>Blacky\'s Cat World. Cat photos from Wikimedia Commons.</p><nav class="mono"></nav></div></div>'; wrap = footEl.querySelector(".wrap"); }
    const row = wrap.querySelector(".row");
    if (row) {
      const p = row.querySelector("p");
      let n = row.querySelector("nav.mono");
      if (!n) { n = document.createElement("nav"); n.className = "mono"; n.setAttribute("aria-label", "Footer"); row.appendChild(n); }
      n.innerHTML = LINKS.concat(LEGAL).map(l => `<a href="${R}${l[0]}"${PAGE === l[2] ? ' aria-current="page"' : ""}>${l[1]}</a>`).join("");
      if (p) p.textContent = "Blacky's Cat World. Cat photos from Wikimedia Commons.";
    }
    if (!wrap.querySelector(".foot-credit")) {
      const credit = document.createElement("p");
      credit.className = "foot-credit";
      credit.innerHTML = "Created by <b>WASD-Web Application &amp; Software Development</b>";
      wrap.appendChild(credit);
    }
  }
}

/* ---------- Visitor identity ---------- */
const getName = () => localStorage.getItem("bcw_name");
async function ensureUser() {
  if (sb) {
    try {
      const { data } = await sb.auth.getSession();
      if (!data.session) await sb.auth.signInAnonymously();
    } catch (e) { /* Browser storage still works when the network is unavailable. */ }
  }
  if (getName()) return getName();
  return new Promise(res => {
    const d = document.createElement("dialog");
    d.innerHTML = `<form method="dialog"><h3>Choose a display name</h3><label>Display name<input type="text" name="n" maxlength="24" required autocomplete="nickname"></label><button class="btn">Continue</button></form>`;
    document.body.append(d); d.showModal();
    d.addEventListener("close", () => { const n = d.querySelector("input").value.trim().slice(0, 24) || "Cat lover"; localStorage.setItem("bcw_name", n); d.remove(); res(n); });
  });
}

/* ---------- Data store (Supabase or browser) ---------- */
const store = t => ({
  async list() {
    let local = [];
    try { local = JSON.parse(localStorage.getItem("bcw_" + t) || "[]"); } catch (e) { local = []; }
    if (sb) {
      try {
        const { data, error } = await sb.from(t).select("*").order("created_at", { ascending: false }).limit(100);
        if (!error) return [...(data || []), ...local].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)));
      } catch (e) { /* Fall back to browser storage. */ }
    }
    return local;
  },
  async add(row) {
    const name = await ensureUser();
    row.author = name; row.created_at = new Date().toISOString();
    if (sb) {
      try {
        const { data: { user } } = await sb.auth.getUser();
        row.user_id = user?.id;
        const { error } = await sb.from(t).insert(row);
        if (!error) return true;
      } catch (e) { /* Fall back to browser storage. */ }
    }
    let a = [];
    try { a = JSON.parse(localStorage.getItem("bcw_" + t) || "[]"); } catch (e) { a = []; }
    a.unshift(row); localStorage.setItem("bcw_" + t, JSON.stringify(a.slice(0, 200)));
    return false;
  }
});

/* ---------- Blacky brain: search this site, no paid AI ---------- */
function classify(q, all) {
  const t = String(q || "").toLowerCase().trim();
  const res = { mood: "happy", say: "Here is what I found.", species: [], articles: [], fact: "", joke: "", link: "" };
  if (!t) { res.mood = "confused"; res.say = "Type a question first, and I will look it up."; return res; }
  if (/^(hi|hello|hey|meow|yo|good (morning|evening))/.test(t)) { res.mood = "greeting"; res.say = "Hello! I am Blacky. Ask me about any cat."; res.species = all.slice(0, 3); return res; }
  if (/joke|funny|laugh/.test(t)) { res.mood = "laughing"; res.joke = pick(JOKES); res.say = res.joke; return res; }
  if (/fact|did you know|tell me something/.test(t)) { res.mood = "surprised"; res.fact = pick(FACTS); res.say = res.fact; return res; }
  if (/meme|viral|trend/.test(t)) { res.mood = "laughing"; res.say = "The meme shelf is open. See what the cat side of the internet is laughing at."; res.link = { href: `${R}pages/memes.html`, text: "Open cat memes" }; return res; }
  if (/\b(game|games|play|quiz|memory)\b/.test(t)) { res.mood = "excited"; res.say = "Let us play! Catch fish, match cat pairs or try the cat quiz."; res.link = { href: `${R}pages/games.html`, text: "Open the game room" }; return res; }
  if (/\b(all|every|list|directory)\b.*\bcats?\b/.test(t)) { res.mood = "excited"; res.say = "All 41 wild cats and 42 breeds are in the encyclopedia."; res.link = { href: `${R}pages/species.html`, text: "See all cats A to Z" }; return res; }
  if (/how many|number of|\bcount\b/.test(t)) { res.mood = "happy"; res.say = `The site has ${all.length} cats: ${all.filter(s => s.cat === "wild").length} wild cats and ${all.filter(s => s.cat === "breed").length} breeds.`; res.link = { href: `${R}pages/species.html`, text: "See all cats A to Z" }; return res; }
  if (/popular|famous|well.?known|iconic|favourite|favorite|common|\bbest\b|top rated/.test(t)) {
    res.mood = "excited"; res.say = "These are the most popular cats on the site.";
    const fav = ["tiger", "lion", "cheetah", "snow-leopard", "maine-coon", "persian-cat"];
    res.species = fav.map(sl => all.find(s => s.slug === sl)).filter(Boolean).slice(0, 6);
    return res;
  }
  if (/biggest|largest|giant|heaviest|tallest/.test(t)) { res.mood = "excited"; res.say = "Ready to meet the giants of the cat family?"; res.species = [...all].sort((a, b) => (b.kg || 0) - (a.kg || 0)).slice(0, 4); return res; }
  if (/smallest|tiniest|little/.test(t)) { res.mood = "curious"; res.say = "Small cats can be fierce. Meet the tiny ones."; res.species = [...all].sort((a, b) => (a.kg || 99) - (b.kg || 99)).slice(0, 4); return res; }
  if (/endanger|rare|conserve|extinct|risk|help/.test(t)) { res.mood = "sad"; res.say = "These cats need our help. Small actions make a big difference."; res.species = all.filter(s => ["Endangered", "Vulnerable"].includes(s.status)).slice(0, 6); return res; }
  if (/wild|savanna|jungle|big cat/.test(t)) { res.mood = "excited"; res.say = "Let us meet the wild cats."; res.species = all.filter(s => s.cat === "wild").slice(0, 6); return res; }
  if (/breed|persian|domestic|pet|kitten|home cat|house cat/.test(t)) { res.mood = "happy"; res.say = "Here are cat breeds for you."; res.species = all.filter(s => s.cat === "breed").slice(0, 6); return res; }
  if (/forest|jungle|rainforest|woodland|wetland/.test(t)) { res.mood = "curious"; res.say = "These cats live near trees and water."; res.species = all.filter(s => /forest|jungle|woodland|mangrove|swamp|wetland/i.test((s.habitat || "") + " " + (s.desc || ""))).slice(0, 6); return res; }
  if (/snow|mountain|cold|high/.test(t)) { res.mood = "curious"; res.say = "Cold mountains have some of the rarest cats."; res.species = all.filter(s => /mountain|snow|cold|high|steppe/i.test((s.habitat || "") + " " + (s.desc || ""))).slice(0, 6); return res; }
  if (/desert|sand|dry/.test(t)) { res.mood = "curious"; res.say = "Desert cats are built for heat and little water."; res.species = all.filter(s => /desert|sand|dry|scrub/i.test((s.habitat || "") + " " + (s.desc || ""))).slice(0, 6); return res; }
  if (/article|story|stories|read|blog|experience|photo|community|post|share|chat/.test(t)) {
    if (/chat/.test(t)) {
      res.mood = "in-love"; res.say = "The room is open. Say meow, share a chat topic or ask what other cat lovers are talking about.";
      res.link = { href: `${R}pages/chat.html`, text: "Open the chatroom" };
    } else {
      res.mood = "in-love"; res.say = "Cat lovers share photos and stories on the community page. You can share your cat there too.";
      res.link = { href: `${R}pages/community.html`, text: "Open the community" };
    }
    return res;
  }
  const words = t.split(/\W+/).filter(x => x.length > 2 && !["the", "cat", "cats", "show", "me", "tell", "about", "are", "what", "whats", "which", "live", "can", "this", "that", "these", "those", "list", "species", "kind", "kinds", "type", "types", "please", "know", "want", "need", "more", "some", "any", "there", "here", "have", "has", "does", "did", "from", "your", "you"].includes(x));
  if (words.length) {
    const direct = all.filter(s => words.some(w => (s.name + " " + s.sci).toLowerCase().includes(w)));
    if (direct.length) { res.mood = "happy"; res.say = `Great choice! Let us discover the ${direct[0].name}.`; res.species = direct.slice(0, 4); return res; }
    const scored = all.map(s => {
      const text = (s.name + " " + s.sci + " " + s.habitat + " " + s.diet + " " + s.desc + " " + (s.facts || []).join(" ")).toLowerCase();
      let sc = 0;
      words.forEach(w => { if (text.includes(w)) sc += 1; });
      return { s, sc };
    }).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc);
    if (scored.length) { res.mood = "curious"; res.say = `Here are the closest matches I found for "${t}".`; res.species = scored.slice(0, 4).map(x => x.s); return res; }
  }
  res.mood = "thinking";
  res.say = `I do not have an exact answer for "${t}" yet. These popular cats are a good start. You can also ask for 'wild cats', 'fun fact', 'cat joke' or the name of a breed.`;
  const fav = ["tiger", "lion", "cheetah", "snow-leopard", "maine-coon", "persian-cat"];
  res.species = fav.map(sl => all.find(s => s.slug === sl)).filter(Boolean).slice(0, 4);
  res.link = { href: `${R}pages/encyclopedia.html?q=${encodeURIComponent(t)}`, text: `Search the encyclopedia for "${t}"` };
  return res;
}

/* ---------- Welcome: Blacky says hello ---------- */
function intro() {
  const box = $("#intro"); if (!box) return;
  if (sessionStorage.getItem("bcw_intro") === "1") { box.remove(); return; }
  const enter = $("#intro-enter"), skip = $("#intro-skip"), out = $("#intro-narrator");
  const LINE = "Hi, I am Blacky. Welcome to my cat world. Come in and meet every cat.";
  const calm = (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)")) ? matchMedia("(prefers-reduced-motion: reduce)").matches : false;
  let timer = 0, closed = false;

  const close = () => {
    if (closed) return; closed = true;
    clearTimeout(timer);
    box.hidden = true;
    document.documentElement.style.overflow = "";
    document.body.classList.remove("intro-open");
    sessionStorage.setItem("bcw_intro", "1");
    const first = $(".hero a"); if (first) first.focus({ preventScroll: true });
  };

  enter.addEventListener("click", close);
  skip.addEventListener("click", close);
  document.addEventListener("keydown", e => {
    if (box.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); close(); return; }
    if (e.key !== "Tab") return;
    const f = [...box.querySelectorAll("button:not([disabled])")]; if (!f.length) return;
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  box.hidden = false;
  document.documentElement.style.overflow = "hidden";
  document.body.classList.add("intro-open");
  enter.focus({ preventScroll: true });
  if (calm) out.textContent = LINE;
  else {
    out.textContent = "";
    let i = 0;
    const step = () => { out.textContent = LINE.slice(0, ++i); if (i < LINE.length) timer = setTimeout(step, 28); };
    step();
  }
}

/* ---------- Goodbye: Blacky says farewell when the visitor leaves ---------- */
function farewell() {
  if (sessionStorage.getItem("bcw_bye") === "1") return;
  if (sessionStorage.getItem("bcw_intro") !== "1") return;
  let shown = false;
  const m = document.createElement("div");
  m.className = "modal bye-modal";
  m.hidden = true;
  m.innerHTML = `<div class="modal-card bye-card" role="dialog" aria-modal="true" aria-labelledby="bye-title">
    <img class="bye-cat" src="${R}assets/blacky/wink.png" alt="Blacky waving goodbye" width="200" height="184">
    <p class="tag">Meow</p>
    <h2 id="bye-title">Leaving so soon?</h2>
    <p class="lede">Thank you for visiting Blacky's Cat World. The cats will keep a warm spot for you.</p>
    <div class="modal-actions">
      <button class="btn" type="button" data-bye="stay">Stay a little longer</button>
      <button class="btn ghost" type="button" data-bye="go">Goodbye for now</button>
    </div>
  </div>`;
  document.body.append(m);
  const close = () => { m.hidden = true; sessionStorage.setItem("bcw_bye", "1"); };
  m.addEventListener("click", e => {
    if (e.target === m) { close(); return; }
    if (e.target.closest("[data-bye]")) close();
  });
  addEventListener("keydown", e => { if (!m.hidden && e.key === "Escape") { e.preventDefault(); close(); } });
  const show = () => {
    if (shown) return;
    shown = true;
    m.hidden = false;
    sessionStorage.setItem("bcw_bye", "1");
    const stay = m.querySelector("[data-bye='stay']");
    if (stay) stay.focus({ preventScroll: true });
  };
  document.addEventListener("mouseout", e => {
    if (e.relatedTarget || e.clientY > 0) return;
    show();
  });
  if (window.navigator && window.navigator.maxTouchPoints > 0) {
    document.addEventListener("visibilitychange", () => { if (document.hidden) show(); });
    addEventListener("pagehide", show, { once: true });
  }
}

/* ---------- Pages ---------- */
const pages = {
  async home() {
    const all = await getSpecies();
    [["#stat-cats", all.length], ["#stat-facts", FACTS.length], ["#stat-memes", MEMES.length], ["#stat-games", 3]].forEach(([sel, n]) => { const el = $(sel); if (el) el.textContent = n; });
    const bubbleEl = $("[data-type]");
    const fact = pick(FACTS);
    if (bubbleEl) {
      const msg = `${fact} Welcome to Blacky's Cat World! Ready to explore the wonderful world of cats?`;
      bubbleEl.setAttribute("aria-label", msg);
      if ((window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)"))?.matches) bubbleEl.textContent = msg;
      else { bubbleEl.textContent = ""; let i = 0; const id = setInterval(() => { bubbleEl.textContent = msg.slice(0, ++i); if (i >= msg.length) clearInterval(id); }, 28); }
    }
    const hb = $("#hero-blacky");
    if (hb && !hb.querySelector("img.hero-blacky")) hb.innerHTML = `<img class="blacky hero-blacky" src="${R}assets/blacky/happy.png" alt="Blacky, the pixel-art cat mascot" width="300" height="276">`;
    const order = (cat, slugs) => slugs.map(sl => all.find(s => s.slug === sl)).filter(Boolean);
    const featured = $("#featured");
    if (featured) featured.innerHTML = order("breed", ["persian-cat", "maine-coon", "siamese", "bengal"]).map(speciesCard).join("");
    const wild = $("#wild");
    if (wild) wild.innerHTML = order("wild", ["tiger", "lion", "cheetah", "snow-leopard"]).map(speciesCard).join("");
    const endangered = $("#endangered");
    if (endangered) endangered.innerHTML = all.filter(s => s.status === "Endangered" || s.status === "Vulnerable").slice(0, 4).map(speciesCard).join("");
    const hm = $("#home-memes");
    if (hm) hm.innerHTML = MEMES.slice(0, 4).map(memePreviewCard).join("");
    const latest = $("#latest-articles");
    if (latest) {
      let posts = [];
      try {
        if (sb) {
          const { data } = await sb.from("community_posts").select("id,author,body,image_url,created_at").order("created_at", { ascending: false }).limit(3);
          posts = data || [];
        }
      } catch (e) { posts = []; }
      latest.innerHTML = posts.length ? posts.map(communityArticleCard).join("")
        : `<div class="card art-card"><span class="tag">Community</span><h3>No community articles yet</h3><p class="meta">Share a cat photo or story, and it will appear here and on the community page.</p><a class="btn sm" href="${R}pages/community.html">Share your cat</a></div>`;
    }
    const gal = $("#gallery");
    if (gal) gal.innerHTML = GALLERY.length ? GALLERY.map(g => `<figure class="gal-item"><img src="${R}${esc(g.src)}" alt="${esc(g.alt)}" loading="lazy" width="400" height="300"><figcaption class="meta">${esc(g.alt)}</figcaption></figure>`).join("") : "";
    const hff = $("#home-funfacts");
    if (hff) hff.innerHTML = FACTS.slice(0, 6).map((f, i) => `<article class="card fact-card"><button class="fact-btn" type="button" data-i="${i}"><h3>Did you know?</h3><p class="meta">${esc(f)}</p></button></article>`).join("");
    const factMoods = ["curious", "surprised", "happy", "excited", "thinking", "laughing"];
    const showHomeFact = i => {
      const txt = $("#fact-text"), face = $("#fact-face"), n = $("#fact-n");
      const mood = factMoods[i % factMoods.length];
      if (txt) txt.textContent = FACTS[i];
      if (n) n.textContent = `Fact ${i + 1} of ${FACTS.length}`;
      if (face) { setMood(face, mood); if (face.tagName === "IMG") face.src = `${R}assets/blacky/${mood}.png`; }
    };
    if (hff) hff.querySelectorAll(".fact-btn").forEach(b => b.addEventListener("click", () => showHomeFact(parseInt(b.dataset.i, 10))));
    let homeFactI = Math.floor(Math.random() * FACTS.length);
    showHomeFact(homeFactI);
    const nf = $("#next-fact");
    if (nf) nf.addEventListener("click", () => { homeFactI = (homeFactI + 1) % FACTS.length; showHomeFact(homeFactI); });

    /* Hero search with live suggestions that expand under the field */
    const form = $("#hero-q"), q = $("#hq"), sug = $("#hero-suggest");
    if (form && q && sug) {
      const draw = () => {
        const v = q.value.trim();
        if (!v) { sug.hidden = true; sug.innerHTML = ""; return; }
        const items = searchAll(v).slice(0, 6);
        sug.innerHTML = `<p class="gs-count">${items.length ? `${items.length} quick ${items.length === 1 ? "match" : "matches"} for "${esc(v)}"` : `No quick match for "${esc(v)}". Press Search to look through all cats.`}</p>`
          + (items.length ? items.map(searchItem).join("") : "")
          + `<a class="gs-web" href="${R}pages/encyclopedia.html?q=${encodeURIComponent(v)}">See all cat results for "${esc(v)}"</a>`
          + `<a class="gs-web" href="https://www.google.com/search?q=${encodeURIComponent(v + " cat")}" target="_blank" rel="noopener noreferrer">Search the web for "${esc(v)}" ↗</a>`;
        sug.hidden = false;
      };
      q.addEventListener("input", draw);
      q.addEventListener("focus", draw);
      form.addEventListener("submit", e => { e.preventDefault(); location.href = `${R}pages/encyclopedia.html?q=${encodeURIComponent(q.value.trim())}`; });
      document.addEventListener("click", e => { if (!form.parentElement.contains(e.target)) sug.hidden = true; });
      document.addEventListener("keydown", e => { if (e.key === "Escape") sug.hidden = true; });
    }
  },
  async encyclopedia() {
    const all = (await getSpecies()).sort((a, b) => a.name.localeCompare(b.name));
    const q = $("#q"), c = $("#c"), st = $("#st"), form = $("#enc-search");
    const params = new URLSearchParams(location.search);
    if (q) q.value = params.get("q") || "";
    if (c && params.get("c")) c.value = params.get("c");
    if (st) st.innerHTML = `<option value="">Any status</option>` + [...new Set(all.map(s => s.status))].map(s => `<option>${esc(s)}</option>`).join("");
    const draw = () => {
      if (!q || !c || !st) return;
      const typed = q.value.trim();
      const raw = typed.toLowerCase().replace(/\s+/g, " ");
      const terms = raw.split(" ").filter(w => w.length > 1);
      const syn = SEARCH_SYN[raw] || terms.flatMap(w => SEARCH_SYN[w] || []);
      const r = all.filter(s => {
        const text = [s.name, s.sci, s.desc, s.habitat, s.diet, s.status, s.cat === "wild" ? "wild cat" : "breed domestic", s.slug, (s.facts || []).join(" "), s.range || "", s.activity || ""].join(" ").toLowerCase();
        const textOk = !terms.length || terms.every(w => text.includes(w)) || syn.some(w => text.includes(w) || s.slug === w || s.cat === w);
        return textOk && (!c.value || s.cat === c.value) && (!st.value || s.status === st.value);
      });
      const cnt = $("#cnt"), list = $("#list"), empty = $("#empty");
      if (cnt) cnt.textContent = `${r.length} of ${all.length} cats` + (typed ? ` for "${typed}"` : "");
      if (list) list.innerHTML = r.length ? r.map(speciesCard).join("") : "";
      if (empty) empty.hidden = r.length > 0;
      document.querySelectorAll(".cat-chip").forEach(b => b.classList.toggle("on", b.dataset.cat === c.value));
    };
    [q, c, st].forEach(el => { if (el) el.addEventListener("input", draw); });
    if (form) form.addEventListener("submit", e => { e.preventDefault(); draw(); });
    document.querySelectorAll(".cat-chip").forEach(b => b.addEventListener("click", () => { c.value = b.dataset.cat; draw(); }));
    draw();
    const rnd = $("#rnd");
    if (rnd) rnd.onclick = () => { const s = all[Math.floor(Math.random() * all.length)]; if (s) location.href = spUrl(s); };
  },
  async species() {
    const slug = new URLSearchParams(location.search).get("s") || document.body.dataset.species;
    const all = await getSpecies();
    const sorted = [...all].sort((a, b) => a.name.localeCompare(b.name));
    const sp = $("#sp"), heading = $("#sp-heading"), lede = $("#sp-lede"), crumb = $("#sp-crumb");
    if (!sp) return;
    if (!slug || slug === "all") {
      document.title = "Cat Species A to Z | Blacky's Cat World";
      if (heading) heading.textContent = "Every cat, A to Z";
      if (lede) lede.textContent = `All ${all.length} cats in the encyclopedia: ${all.filter(x => x.cat === "wild").length} wild species and ${all.filter(x => x.cat === "breed").length} breeds. Pick one to open its photo, habitat, diet, size and conservation status.`;
      if (crumb) crumb.textContent = "Directory";
      sp.innerHTML = `<h2 class="sr-only">All cats, A to Z</h2><div class="grid cards">${sorted.map(speciesCard).join("")}</div>`;
      return;
    }
    const s = all.find(x => x.slug === slug);
    if (!s) {
      if (heading) heading.textContent = "Species not found";
      if (lede) lede.textContent = "That cat is not in the encyclopedia. Search by name to find another one.";
      sp.innerHTML = `<div class="empty-state"><p>We could not find "${esc(slug)}".</p><div class="actions" style="justify-content:center"><a class="btn" href="${R}pages/encyclopedia.html">Open the encyclopedia</a></div></div>`;
      return;
    }
    document.title = `${s.name}: Habitat, Diet, Facts and Conservation | Blacky's Cat World`;
    const canon = document.querySelector('link[rel="canonical"]');
    if (canon) canon.setAttribute("href", `https://blackyscatworld.pages.dev/species/${s.slug}`);
    if (heading) heading.textContent = s.name;
    if (lede) lede.textContent = s.desc;
    if (crumb) crumb.textContent = s.cat === "wild" ? "Wild cat" : "Cat breed";
    const f = (s.facts || []).map(x => `<li>${esc(x)}</li>`).join("");
    const idx = sorted.findIndex(x => x.slug === s.slug);
    const prev = sorted[(idx - 1 + sorted.length) % sorted.length], next = sorted[(idx + 1) % sorted.length];
    const related = all.filter(x => x.cat === s.cat && x.slug !== s.slug)
      .sort((a, b) => (a.status === s.status ? 0 : 1) - (b.status === s.status ? 0 : 1))
      .slice(0, 3);
    const extra = [
      s.range ? `<dt>Range</dt><dd>${esc(s.range)}</dd>` : "",
      s.activity ? `<dt>Activity</dt><dd>${esc(s.activity)}</dd>` : ""
    ].join("");
    sp.innerHTML = `<div class="species-layout">
      <div class="sp-hero">${speciesImg(s)}</div>
      <div class="sp-info">
        <span class="tag">${esc(s.status)}</span>
        <h2>${esc(s.name)}</h2>
        <p class="sci"><i>${esc(s.sci)}</i> · ${s.cat === "wild" ? "Wild cat" : "Domestic breed"}</p>
        <p class="sp-desc">${esc(s.desc)}</p>
        <div class="species-tools">
          <button class="btn sm" type="button" id="sp-copy">Copy details</button>
          <button class="btn sm ghost" type="button" id="sp-pdf" title="Save this cat page as a PDF file">Save as PDF</button>
          <button class="btn sm ghost" type="button" id="sp-share">Share</button>
        </div>
        <dl class="facts">
          <dt>Habitat</dt><dd>${esc(s.habitat)}</dd>
          <dt>Diet</dt><dd>${esc(s.diet)}</dd>
          <dt>Typical weight</dt><dd>${esc(s.weight || s.kg + " kg")}</dd>
          ${s.lifespan ? `<dt>Lifespan</dt><dd>${esc(s.lifespan)}</dd>` : ""}
          ${extra}
          <dt>Group</dt><dd>${s.cat === "wild" ? "Wild cat" : "Domestic breed"}</dd>
          <dt>Status</dt><dd>${esc(s.status)}</dd>
        </dl>
        <div class="status-note"><b>What "${esc(s.status)}" means</b><p>${esc(statusInfo(s))}</p></div>
        ${f ? `<h3>Interesting facts</h3><ul class="fact-list">${f}</ul>` : ""}
        <p class="meta">Press "Copy details" to paste this cat into your notes. Press "Save as PDF" and pick "Save as PDF" as the printer in the print window.</p>
        <div class="species-nav">
          <a class="btn ghost sm" href="${spUrl(prev)}">← ${esc(prev.name)}</a>
          <a class="btn ghost sm" href="${spUrl(next)}">${esc(next.name)} →</a>
          <a class="btn sm" href="${R}pages/encyclopedia.html">Encyclopedia</a>
          <a class="btn ghost sm" href="${R}pages/species.html">All cats</a>
        </div>
        <p class="print-credit">${esc(s.name)} (${esc(s.sci)}) — details from Blacky's Cat World, https://blackyscatworld.pages.dev/species/${esc(s.slug)} · Created by WASD-Web Application &amp; Software Development · Cat photos from Wikimedia Commons.</p>
      </div>
    </div>
    ${related.length ? `<div class="related"><h2>More ${s.cat === "wild" ? "wild cats" : "cat breeds"} to meet</h2><div class="grid cards">${related.map(speciesCard).join("")}</div></div>` : ""}`;

    const copyBtn = $("#sp-copy");
    if (copyBtn) copyBtn.addEventListener("click", async () => {
      const ok = await copyWithFallback(speciesText(s));
      copyBtn.textContent = ok ? "Copied!" : "Copy the text";
      toast(ok ? `${s.name} details copied to your clipboard.` : "Automatic copy was blocked. Use the selected text in the window.");
      setTimeout(() => { copyBtn.textContent = "Copy details"; }, 2000);
    });
    const pdfBtn = $("#sp-pdf");
    if (pdfBtn) pdfBtn.addEventListener("click", () => {
      toast('Choose "Save as PDF" as the printer in the print window.');
      setTimeout(() => { try { window.print(); } catch (e) { } }, 250);
    });
    const shareBtn = $("#sp-share");
    if (shareBtn) shareBtn.addEventListener("click", async () => {
      const url = location.href, data = { title: `${s.name} | Blacky's Cat World`, text: speciesText(s).slice(0, 280), url };
      try { if (navigator.share) { await navigator.share(data); return; } } catch (e) { if (e && e.name === "AbortError") return; }
      const ok = await copyText(url);
      toast(ok ? "Link copied. Share it with a cat lover." : "Could not copy the link.");
    });
  },
  async chat() {
    const box = $("#chat"), s = store("chat_messages");
    const line = x => `<div data-id="${esc(x.id || "")}"><b>${esc(x.author)}</b> <span class="meta">${new Date(x.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span><br>${esc(x.body)}</div>`;
    const draw = async () => { const m = (await s.list()).slice(0, 80).reverse(); box.innerHTML = m.map(line).join("") || `<p class="muted">No messages yet</p>`; box.scrollTop = box.scrollHeight; };
    const add = x => {
      if (!x || (x.id && box.querySelector(`[data-id="${CSS.escape(x.id)}"]`))) return;
      box.querySelector("p.muted")?.remove();
      box.insertAdjacentHTML("beforeend", line(x));
      while (box.children.length > 80) box.firstElementChild.remove();
      box.scrollTop = box.scrollHeight;
    };
    const statusEl = $("#chat-status");
    const setStatus = t => { if (statusEl) statusEl.textContent = t || ""; };
    await draw();
    if (sb) sb.channel("chat").on("postgres_changes", { event: "INSERT", schema: "public", table: "chat_messages" }, p => add(p.new)).subscribe();
    else window.addEventListener("storage", draw);
    let last = 0;
    $("#cf").addEventListener("submit", async e => {
      e.preventDefault(); const i = $("#cm"), v = i.value.trim();
      if (!v) return;
      if (Date.now() - last < 1500) { setStatus("Please wait a moment before sending another message."); return; }
      last = Date.now(); setStatus("");
      try {
        const ok = await s.add({ body: v.slice(0, 300) }); i.value = ""; await draw();
        setStatus(ok === false ? "Saved in this browser only. The live room could not be reached." : "");
      } catch (err) { setStatus("Could not send that message. Please try again."); }
    });
  },
  async facts() {
    const list = $("#facts-list");
    if (list) list.innerHTML = FACTS.map((f, k) => `<article class="card fact-card"><h3>Fact ${k + 1}</h3><p>${esc(f)}</p></article>`).join("");
    const face = $("#fact-face"), txt = $("#fact-text"), n = $("#fact-n");
    let i = Math.floor(Math.random() * FACTS.length);
    const moods = ["curious", "surprised", "happy", "excited", "thinking", "laughing"];
    const show = () => {
      if (!txt) return;
      txt.textContent = FACTS[i]; if (n) n.textContent = `Fact ${i + 1} of ${FACTS.length}`;
      setMood(face, moods[i % moods.length]);
    };
    show();
    const btn = $("#next-fact");
    if (btn) btn.onclick = () => { i = (i + 1) % FACTS.length; txt.classList.add("out"); setTimeout(() => { show(); txt.classList.remove("out"); }, 180); };
    const jt = $("#joke-text"), jb = $("#next-joke");
    let ji = Math.floor(Math.random() * JOKES.length);
    if (jt) jt.textContent = JOKES[ji];
    if (jb) jb.onclick = () => { ji = (ji + 1) % JOKES.length; if (jt) jt.textContent = JOKES[ji]; setMood(face, "laughing"); };
  },
  async assistant() {
    const log = $("#ai-log"), face = $("#ai-face"), moodEl = $("#ai-mood"), form = $("#ai-form"), q = $("#ai-q");
    if (!log) return;
    setMood(face, "greeting");
    const all = await getSpecies();
    const addMsg = (who, text, mood) => {
      const el = document.createElement("div");
      el.className = "ai-msg " + (who === "me" ? "me" : "blacky-msg");
      el.innerHTML = who === "me" ? `<span class="who">You</span><p>${esc(text)}</p>` : `<span class="who">${blacky(mood || "happy", "blacky ai-mini")} Blacky</span><p>${esc(text)}</p>`;
      log.append(el); log.scrollTop = log.scrollHeight; return el;
    };
    const addCards = (html) => { if (!html) return; const d = document.createElement("div"); d.className = "grid ai-cards"; d.innerHTML = html; log.append(d); log.scrollTop = log.scrollHeight; };
    addMsg("blacky", `Meow! I am Blacky, your cat guide. Did you know? ${pick(FACTS)} Ask me about a cat, a breed or the community.`, "greeting");
    const ask = async text => {
      const qv = text.trim(); if (!qv) return;
      addMsg("me", qv);
      setMood(face, "thinking"); moodEl.textContent = "Blacky is thinking...";
      await new Promise(r => setTimeout(r, 420));
      const r = classify(qv, all);
      setMood(face, r.mood); moodEl.textContent = r.say;
      addMsg("blacky", r.say, r.mood);
      if (r.species.length) addCards(r.species.map(speciesCard).join(""));
      if (r.articles.length) addCards(r.articles.map(articleCard).join(""));
      if (r.link) addCards(`<a class="btn" href="${r.link.href}">${esc(r.link.text)}</a>`);
    };
    form.addEventListener("submit", e => { e.preventDefault(); const v = q.value; q.value = ""; ask(v); });
    document.querySelectorAll("#ai-chips .chip").forEach(c => c.addEventListener("click", () => { q.value = c.textContent; ask(c.textContent); }));
  },
  async memes() {
    const grid = $("#meme-grid"), q = $("#meme-q"), count = $("#meme-count"), empty = $("#meme-empty"), social = $("#social-search"), form = $("#meme-search"), clearBtn = $("#meme-clear");
    const scrollCalm = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!grid) return;
    const params = new URLSearchParams(location.search);
    if (params.get("q")) q.value = params.get("q");
    let cat = "";
    const enc = encodeURIComponent;
    const NETS = [
      ["Google", raw => `https://www.google.com/search?q=${enc(raw)}`],
      ["Google Images", raw => `https://www.google.com/search?tbm=isch&q=${enc(raw)}`],
      ["YouTube", raw => `https://www.youtube.com/results?search_query=${enc(raw)}`],
      ["TikTok", raw => `https://www.tiktok.com/search?q=${enc(raw)}`],
      ["Instagram", raw => `https://www.instagram.com/explore/tags/${raw.replace(/[^a-z0-9]/gi, "").toLowerCase() || "catmemes"}/`],
      ["Reddit", raw => `https://www.reddit.com/search/?q=${enc(raw)}`],
      ["X", raw => `https://x.com/search?q=${enc(raw)}`],
      ["Pinterest", raw => `https://www.pinterest.com/search/pins/?q=${enc(raw)}`],
      ["Facebook", raw => `https://www.facebook.com/search/top?q=${enc(raw)}`]
    ];
    const drawSocial = () => {
      if (!social) return;
      const raw = `${q.value.trim() || "trending cat memes"} cat meme`;
      social.innerHTML = NETS.map(([name, fn]) => `<a class="social-link" href="${fn(raw)}" target="_blank" rel="noopener noreferrer"><span>${esc(name)}</span><small>Search ${esc(name)} ↗</small></a>`).join("");
    };
    const draw = () => {
      const typed = q.value.trim();
      const terms = typed.toLowerCase().replace(/\s+/g, " ").split(" ").filter(Boolean);
      const list = MEMES.filter(m => {
        const text = [m.title, m.top, m.bottom, m.category, m.platform, (m.tags || []).join(" ")].join(" ").toLowerCase();
        return (!cat || m.category === cat) && (!terms.length || terms.every(w => text.includes(w)));
      });
      grid.innerHTML = list.map(memeCard).join("");
      if (count) count.textContent = `${list.length} of ${MEMES.length} memes${cat ? " in " + cat : ""}${typed ? ` for "${typed}"` : ""}`;
      if (empty) empty.hidden = list.length > 0;
      drawSocial();
    };
    document.querySelectorAll("[data-meme-cat]").forEach(b => b.addEventListener("click", () => {
      cat = b.dataset.memeCat;
      document.querySelectorAll("[data-meme-cat]").forEach(x => x.classList.toggle("on", x === b));
      draw();
    }));
    document.querySelectorAll("[data-trend]").forEach(b => b.addEventListener("click", () => {
      q.value = b.dataset.trend; draw();
      const list = $("#meme-list-h"); if (list) list.scrollIntoView({ behavior: scrollCalm ? "auto" : "smooth", block: "start" });
    }));
    if (form) form.addEventListener("submit", e => { e.preventDefault(); draw(); $("#meme-list-h")?.scrollIntoView({ behavior: scrollCalm ? "auto" : "smooth", block: "start" }); });
    q.addEventListener("input", draw);
    if (clearBtn) clearBtn.addEventListener("click", () => { q.value = ""; cat = ""; document.querySelectorAll("[data-meme-cat]").forEach(x => x.classList.toggle("on", !x.dataset.memeCat)); draw(); q.focus(); });
    grid.addEventListener("click", async e => {
      const b = e.target.closest("[data-meme-act]"); if (!b) return;
      const card = b.closest(".meme-card"), m = MEMES.find(x => x.id === card?.dataset.id); if (!m) return;
      const caption = `"${m.top} / ${m.bottom}" — ${m.title}. A cat meme from Blacky's Cat World.`;
      const url = `${location.origin}${location.pathname}?q=${encodeURIComponent(m.title)}`;
      if (b.dataset.memeAct === "copy") { const ok = await copyWithFallback(caption); toast(ok ? "Caption copied. Paste it anywhere." : "Automatic copy was blocked. Use the selected text in the window."); }
      if (b.dataset.memeAct === "share") {
        try { if (navigator.share) { await navigator.share({ title: m.title, text: caption, url }); return; } } catch (err) { if (err && err.name === "AbortError") return; }
        const ok = await copyText(`${caption} ${url}`); toast(ok ? "Meme caption and link copied." : "Could not share the meme.");
      }
      if (b.dataset.memeAct === "save") {
        const a = document.createElement("a"); a.href = `${R}${m.img}`; a.download = `blackys-cat-meme-${m.id}.jpg`; document.body.append(a); a.click(); a.remove();
        toast("Photo saved. Add your own caption to make it yours.");
      }
    });
    draw();
  },
  async admin() {
    const out = $("#dash"), login = $("#login");
    if (!sb) { out.innerHTML = `<p class="note">Add your Supabase keys in config.js to enable the admin dashboard</p>`; login.hidden = true; return; }
    const log = (action, target) => sb.from("admin_audit_logs").insert({ action, target: String(target).slice(0, 80) });
    const leave = async () => { await sb.auth.signOut(); location.reload(); };
    let idle; const watch = () => { clearTimeout(idle); idle = setTimeout(leave, 15 * 60 * 1000); };
    const mfa = async () => {
      login.hidden = true;
      const { data: f } = await sb.auth.mfa.listFactors(); let fac = f.totp.find(x => x.status === "verified"), qr = "";
      if (!fac) {
        for (const old of f.all.filter(x => x.status !== "verified")) await sb.auth.mfa.unenroll({ factorId: old.id });
        const { data, error } = await sb.auth.mfa.enroll({ factorType: "totp" }); if (error) return alert(error.message); fac = data; qr = data.totp.qr_code;
      }
      out.innerHTML = `<h2>Two-step verification</h2>${qr ? `<p class="muted">Scan this with an authenticator app, then enter the 6-digit code.</p><img src="${qr}" alt="QR code for your authenticator app" width="180" height="180">` : `<p class="muted">Enter the 6-digit code from your authenticator app.</p>`}
        <form id="mf" class="compose"><label>Code<input id="mc" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="one-time-code" required></label><button class="btn" style="justify-self:start">Verify</button></form>`;
      $("#mf").onsubmit = async e => {
        e.preventDefault();
        const { data: c, error: e1 } = await sb.auth.mfa.challenge({ factorId: fac.id }); if (e1) return alert(e1.message);
        const { error } = await sb.auth.mfa.verify({ factorId: fac.id, challengeId: c.id, code: $("#mc").value.trim() });
        error ? alert("That code did not work") : dash();
      };
    };
    const dash = async () => {
      login.hidden = true; watch();
      const { data: ok } = await sb.rpc("is_admin");
      if (!ok) { out.innerHTML = `<p class="note">This account is not an admin.</p><button class="btn ghost" data-a="so">Sign out</button>`; out.onclick = e => e.target.closest("[data-a='so']") && leave(); return; }
      const T = ["species", "articles", "community_posts", "comments", "reports"];
      const [n, rep, msg, lg] = await Promise.all([
        Promise.all(T.map(async t => (await sb.from(t).select("*", { count: "exact", head: true })).count ?? 0)),
        sb.from("reports").select("id,post_id,created_at,community_posts(author,body)").order("created_at", { ascending: false }).limit(20),
        sb.from("chat_messages").select("id,author,body,created_at").order("created_at", { ascending: false }).limit(20),
        sb.from("admin_audit_logs").select("action,target,created_at").order("created_at", { ascending: false }).limit(10)]);
      const row = (txt, btns) => `<div class="card" style="grid-template-columns:1fr auto;align-items:center">${txt}<span style="display:flex;gap:8px">${btns}</span></div>`;
      out.innerHTML = `<div class="stats">${T.map((t, i) => `<div class="card"><span class="meta">${t.replace("_", " ")}</span><b>${n[i]}</b></div>`).join("")}</div>
        <h2 style="margin-top:32px">Reported posts</h2><div class="feed">${(rep.data || []).map(r => row(`<p><b>${esc(r.community_posts?.author)}</b>: ${esc((r.community_posts?.body || "").slice(0, 120))}</p>`, `<button class="btn ghost" data-a="rm-post" data-id="${r.post_id}">Remove post</button><button class="btn ghost" data-a="dismiss" data-id="${r.id}">Dismiss</button>`)).join("") || `<p class="muted">No reports</p>`}</div>
        <h2 style="margin-top:32px">Latest chat messages</h2><div class="feed">${(msg.data || []).map(m => row(`<p><b>${esc(m.author)}</b>: ${esc(m.body)}</p>`, `<button class="btn ghost" data-a="rm-msg" data-id="${m.id}">Remove</button>`)).join("") || `<p class="muted">No messages</p>`}</div>
        <h2 style="margin-top:32px">Recent admin actions</h2><div class="feed">${(lg.data || []).map(l => `<p class="meta">${new Date(l.created_at).toLocaleString()} · ${esc(l.action)} · ${esc(l.target)}</p>`).join("") || `<p class="muted">None yet</p>`}</div>
        <p style="margin-top:32px"><button class="btn ghost" data-a="so">Sign out</button></p>`;
      out.onclick = async e => {
        const b = e.target.closest("[data-a]"); if (!b) return; watch();
        if (b.dataset.a === "so") return leave();
        if (!confirm("Are you sure?")) return;
        const table = { "rm-post": "community_posts", dismiss: "reports", "rm-msg": "chat_messages" }[b.dataset.a];
        const { error } = await sb.from(table).delete().eq("id", b.dataset.id);
        if (error) return alert(error.message);
        await log(b.dataset.a, b.dataset.id); dash();
      };
    };
    const gate = async () => {
      const { data: s } = await sb.auth.getSession(), u = s.session?.user;
      if (!u || u.is_anonymous) { login.hidden = false; return; }
      const { data: a } = await sb.auth.mfa.getAuthenticatorAssuranceLevel();
      a.currentLevel === "aal2" ? dash() : mfa();
    };
    login.addEventListener("submit", async e => {
      e.preventDefault();
      const { error } = await sb.auth.signInWithPassword({ email: $("#em").value, password: $("#pw").value });
      error ? alert(error.message || "Sign-in failed") : gate();
    });
    gate();
  }
};

/* ---------- Blacky floating helper (follows you on every page) ---------- */
function explorer() {
  const dock = document.createElement("div");
  dock.className = "blacky-dock";
  const pageMood = { community: "in-love", facts: "curious", culture: "happy", chat: "greeting", encyclopedia: "excited", species: "curious", "species-static": "curious", assistant: "happy", memes: "laughing", games: "excited", terms: "thinking", privacy: "thinking" }[PAGE] || "greeting";
  const Qs = PAGE === "chat"
    ? ["Give me a cat chat topic", "Tell me a cat joke", "Wanna hear a fun fact about cats?", "Show me wild cats"]
    : PAGE === "community"
      ? ["How do I share my cat?", "Tell me a cat joke", "Wanna hear a fun fact about cats?", "Show me wild cats"]
      : ["Show me wild cats", "What is the largest cat?", "Show endangered cats", "Tell me about Persian cats", "Wanna hear a fun fact about cats?", "Tell me a cat joke", "Which cats live in forests?", "Find interesting cat articles"];
  const pageIntro = PAGE === "chat" ? "Need a chat topic? Ask me anything." : "Ask me about any cat.";
  const pageBubbles = {
    chat: ["Say meow!", "Need a chat topic?", "Be kind in the room."],
    community: ["Share a cat!", "Lovely photos!", "Post your cat!"],
    games: ["Let us play!", "Catch a fish?", "Beat your best!"],
    memes: ["Funny cats!", "Meme break!", "Purr-fect."],
    facts: ["Psst, a cat fact?", "Meow!", "Did you know?"],
    encyclopedia: ["Ask about any cat!", "Find a breed?", "Meow!"],
    species: ["Ask about any cat!", "Find a breed?", "Meow!"],
    culture: ["Cats in history!", "Ask me!", "Meow!"]
  };
  const bubbles = pageBubbles[PAGE] || ["Ask me!", "Psst, need a cat fact?", "Ask about any cat."];
  dock.innerHTML = `<div class="blacky-say" id="blacky-say" aria-hidden="true"></div>
    <button class="fab blacky-fab" type="button" aria-label="Open Blacky Explorer" aria-expanded="false" aria-controls="blacky-panel">${blacky(pageMood)}</button>
    <div class="panel" id="blacky-panel" role="dialog" aria-label="Blacky Explorer">
      <div class="panel-head">${blacky(pageMood, "blacky panel-face")}<div><b>Blacky Explorer</b><p class="bubble" id="ex-say" aria-live="polite">${pageIntro}</p></div></div>
      <div class="chips">${Qs.map(q => `<button class="chip" type="button">${q}</button>`).join("")}</div>
      <form class="search" role="search" aria-label="Search cats and ask Blacky"><input type="search" aria-label="Ask Blacky" placeholder="Ask about a cat..."><button class="btn">Go</button></form>
      <p class="meta" id="ex-count" role="status" aria-live="polite"></p>
      <div class="grid" id="er" style="grid-template-columns:1fr"></div>
    </div>`;
  document.body.append(dock);
  const fab = $(".blacky-fab", dock), fabImg = $("img", fab), face = $(".panel-face", dock), panel = $(".panel", dock), say = $("#blacky-say", dock), exSay = $("#ex-say", dock);
  const panelInput = $("input", panel);
  const setOpen = on => {
    panel.classList.toggle("open", on);
    fab.setAttribute("aria-expanded", String(on));
    fab.setAttribute("aria-label", on ? "Close Blacky Explorer" : "Open Blacky Explorer");
    if (on) { if (panelInput) panelInput.focus({ preventScroll: true }); }
    else if (dock.contains(document.activeElement)) fab.focus({ preventScroll: true });
  };
  const bubble = (t) => { say.textContent = t; say.classList.add("on"); clearTimeout(bubble.t); bubble.t = setTimeout(() => say.classList.remove("on"), 2600); };
  fab.onclick = () => { setMood(fabImg, "meowing"); bubble("mrrp!"); setOpen(!panel.classList.contains("open")); setTimeout(() => setMood(fabImg, pageMood), 900); };
  panel.addEventListener("keydown", e => { if (e.key === "Escape") { e.preventDefault(); setOpen(false); } });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && panel.classList.contains("open") && !dock.contains(document.activeElement)) setOpen(false); });
  fab.onpointerenter = () => setMood(fabImg, "greeting");
  fab.onpointerleave = () => setMood(fabImg, pageMood);
  /* lean toward the pointer, like a cat watching the mouse */
  addEventListener("pointermove", e => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const r = fab.getBoundingClientRect(), dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    const mx = Math.max(-1, Math.min(1, dx / 160)), my = Math.max(-1, Math.min(1, dy / 160));
    fabImg.style.transform = `translate(${(mx * 5).toFixed(1)}px,${(my * 4).toFixed(1)}px) rotate(${(mx * 6).toFixed(1)}deg)`;
  }, { passive: true });
  /* Blacky falls asleep after 45 s of no input, then wakes up */
  let sleepT; const wake = () => { clearTimeout(sleepT); if (fabImg && fabImg.dataset.mood === "sleepy") setMood(fabImg, pageMood); sleepT = setTimeout(() => setMood(fabImg, "sleepy"), 45000); };
  ["pointerdown", "keydown", "scroll", "pointermove"].forEach(ev => addEventListener(ev, wake, { passive: true })); wake();
  bubble(bubbles[Math.floor(Math.random() * bubbles.length)]);
  const ask = async q => {
    setMood(face, "thinking"); exSay.textContent = "Blacky is thinking..."; if (!q.trim()) { exSay.textContent = "Type a question first, and I will look it up."; setMood(face, pageMood); const c = $("#ex-count", dock); if (c) c.textContent = ""; return; }
    const all = await getSpecies(), r = classify(q, all);
    await new Promise(res => setTimeout(res, 350));
    setMood(face, r.mood); setMood(fabImg, r.mood);
    exSay.textContent = r.say;
    const er = $("#er", dock), exCount = $("#ex-count", dock);
    er.innerHTML = (r.species.length ? r.species.map(speciesCard).join("") : "") + (r.articles.length ? r.articles.map(articleCard).join("") : "") + (r.link ? `<a class="btn" href="${r.link.href}">${esc(r.link.text)}</a>` : "");
    const found = r.species.length + r.articles.length;
    if (exCount) exCount.textContent = q.trim() ? (found ? `${found} ${found === 1 ? "result" : "results"} for "${q.trim()}"` : `No results for "${q.trim()}"`) : "";
    setTimeout(() => { if (fabImg.dataset.mood === r.mood) setMood(fabImg, pageMood); }, 4000);
  };
  panel.querySelectorAll(".chip").forEach(c => c.onclick = () => ask(c.textContent));
  $("form", panel).onsubmit = e => { e.preventDefault(); const i = $("input", panel); ask(i.value); i.value = ""; };
}

/* ---------- Motion ---------- */
function motion() {
  const calm = (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)")) ? matchMedia("(prefers-reduced-motion: reduce)").matches : false;
  const SEL = ".rv, .card, main section > h2";
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: .1 });
  let n = 0;
  const tag = el => { if (el.dataset.rv) return; el.dataset.rv = 1; el.classList.add("rv"); if (!el.style.getPropertyValue("--i")) el.style.setProperty("--i", n++ % 6); io.observe(el); };
  const scan = root => { if (root.matches?.(SEL)) tag(root); root.querySelectorAll?.(SEL).forEach(tag); };
  scan(document);
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(x => x.nodeType === 1 && scan(x)))).observe(document.body, { childList: true, subtree: true });

  const h1 = $(".hero h1");
  if (h1) h1.innerHTML = h1.textContent.trim().split(" ").map((w, i) => `<span style="--w:${i}">${esc(w)}</span>`).join(" ");

  /* cat sounds on buttons with data-meow (off by default, tiny WebAudio chirp) */
  const meow = (freq = 520) => {
    if (calm || !window.AudioContext) return;
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime;
      o.type = "sine"; o.frequency.setValueAtTime(freq, t); o.frequency.exponentialRampToValueAtTime(freq * 1.5, t + .09); o.frequency.exponentialRampToValueAtTime(freq * .9, t + .22);
      g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.06, t + .03); g.gain.exponentialRampToValueAtTime(.0001, t + .25);
      o.connect(g).connect(ac.destination); o.start(t); o.stop(t + .26);
    } catch (e) { }
  };
  document.addEventListener("click", e => {
    if (e.target.closest(".blacky-fab, .hero-blacky, [data-meow]")) meow(520);
    if (e.target.closest("[data-meow]")) {
      const face = $("#fact-face"); if (face) { setMood(face, "greeting"); setTimeout(() => setMood(face, "curious"), 1600); }
      toast("Meow! Blacky says hi.");
    }
  }, { passive: true });

  const bar = document.createElement("div"); bar.id = "bar"; document.body.append(bar);
  let tick = 0;
  addEventListener("scroll", () => { if (tick) return; tick = requestAnimationFrame(() => { tick = 0; const m = document.documentElement.scrollHeight - innerHeight; bar.style.transform = `scaleX(${m > 0 ? scrollY / m : 0})`; }); }, { passive: true });

  const hero = $(".hero-blacky");
  if (hero) {
    const st = hero.closest(".stage") || hero.parentElement;
    if (calm) return;
    st.addEventListener("pointerenter", () => setMood(hero, "excited"));
    st.addEventListener("pointerleave", () => setMood(hero, "happy"));
    st.addEventListener("click", () => { setMood(hero, "meowing"); hero.classList.remove("hop"); void hero.offsetWidth; hero.classList.add("hop"); clearTimeout(motion.t); motion.t = setTimeout(() => setMood(hero, "happy"), 1200); });
  }
}

if (PAGE !== '' && PAGE !== undefined) shell();
if (!PAGE.startsWith("admin") && PAGE !== "assistant") explorer();
document.querySelectorAll(".search").forEach(enhanceSearch);
motion();
intro();
farewell();
(pages[PAGE] || (() => { }))();
