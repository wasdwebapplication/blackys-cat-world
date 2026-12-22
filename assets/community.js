/* Community page logic: one composer for cat moments and stories, feed, replies,
   likes, sample photos, post progress and community articles. */
(function () {
  'use strict';
  const CFG = window.BCW_CFG || { url: "", key: "" };
  const sb = window.BCW_SB || (window.BCW_SB = CFG.url && window.supabase ? supabase.createClient(CFG.url, CFG.key) : null);
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const LS = (k, v) => v === undefined ? JSON.parse(localStorage.getItem("bcw_" + k) || "[]") : localStorage.setItem("bcw_" + k, JSON.stringify(v));
  const mut = (k, fn) => { const a = LS(k); fn(a); LS(k, a); };
  const safe = u => /^(https:\/\/|data:image\/|\.\.\/assets\/images\/)/.test(u || "") ? u : "";
  const now = () => new Date().toISOString();
  const MOODS = ["in-love", "happy", "excited", "curious", "thinking", "surprised", "laughing", "sad", "confused"];
  let me = localStorage.bcw_uid || (localStorage.bcw_uid = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random());
  let sayTimer = 0;

  const say = (mood, text) => {
    const img = $("comm-blacky-img"), note = $("comm-blacky-note");
    if (!img || !note) return;
    const m = MOODS.includes(mood) ? mood : "in-love";
    img.src = `../assets/blacky/${m}.png`;
    note.textContent = `"${text}"`;
    clearTimeout(sayTimer);
    sayTimer = setTimeout(() => { img.src = "../assets/blacky/in-love.png"; }, 5000);
  };

  const ready = (async () => {
    if (!sb) return;
    try {
      const { data } = await sb.auth.getSession();
      if (!data.session) {
        const { error } = await sb.auth.signInAnonymously();
        if (error) say("sad", error.message || "Could not join the community right now.");
      }
      const u = (await sb.auth.getUser()).data.user;
      if (u) me = u.id;
    } catch (err) {
      /* Demo mode still works from browser storage. */
    }
  })();

  const ago = d => {
    const s = (Date.now() - new Date(d)) / 1000;
    if (s < 60) return "Just now";
    if (s < 3600) return `${Math.floor(s / 60)} min ago`;
    if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
    return new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  };

  const askName = () => localStorage.bcw_name ? Promise.resolve(localStorage.bcw_name) : new Promise(res => {
    const d = document.createElement("dialog");
    d.innerHTML = `<form method="dialog"><h3>Choose a display name</h3><label>Display name<input type="text" name="n" maxlength="24" required autocomplete="nickname"></label><button class="btn" type="submit">Continue</button></form>`;
    document.body.append(d);
    d.showModal();
    d.addEventListener("close", () => {
      const n = (d.querySelector("input").value || "").trim().slice(0, 24) || "Cat lover";
      localStorage.bcw_name = n; d.remove(); res(n);
    });
  });

  /* Only visitor posts are shown. No starter or bot articles. */
  const api = {
    async posts() {
      if (!sb) return LS("posts");
      try {
        const { data, error } = await sb.from("community_posts").select("*, comments(*), likes(count)").order("created_at", { ascending: false }).limit(50)
          .order("created_at", { foreignTable: "comments" }).limit(20, { foreignTable: "comments" });
        if (error) throw new Error(error.message || "Could not load community posts.");
        const rows = data || [], ids = rows.map(p => p.id);
        const { data: mine } = ids.length ? await sb.from("likes").select("post_id").eq("user_id", me).in("post_id", ids) : { data: [] };
        const liked = new Set((mine || []).map(l => l.post_id));
        return rows.map(p => ({ ...p, liked: liked.has(p.id), likes: p.likes?.[0]?.count ?? 0, comments: (p.comments || []).sort((a, b) => a.created_at < b.created_at ? -1 : 1) }));
      } catch (err) {
        const m = String(err?.message || "");
        throw new Error(/fetch|network|load failed/i.test(m) ? "Please check your connection and try again." : (m || "Could not load community posts."));
      }
    },
    async addPost(p) {
      if (sb) { const { error } = await sb.from("community_posts").insert(p); if (error) throw error; }
      else mut("posts", a => a.unshift({ ...p, id: crypto.randomUUID(), user_id: me, created_at: now(), likes: [], comments: [] }));
    },
    async like(p) {
      if (sb) {
        const { error } = await (p.liked ? sb.from("likes").delete().match({ post_id: p.id, user_id: me }) : sb.from("likes").insert({ post_id: p.id }));
        if (error) say("sad", error.message);
      } else {
        mut("posts", a => { const x = a.find(q => q.id === p.id); if (!x) return; const on = x.likes.includes(me); x.likes = on ? x.likes.filter(u => u !== me) : [...x.likes, me]; });
      }
    },
    async comment(p, c) {
      if (sb) { const { error } = await sb.from("comments").insert({ post_id: p.id, ...c }); if (error) throw error; }
      else mut("posts", a => { const x = a.find(q => q.id === p.id); if (x) x.comments.push({ ...c, id: crypto.randomUUID(), user_id: me, created_at: now() }); });
    },
    async remove(table, key, id) {
      if (sb) { const { error } = await sb.from(table).delete().eq("id", id); if (error) throw new Error(error.message || "Could not delete this item."); }
      else mut(key, a => { const i = a.findIndex(q => q.id === id); if (i > -1) a.splice(i, 1); });
    },
    async report(p) {
      if (sb) {
        const { error } = await sb.from("reports").insert({ post_id: p.id, reason: "inappropriate" });
        if (error) throw new Error(error.code === "23505" ? "You already reported this post." : (error.message || "Could not send the report."));
      } else mut("reports", a => a.push({ post_id: p.id }));
    },
    async upload(file) {
      if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 2097152) throw new Error("Choose a JPEG, PNG or WebP image under 2 MB");
      const h = new Uint8Array(await file.slice(0, 12).arrayBuffer()), s = String.fromCharCode(...h);
      if (!((h[0] === 255 && h[1] === 216) || s.startsWith("\x89PNG") || (s.startsWith("RIFF") && s.slice(8, 12) === "WEBP"))) throw new Error("That file is not a real image");
      const bmp = await createImageBitmap(file), k = Math.min(1, 1280 / Math.max(bmp.width, bmp.height));
      const c = document.createElement("canvas"); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
      const blob = await new Promise(r => c.toBlob(r, "image/webp", .82));
      if (sb) {
        const path = `${me}/${crypto.randomUUID()}.webp`;
        const { error } = await sb.storage.from("cat-photos").upload(path, blob, { contentType: blob.type });
        if (error) throw error;
        return sb.storage.from("cat-photos").getPublicUrl(path).data.publicUrl;
      }
      return new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
    }
  };

  let POSTS = [], last = 0, readPost = null;
  let sample = null, busy = false;

  function switchTab(tab) {
    const f = tab === "feed";
    $("feed-panel").hidden = !f;
    $("articles").hidden = f;
    $("tab-btn-feed").className = f ? "tab-btn on" : "tab-btn";
    $("tab-btn-articles").className = f ? "tab-btn" : "tab-btn on";
    $("tab-btn-feed").setAttribute("aria-selected", String(f));
    $("tab-btn-articles").setAttribute("aria-selected", String(!f));
    try { history.replaceState(null, "", f ? location.pathname : "#articles"); } catch (e) { }
  }

  function renderPosts() {
    const feed = $("posts-feed");
    feed.innerHTML = POSTS.length ? POSTS.map(p => {
      const on = !!p.liked;
      const comments = p.comments || [];
      return `<article class="card post-card">
        <header class="post-head">
          <div><p class="post-author">${esc(p.author)}</p><p class="post-time">${esc(ago(p.created_at))}</p></div>
          <div class="post-actions">
            ${p.user_id === me ? `<button type="button" data-act="del" data-id="${esc(p.id)}">Delete</button>` : ""}
            <button type="button" data-act="report" data-id="${esc(p.id)}">Report</button>
          </div>
        </header>
        ${p.image_url && safe(p.image_url) ? `<img src="${esc(safe(p.image_url))}" alt="Cat photo by ${esc(p.author)}" loading="lazy" class="post-image">` : ""}
        <div class="post-content">
          <p class="post-body">${esc(p.body)}</p>
          <div class="post-bar">
            <button type="button" class="like-btn" data-act="like" data-id="${esc(p.id)}" aria-pressed="${on}">♥ <span>${p.likes || 0}</span></button>
            <span class="comment-count">Replies <span>${comments.length}</span></span>
          </div>
          ${comments.length ? `<div class="post-comments">${comments.map(c => `<p><strong>${esc(c.author)}:</strong> ${esc(c.body)}</p>`).join("")}</div>` : ""}
          <form class="cform" data-id="${esc(p.id)}">
            <input name="t" required maxlength="500" aria-label="Add a comment" placeholder="Add a comment">
            <button type="submit">Reply</button>
          </form>
        </div>
      </article>`;
    }).join("") : `<p class="empty-note">No posts yet. Share the first cat moment.</p>`;
  }

  const articleTitle = p => {
    const first = String(p.body || "").split("\n")[0].trim();
    return first ? (first.length > 72 ? first.slice(0, 72) + "…" : first) : "A cat moment";
  };

  function renderArticles() {
    const grid = $("articles-grid");
    if (!grid) return;
    grid.innerHTML = POSTS.length ? POSTS.map(p => {
      const on = !!p.liked, com = (p.comments || []).length;
      return `<article class="card article-card">
      <div>
        ${p.image_url && safe(p.image_url) ? `<img src="${esc(safe(p.image_url))}" alt="Cat photo by ${esc(p.author)}" loading="lazy">` : ""}
        <div class="article-body">
          <span class="article-cat">${p.image_url ? "Cat photo" : "Cat story"}</span>
          <h3>${esc(articleTitle(p))}</h3>
          <p>${esc(String(p.body || "").replace(/\s+/g, " ").slice(0, 140))}${String(p.body || "").length > 140 ? "…" : ""}</p>
        </div>
      </div>
      <footer class="article-foot">
        <span class="article-author">By ${esc(p.author)} · ${esc(ago(p.created_at))}</span>
        <span class="article-acts">
          <button type="button" class="like-btn" data-act="alike" data-id="${esc(p.id)}" aria-pressed="${on}">♥ <span>${p.likes || 0}</span></button>
          <button type="button" class="read-btn" data-act="read" data-id="${esc(p.id)}">Read &amp; reply${com ? ` (${com})` : ""}</button>
        </span>
      </footer>
    </article>`;
    }).join("") : `<p class="empty-note">No community articles yet. Share the first cat photo or story in the “Share &amp; photo feed” tab.</p>`;
  }

  async function load() {
    const feed = $("posts-feed"), grid = $("articles-grid");
    if (feed && feed.querySelector('[data-act="retry"]')) feed.innerHTML = `<p class="empty-note" role="status">Loading posts...</p>`;
    await ready;
    try {
      POSTS = await api.posts();
      if (!sb) POSTS = POSTS.map(p => ({ ...p, liked: (p.likes || []).includes(me), likes: (p.likes || []).length }));
      renderPosts();
      renderArticles();
    } catch (err) {
      if (feed) feed.innerHTML = `<div class="empty-note" role="alert"><p>Could not load community posts right now. ${esc(err.message || "Please try again.")}</p><p style="margin-top:10px"><button type="button" class="btn ghost sm" data-act="retry">Try again</button></p></div>`;
      if (grid) grid.innerHTML = `<div class="empty-note" role="alert"><p>Could not load community articles right now.</p><p style="margin-top:10px"><button type="button" class="btn ghost sm" data-act="retry">Try again</button></p></div>`;
    }
  }

  /* ---------- Composer: photo choice, preview and post progress ---------- */
  const fileInput = $("post-photo"), previewWrap = $("post-preview-wrap"), preview = $("post-preview");
  const progress = $("post-progress"), bar = $("post-progress-bar"), submitBtn = $("post-submit"), submitLabel = $("post-submit-label"), postMsg = $("post-msg");

  function clearPreview() {
    sample = null;
    document.querySelectorAll(".sample-pick").forEach(b => b.classList.remove("on"));
    if (fileInput) fileInput.value = "";
    if (previewWrap) previewWrap.hidden = true;
    if (preview) preview.removeAttribute("src");
  }
  function showPreview(src, alt) {
    if (!previewWrap || !preview) return;
    preview.src = src; preview.alt = alt || "Selected cat photo";
    previewWrap.hidden = false;
  }
  async function sampleFile(pick) {
    let res;
    try { res = await fetch(new URL(pick.src, location.href)); }
    catch (err) { throw new Error("Could not load the sample photo. Check your connection and try again."); }
    if (!res.ok) throw new Error("Could not load the sample photo. Please try again.");
    const blob = await res.blob();
    const ext = ((new URL(pick.src, location.href).pathname.match(/\.([a-z0-9]+)$/i) || [])[1] || "jpg").toLowerCase();
    const type = /^image\/(jpeg|png|webp)$/i.test(blob.type) ? blob.type.toLowerCase() : ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
    return new File([blob], `sample.${ext}`, { type });
  }
  function setProgress(pct, label) {
    if (progress && bar) {
      progress.hidden = pct <= 0;
      bar.style.width = Math.max(0, Math.min(100, pct)) + "%";
      progress.setAttribute("aria-valuenow", String(pct));
    }
    if (submitLabel) submitLabel.textContent = label || "Post to community";
  }

  if (fileInput) fileInput.addEventListener("change", () => {
    const file = fileInput.files[0];
    document.querySelectorAll(".sample-pick").forEach(b => b.classList.remove("on"));
    sample = null;
    if (file) showPreview(URL.createObjectURL(file), file.name);
    else if (previewWrap) previewWrap.hidden = true;
  });
  document.querySelectorAll(".sample-pick").forEach(btn => btn.addEventListener("click", () => {
    const on = btn.classList.contains("on");
    if (fileInput) fileInput.value = "";
    document.querySelectorAll(".sample-pick").forEach(b => b.classList.remove("on"));
    if (on) { clearPreview(); return; }
    sample = { src: btn.dataset.src, alt: btn.dataset.alt || "Sample cat photo" };
    btn.classList.add("on");
    showPreview(sample.src, sample.alt);
  }));
  const previewClear = $("post-preview-clear");
  if (previewClear) previewClear.addEventListener("click", clearPreview);

  $("posts-feed").addEventListener("click", async e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    if (b.dataset.act === "retry") { load(); return; }
    const p = POSTS.find(x => x.id === b.dataset.id); if (!p) return;
    try {
      if (b.dataset.act === "like") await api.like(p);
      if (b.dataset.act === "report") { await api.report(p); say("thinking", "Thanks for looking out. Report logged for moderator review."); return; }
      if (b.dataset.act === "del" && confirm("Delete this post?")) await api.remove("community_posts", "posts", p.id);
      await load();
    } catch (err) { say("sad", err.message || "Something went wrong. Try again."); }
  });

  $("posts-feed").addEventListener("submit", async e => {
    e.preventDefault();
    const f = e.target, p = POSTS.find(x => x.id === f.dataset.id); if (!p) return;
    try { await api.comment(p, { author: await askName(), body: f.t.value.trim() }); await load(); }
    catch (err) { say("sad", err.message || "Could not add the reply."); }
  });

  $("post-form").addEventListener("submit", async e => {
    e.preventDefault();
    if (busy) return;
    busy = true;
    if (submitBtn) submitBtn.disabled = true;
    if (postMsg) postMsg.textContent = "";
    try {
      const author = $("post-author").value.trim().slice(0, 24);
      const body = $("post-caption").value.trim();
      if (!author) throw new Error("Add your display name first.");
      if (!body) throw new Error("Write a caption or a short story first.");
      setProgress(8, "Preparing post… 10%");
      await ready;
      if (Date.now() - last < 8000) throw new Error("Please wait a few seconds between posts.");
      localStorage.bcw_name = author;
      const file = fileInput && fileInput.files[0];
      let image_url = null;
      if (file) {
        setProgress(22, "Checking photo… 25%");
        await new Promise(r => setTimeout(r, 180));
        setProgress(42, "Uploading photo… 45%");
        image_url = await api.upload(file);
        setProgress(72, "Publishing post… 80%");
      } else if (sample) {
        setProgress(35, "Checking sample photo… 40%");
        const picked = await sampleFile(sample);
        setProgress(52, "Uploading photo… 55%");
        image_url = await api.upload(picked);
        setProgress(72, "Publishing post… 80%");
      } else {
        setProgress(45, "Writing your moment… 50%");
        await new Promise(r => setTimeout(r, 180));
        setProgress(72, "Publishing post… 80%");
      }
      await new Promise(r => setTimeout(r, 220));
      await api.addPost({ author, body, image_url });
      setProgress(100, "Posted! 100%");
      last = Date.now();
      e.target.reset();
      $("post-author").value = author;
      clearPreview();
      say("excited", "Yay! Your post is now live in the community feed.");
      await load();
      await new Promise(r => setTimeout(r, 900));
      setProgress(0, "");
    } catch (err) {
      setProgress(0, "");
      if (postMsg) postMsg.textContent = err.message || "Something went wrong. Please try again.";
      say("sad", err.message || "Something went wrong, please try again");
    }
    busy = false;
    if (submitBtn) submitBtn.disabled = false;
  });

  $("articles-grid").addEventListener("click", async e => {
    const b = e.target.closest("[data-act]"); if (!b) return;
    if (b.dataset.act === "retry") { load(); return; }
    const p = POSTS.find(x => x.id === b.dataset.id); if (!p) return;
    try {
      if (b.dataset.act === "alike") { await api.like(p); await load(); }
      if (b.dataset.act === "read") openRead(p, b);
    } catch (err) { say("sad", err.message || "Something went wrong. Try again."); }
  });

  let readOpener = null;
  function fillRead(p) {
    if (!p) return;
    const cat = $("read-cat"), title = $("read-title"), meta = $("read-meta"), body = $("read-body"), img = $("read-img");
    if (cat) cat.textContent = p.image_url ? "Community photo" : "Community story";
    if (title) title.textContent = articleTitle(p);
    if (meta) meta.textContent = `By ${p.author} · ${ago(p.created_at)}`;
    if (body) body.textContent = p.body;
    if (img) {
      if (p.image_url && safe(p.image_url)) { img.src = p.image_url; img.alt = `Cat photo by ${p.author}`; img.hidden = false; }
      else { img.hidden = true; img.removeAttribute("src"); }
    }
    const like = $("read-like");
    if (like) {
      const n = p.likes || 0;
      like.setAttribute("aria-pressed", String(!!p.liked));
      like.innerHTML = `♥ <span>${n}</span> ${n === 1 ? "like" : "likes"}`;
    }
    const list = p.comments || [];
    const cs = $("read-comments");
    if (cs) cs.innerHTML = list.length ? list.map(c => `<p><strong>${esc(c.author)}:</strong> ${esc(c.body)}</p>`).join("") : `<p class="meta">No replies yet. Write the first one.</p>`;
    const rc = $("read-reply-count");
    if (rc) rc.textContent = list.length ? `${list.length} ${list.length === 1 ? "reply" : "replies"}` : "";
  }
  function openRead(p, opener) {
    const m = $("read-modal");
    readPost = p;
    readOpener = opener || document.activeElement;
    fillRead(p);
    m.hidden = false;
    $("read-close").focus();
  }
  function closeRead() {
    const m = $("read-modal");
    if (m.hidden) return;
    m.hidden = true;
    const back = readOpener && document.contains(readOpener) ? readOpener : $("tab-btn-articles");
    if (back) back.focus({ preventScroll: true });
  }

  const readLike = $("read-like");
  if (readLike) readLike.addEventListener("click", async () => {
    if (!readPost) return;
    try { await api.like(readPost); await load(); readPost = POSTS.find(x => x.id === readPost.id) || readPost; fillRead(readPost); }
    catch (err) { say("sad", err.message || "Could not save your like."); }
  });
  const readForm = $("read-form");
  if (readForm) readForm.addEventListener("submit", async e => {
    e.preventDefault();
    if (!readPost) return;
    const input = $("read-reply"), v = (input?.value || "").trim();
    if (!v) return;
    try {
      await api.comment(readPost, { author: await askName(), body: v });
      if (input) input.value = "";
      await load();
      readPost = POSTS.find(x => x.id === readPost.id) || readPost;
      fillRead(readPost);
    } catch (err) { say("sad", err.message || "Could not add the reply."); }
  });
  $("read-close").addEventListener("click", closeRead);
  $("read-modal").addEventListener("click", e => { if (e.target === e.currentTarget) closeRead(); });
  addEventListener("keydown", e => {
    const m = $("read-modal");
    if (m.hidden) return;
    if (e.key === "Escape") { e.preventDefault(); closeRead(); return; }
    if (e.key !== "Tab") return;
    const f = [...m.querySelectorAll('a[href],button:not([disabled]),input:not([disabled]),textarea:not([disabled]),select:not([disabled]),[tabindex]:not([tabindex="-1"])')].filter(el => !el.hidden && el.offsetParent !== null);
    if (!f.length) { e.preventDefault(); return; }
    const first = f[0], last = f[f.length - 1];
    if (e.shiftKey && (document.activeElement === first || !m.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  });

  const authorInput = $("post-author");
  if (authorInput) authorInput.value = localStorage.bcw_name || "";
  const hint = $("hint");
  if (!sb && hint) hint.textContent += " · Demo mode: posts are saved in this browser only";
  if (location.hash === "#articles") switchTab("articles");
  load();

  document.addEventListener("click", e => {
    const t = e.target.closest("[data-tab]");
    if (t) { e.preventDefault(); switchTab(t.dataset.tab); return; }
    const c = e.target.closest("[data-close]");
    if (c) { const el = $(c.dataset.close); if (el) el.hidden = true; }
  });
})();
