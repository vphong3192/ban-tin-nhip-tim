/* Bản tin Rối loạn nhịp & Tim mạch — trang tĩnh, không cần build.
   Thêm số mới: đặt file issues/YYYY-MM-DD.md và thêm một mục vào issues/index.json. */
(function () {
  "use strict";
  var view = document.getElementById("view");
  var qBox = document.getElementById("q");
  var qClear = document.getElementById("qClear");
  var topicsBox = document.getElementById("topics");
  var filterBanner = document.getElementById("filterBanner");
  var topBtn = document.getElementById("topBtn");
  var drawerOv = document.getElementById("drawerOv");

  var FONT_STEPS = [13, 14, 15, 16, 18];
  var curTheme = "light";
  var curFont = 15;
  var issues = [];          // từ index.json, mới nhất trước
  var cache = {};           // id -> parsed issue
  var activeTag = "";
  var currentIssueId = "";
  var topicCounts = {};

  /* ---------- tiện ích ---------- */
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
  }
  function norm(s) {
    return String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d");
  }
  function inline(text) {
    var s = esc(text);
    s = s.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
    s = s.replace(/(^|[\s(])\*(?!\s)(.+?)\*(?=[\s).,;:]|$)/g, "$1<em>$2</em>");
    s = s.replace(/https?:\/\/[^\s<]+/g, function (u) {
      var tail = "";
      while (/[).,;:]$/.test(u)) { tail = u.slice(-1) + tail; u = u.slice(0, -1); }
      return '<a href="' + u + '" target="_blank" rel="noopener">' + u.replace(/^https?:\/\//, "") + "</a>" + tail;
    });
    s = s.replace(/\bPMID (\d{5,9})\b/g, '<a href="https://pubmed.ncbi.nlm.nih.gov/$1/" target="_blank" rel="noopener">PMID $1</a>');
    return s;
  }
  function linkButtons(text) {
    var out = [];
    var urls = text.match(/https?:\/\/[^\s)]+/g) || [];
    urls.forEach(function (u) {
      u = u.replace(/[.,;:]+$/, "");
      var label = /doi\.org/.test(u) ? "DOI" : u.replace(/^https?:\/\/(www\.)?/, "").split("/")[0];
      out.push('<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(label) + " ↗</a>");
    });
    (text.match(/PMID (\d{5,9})/g) || []).forEach(function (p) {
      var n = p.replace("PMID ", "");
      out.push('<a href="https://pubmed.ncbi.nlm.nih.gov/' + n + '/" target="_blank" rel="noopener">PubMed ↗</a>');
    });
    return out.join("");
  }
  function fmtDate(iso) {
    var p = String(iso || "").split("-");
    return p.length === 3 ? (p[2] + "/" + p[1] + "/" + p[0]) : iso;
  }
  function sectionTone(title) {
    var t = norm(title || "");
    if (/dang chu y/.test(t)) return "sec-hl";
    if (/roi loan nhip|dien sinh ly|ep\b/.test(t)) return "sec-ep";
    if (/tim mach chung/.test(t)) return "sec-cardio";
    if (/guideline|phe duyet|hoi nghi/.test(t)) return "sec-guide";
    if (/dang doc them|binh luan|tranh luan/.test(t)) return "sec-more";
    return "sec-ep";
  }

  /* ---------- giao diện Sáng / Tối, cỡ chữ & menu ---------- */
  function getStore(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function setStore(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  function markIssueRead(id) {
    if (!id) return;
    var prev = getStore("btnt_last_read_id") || "";
    if (String(id) > prev) setStore("btnt_last_read_id", String(id));
  }

  function applyTheme(t, persist) {
    curTheme = t === "dark" ? "dark" : "light";
    if (curTheme === "dark") document.documentElement.dataset.theme = "dark";
    else delete document.documentElement.dataset.theme;
    var tc = document.querySelector('meta[name="theme-color"]');
    if (tc) tc.setAttribute("content", curTheme === "dark" ? "#141920" : "#f6f8fa");
    var btn = document.getElementById("themeBtn");
    if (btn) btn.textContent = curTheme === "dark" ? "☀️ Giao diện Sáng" : "🌙 Giao diện Tối";
    var qb = document.getElementById("quickThemeBtn");
    if (qb) {
      qb.textContent = curTheme === "dark" ? "☀️" : "🌙";
      qb.title = curTheme === "dark" ? "Chuyển sang giao diện Sáng" : "Chuyển sang giao diện Tối";
    }
    if (persist) setStore("btnt_theme", curTheme);
  }
  function applyFont(px, persist) {
    var idx = FONT_STEPS.indexOf(Number(px));
    curFont = idx >= 0 ? FONT_STEPS[idx] : 15;
    document.documentElement.style.setProperty("--base-fs", curFont + "px");
    var dec = document.getElementById("fontDec");
    var inc = document.getElementById("fontInc");
    var val = document.getElementById("fontVal");
    if (dec) dec.disabled = curFont <= FONT_STEPS[0];
    if (inc) inc.disabled = curFont >= FONT_STEPS[FONT_STEPS.length - 1];
    if (val) val.textContent = curFont + "px";
    if (persist) setStore("btnt_font", String(curFont));
  }
  function stepFont(dir) {
    var i = FONT_STEPS.indexOf(curFont);
    var next = FONT_STEPS[Math.max(0, Math.min(FONT_STEPS.length - 1, (i < 0 ? 2 : i) + dir))];
    if (next !== curFont) applyFont(next, true);
  }
  function openDrawer() { if (drawerOv) drawerOv.classList.add("show"); }
  function closeDrawer() { if (drawerOv) drawerOv.classList.remove("show"); }

  /* ---------- đọc markdown của một số ---------- */
  function parse(md) {
    var doc = { intro: [], sections: [] };
    var sec = null, art = null;
    md.replace(/\r/g, "").split("\n").forEach(function (raw) {
      var line = raw.trim();
      if (!line) return;
      var m;
      if ((m = line.match(/^##\s+(.+)$/)) && !/^###/.test(line)) {
        sec = { title: m[1], articles: [], bullets: [], paras: [] };
        doc.sections.push(sec); art = null; return;
      }
      if ((m = line.match(/^###\s+(.+)$/))) {
        if (!sec) { sec = { title: "", articles: [], bullets: [], paras: [] }; doc.sections.push(sec); }
        art = { vi: m[1].replace(/^\d+\.\s*/, ""), orig: "", meta: "", tags: [], bullets: [] };
        sec.articles.push(art); return;
      }
      if (!sec) { doc.intro.push(line); return; }
      var bullet = line.match(/^[-*]\s+(.+)$/);
      if (art) {
        if (bullet) { art.bullets.push(bullet[1]); return; }
        if ((m = line.match(/^Chủ đề:\s*(.+)$/i))) {
          art.tags = m[1].split(/[,;]/).map(function (t) { return t.trim(); }).filter(Boolean); return;
        }
        if (!art.orig && /^\*[^*].*\*$/.test(line)) { art.orig = line.slice(1, -1); return; }
        art.meta += (art.meta ? " " : "") + line; return;
      }
      if (bullet) sec.bullets.push(bullet[1]); else sec.paras.push(line);
    });
    return doc;
  }

  function getJSON(url) {
    return fetch(url, { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(url); return r.json(); });
  }
  function loadIssue(meta) {
    if (cache[meta.id]) return Promise.resolve(cache[meta.id]);
    return fetch("issues/" + meta.file, { cache: "no-cache" })
      .then(function (r) { if (!r.ok) throw new Error(meta.file); return r.text(); })
      .then(function (t) { var d = parse(t); d.meta = meta; cache[meta.id] = d; return d; });
  }
  function loadAll() { return Promise.all(issues.map(loadIssue)); }

  /* ---------- thanh báo lọc ---------- */
  function renderFilterBanner(count) {
    if (!filterBanner) return;
    var q = qBox.value.trim();
    if (!q && !activeTag) {
      filterBanner.hidden = true;
      filterBanner.innerHTML = "";
      return;
    }
    var pills = [];
    if (q) pills.push('<span class="fb-pill">“' + esc(q) + "”</span>");
    if (activeTag) pills.push('<span class="fb-pill">' + esc(activeTag) + "</span>");
    var cntTxt = typeof count === "number" ? '<span class="fb-cnt">' + count + " kết quả</span>" : "";
    filterBanner.innerHTML =
      '<div class="fbanner-inner">' +
        '<div class="fb-pills"><span class="fb-lbl">Đang lọc:</span>' + pills.join("") + cntTxt + "</div>" +
        '<button type="button" class="fb-clear" id="bannerClear">✕ Xoá lọc</button>' +
      "</div>";
    filterBanner.hidden = false;
    var bc = document.getElementById("bannerClear");
    if (bc) bc.addEventListener("click", clearFilters);
  }
  function syncClearBtn() {
    if (qClear) qClear.hidden = !qBox.value;
  }

  /* ---------- hiển thị ---------- */
  function renderArticle(a, n, issueId, extraHead, toneCls) {
    var h = '<article class="item ' + (toneCls || "sec-ep") + '" id="' + issueId + "-a" + n + '">';
    if (extraHead) h += extraHead;
    h += '<div class="art-head"><span class="art-num">' + n + "</span><h3>" + inline(a.vi) + "</h3></div>";
    if (a.orig) h += '<p class="orig">' + inline(a.orig) + "</p>";
    if (a.meta) h += '<p class="meta">' + inline(a.meta) + "</p>";
    if (a.tags.length) {
      h += '<div class="tags">' + a.tags.map(function (t) {
        return '<button type="button" class="tag' + (t === activeTag ? " on" : "") + '" data-tag="' + esc(t) + '">' + esc(t) + "</button>";
      }).join("") + "</div>";
    }
    var links = "";
    if (a.bullets.length) {
      h += "<ul>";
      a.bullets.forEach(function (b) {
        if (/^\*\*Link:?\*\*/i.test(b)) { links = linkButtons(b); return; }
        var cls = /^\*\*Ý nghĩa/i.test(b) ? ' class="key"' : "";
        h += "<li" + cls + ">" + inline(b) + "</li>";
      });
      h += "</ul>";
    }
    if (links) h += '<div class="links">' + links + "</div>";
    return h + "</article>";
  }

  function renderIssue(d, focus) {
    currentIssueId = d.meta.id;
    markIssueRead(d.meta.id);
    renderFilterBanner();
    var i = issues.findIndex(function (x) { return x.id === d.meta.id; });
    var newer = issues[i - 1], older = issues[i + 1];
    var totalArticles = 0;
    var toc = [];
    d.sections.forEach(function (s) {
      s.articles.forEach(function (a) { totalArticles++; toc.push([totalArticles, a.vi]); });
    });

    var h = '<section class="issue-head">';
    h += '<div class="kicker-row">' +
      (i === 0 ? '<span class="badge-new">Số mới nhất</span>' : "") +
      '<span class="badge-meta">Ra ngày ' + esc(fmtDate(d.meta.published || d.meta.id)) + "</span>" +
      (totalArticles ? '<span class="badge-meta">' + totalArticles + " bài</span>" : "") +
      "</div>";
    h += "<h1>Tuần " + esc(d.meta.week) + "</h1>";
    d.intro.forEach(function (p) { h += '<p class="intro">' + inline(p) + "</p>"; });
    if (older || newer) {
      h += '<div class="pager"><span>' +
        (older ? '<a class="pager-btn" href="#' + esc(older.id) + '">← Số trước (' + esc(older.week) + ")</a>" : "") +
        "</span><span>" +
        (newer ? '<a class="pager-btn" href="#' + esc(newer.id) + '">Số sau (' + esc(newer.week) + ") →</a>" : "") +
        "</span></div>";
    }
    h += "</section>";

    if (toc.length) {
      h += '<details class="toc" open><summary><span class="toc-sum-l"><span class="sec-k">Mục lục số này</span>' +
        '<span class="sec-cnt">' + toc.length + ' bài</span></span><span class="toc-chev" aria-hidden="true">▾</span></summary><ol>' +
        toc.map(function (t) {
          return '<li><a href="#' + esc(d.meta.id) + "-a" + t[0] + '">' + inline(t[1]) + "</a></li>";
        }).join("") + "</ol></details>";
    }

    var n = 0;
    d.sections.forEach(function (s) {
      var tone = sectionTone(s.title);
      var cnt = s.articles.length || s.bullets.length;
      if (s.title) {
        h += '<h2 class="sec ' + tone + '"><span class="sec-l"><span class="sec-dot"></span>' + inline(s.title) + "</span>" +
          (cnt ? '<span class="sec-cnt">' + cnt + "</span>" : "") + "</h2>";
      }
      var hl = /đáng chú ý nhất/i.test(s.title);
      s.paras.forEach(function (p) {
        h += hl ? '<div class="highlight-card">' + inline(p) + "</div>" : "<p>" + inline(p) + "</p>";
      });
      if (s.bullets.length) {
        h += '<div class="plain-card ' + tone + '"><ul>' +
          s.bullets.map(function (b) { return "<li>" + inline(b) + "</li>"; }).join("") +
          "</ul></div>";
      }
      s.articles.forEach(function (a) { n++; h += renderArticle(a, n, d.meta.id, "", tone); });
    });

    view.innerHTML = h;
    document.title = "Tuần " + d.meta.week + " · Bản tin Rối loạn nhịp & Tim mạch";
    if (focus) {
      var el = document.getElementById(d.meta.id + "-" + focus);
      if (el) setTimeout(function () { el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 30);
    } else {
      window.scrollTo(0, 0);
    }
  }

  function renderArchive() {
    currentIssueId = "";
    renderFilterBanner();
    var h = '<section class="issue-head"><div class="kicker-row"><span class="badge-new">Lưu trữ</span>' +
      '<span class="badge-meta">' + issues.length + " số</span></div>" +
      '<h1>Các số bản tin</h1><p class="intro">Danh sách tất cả các số đã xuất bản, số mới nhất ở trên cùng.</p></section>';
    var month = "";
    var opened = false;
    issues.forEach(function (x, idx) {
      var m = (x.published || x.id).slice(0, 7);
      if (m !== month) {
        if (opened) h += "</ul>";
        month = m;
        h += '<div class="month">Tháng ' + m.slice(5) + "/" + m.slice(0, 4) + '</div><ul class="archive-list">';
        opened = true;
      }
      h += '<li><a class="archive-card" href="#' + esc(x.id) + '">' +
        '<div class="ac-top"><b>Tuần ' + esc(x.week) + '</b><span class="ac-badges">' +
        (idx === 0 ? '<span class="badge-new">Mới nhất</span>' : "") +
        '<span class="badge-meta">' + esc(fmtDate(x.published || x.id)) + "</span></span></div>" +
        (x.headline ? '<p class="ac-hl">' + inline(x.headline) + "</p>" : "") +
        "</a></li>";
    });
    if (opened) h += "</ul>";
    view.innerHTML = h;
    document.title = "Các số · Bản tin Rối loạn nhịp & Tim mạch";
    window.scrollTo(0, 0);
  }

  function highlight(html, words) {
    if (!words.length) return html;
    return html.replace(/>([^<]+)</g, function (all, txt) {
      var nt = norm(txt), marks = [];
      words.forEach(function (w) {
        var k = 0, p;
        while ((p = nt.indexOf(w, k)) !== -1) { marks.push([p, p + w.length]); k = p + w.length; }
      });
      if (!marks.length) return all;
      marks.sort(function (a, b) { return a[0] - b[0]; });
      var out = "", last = 0;
      marks.forEach(function (m) {
        if (m[0] < last) return;
        out += txt.slice(last, m[0]) + "<mark>" + txt.slice(m[0], m[1]) + "</mark>"; last = m[1];
      });
      return ">" + out + txt.slice(last) + "<";
    });
  }

  function renderSearch() {
    currentIssueId = "";
    var q = qBox.value.trim();
    var words = norm(q).split(/\s+/).filter(Boolean);
    view.innerHTML = '<div class="loading-box">Đang tìm…</div>';
    loadAll().then(function (docs) {
      var hits = [];
      docs.forEach(function (d) {
        var n = 0;
        d.sections.forEach(function (s) {
          var tone = sectionTone(s.title);
          s.articles.forEach(function (a) {
            n++;
            var hay = norm([a.vi, a.orig, a.meta, a.tags.join(" "), a.bullets.join(" ")].join(" "));
            var okTag = !activeTag || a.tags.indexOf(activeTag) !== -1;
            var okQ = words.every(function (w) { return hay.indexOf(w) !== -1; });
            if (okTag && okQ) hits.push({ d: d, a: a, n: n, sec: s.title, tone: tone });
          });
          if (!activeTag && words.length) {
            s.bullets.forEach(function (b) {
              var hay = norm(b);
              if (words.every(function (w) { return hay.indexOf(w) !== -1; })) {
                hits.push({ d: d, b: b, sec: s.title, tone: tone });
              }
            });
          }
        });
      });
      renderFilterBanner(hits.length);
      var label = [];
      if (q) label.push("“" + esc(q) + "”");
      if (activeTag) label.push("chủ đề " + esc(activeTag));
      var h = '<div class="results-head">' + hits.length + " kết quả cho " + label.join(" + ") + "</div>";
      hits.forEach(function (x) {
        var from = '<div class="item-from"><a href="#' + esc(x.d.meta.id) + (x.a ? "-a" + x.n : "") + '">Tuần ' + esc(x.d.meta.week) + "</a>" +
          (x.sec ? " · " + inline(x.sec) : "") + "</div>";
        if (x.a) h += renderArticle(x.a, x.n, x.d.meta.id, from, x.tone);
        else h += '<div class="plain-card ' + x.tone + '">' + from + "<ul><li>" + inline(x.b) + "</li></ul></div>";
      });
      if (!hits.length) h += '<div class="loading-box">Không thấy bài nào. Thử từ khoá khác, ví dụ viết không dấu hoặc tên viết tắt.</div>';
      view.innerHTML = highlight(h, words);
    });
  }

  function buildTopics() {
    loadAll().then(function (docs) {
      var count = {};
      docs.forEach(function (d) {
        d.sections.forEach(function (s) {
          s.articles.forEach(function (a) {
            a.tags.forEach(function (t) { count[t] = (count[t] || 0) + 1; });
          });
        });
      });
      topicCounts = count;
      var tags = Object.keys(count).sort(function (a, b) { return count[b] - count[a] || a.localeCompare(b, "vi"); });
      var LIMIT = 10;
      var h = tags.map(function (t, i) {
        return '<button type="button" class="chip' + (i >= LIMIT ? " extra" : "") + (t === activeTag ? " on" : "") +
          '" data-tag="' + esc(t) + '">' + esc(t) + " <span>" + count[t] + "</span></button>";
      }).join("");
      if (tags.length > LIMIT) h += '<button type="button" class="chip more-btn" id="more">+ ' + (tags.length - LIMIT) + " chủ đề</button>";
      topicsBox.innerHTML = h;
      topicsBox.classList.add("collapsed");
      var more = document.getElementById("more");
      if (more) more.addEventListener("click", function () {
        var c = topicsBox.classList.toggle("collapsed");
        more.textContent = c ? "+ " + (tags.length - LIMIT) + " chủ đề" : "Thu gọn";
      });
    });
  }
  function setTag(t) {
    activeTag = activeTag === t ? "" : t;
    Array.prototype.forEach.call(topicsBox.querySelectorAll(".chip[data-tag]"), function (c) {
      c.classList.toggle("on", c.getAttribute("data-tag") === activeTag);
    });
    if (activeTag || qBox.value.trim()) { renderSearch(); window.scrollTo(0, 0); } else route();
  }
  function clearFilters() {
    qBox.value = ""; activeTag = "";
    syncClearBtn();
    Array.prototype.forEach.call(topicsBox.querySelectorAll(".chip"), function (c) { c.classList.remove("on"); });
    renderFilterBanner();
    route();
  }

  /* ---------- điều hướng ---------- */
  function setNav(which) {
    Array.prototype.forEach.call(document.querySelectorAll("[data-nav]"), function (a) {
      a.classList.toggle("on", a.getAttribute("data-nav") === which);
    });
  }
  function route() {
    if (!issues.length) { view.innerHTML = '<div class="loading-box">Chưa có số nào.</div>'; return; }
    if (qBox.value.trim() || activeTag) { renderSearch(); return; }
    var hash = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (hash === "luu-tru") { setNav("archive"); renderArchive(); return; }
    var m = hash.match(/^(\d{4}-\d{2}-\d{2})(?:-(a\d+))?$/) || [];
    var parts = [m[1], m[2]];
    var meta = issues.find(function (x) { return x.id === parts[0]; }) || issues[0];
    setNav(meta === issues[0] ? "latest" : "");
    // Smooth scroll trực tiếp nếu đang xem đúng số và chỉ nhảy tới mục lục bài viết
    if (parts[1] && currentIssueId === meta.id) {
      var target = document.getElementById(meta.id + "-" + parts[1]);
      if (target) { target.scrollIntoView({ behavior: "smooth", block: "start" }); return; }
    }
    view.innerHTML = '<div class="loading-box">Đang tải…</div>';
    loadIssue(meta).then(function (d) { renderIssue(d, parts[1]); })
      .catch(function () { view.innerHTML = '<div class="loading-box">Không tải được số này.</div>'; });
  }

  /* ---------- khởi tạo sự kiện ---------- */
  var savedTheme = getStore("btnt_theme") || getStore("lhct_theme");
  var initTheme = savedTheme === "dark" || savedTheme === "light"
    ? savedTheme
    : (window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  applyTheme(initTheme, false);
  var savedFont = Number(getStore("btnt_font"));
  applyFont(savedFont >= 13 && savedFont <= 18 ? savedFont : 15, false);

  var menuBtn = document.getElementById("menuBtn");
  var drawerClose = document.getElementById("drawerClose");
  var themeBtn = document.getElementById("themeBtn");
  var quickThemeBtn = document.getElementById("quickThemeBtn");
  var fontDec = document.getElementById("fontDec");
  var fontInc = document.getElementById("fontInc");

  if (menuBtn) menuBtn.addEventListener("click", openDrawer);
  if (drawerClose) drawerClose.addEventListener("click", closeDrawer);
  if (drawerOv) drawerOv.addEventListener("click", function (e) { if (e.target === drawerOv) closeDrawer(); });
  if (themeBtn) themeBtn.addEventListener("click", function () { applyTheme(curTheme === "dark" ? "light" : "dark", true); });
  if (quickThemeBtn) quickThemeBtn.addEventListener("click", function () { applyTheme(curTheme === "dark" ? "light" : "dark", true); });
  if (fontDec) fontDec.addEventListener("click", function () { stepFont(-1); });
  if (fontInc) fontInc.addEventListener("click", function () { stepFont(1); });

  if (topBtn) {
    topBtn.addEventListener("click", function () { window.scrollTo({ top: 0, behavior: "smooth" }); });
    window.addEventListener("scroll", function () {
      topBtn.hidden = window.scrollY < 360;
    }, { passive: true });
  }
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeDrawer();
  });

  var timer;
  qBox.addEventListener("input", function () {
    syncClearBtn();
    clearTimeout(timer);
    timer = setTimeout(function () { if (qBox.value.trim() || activeTag) renderSearch(); else route(); }, 180);
  });
  if (qClear) {
    qClear.addEventListener("click", function () {
      qBox.value = "";
      syncClearBtn();
      qBox.focus();
      if (activeTag) renderSearch(); else route();
    });
  }
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-tag]");
    if (t) { e.preventDefault(); setTag(t.getAttribute("data-tag")); return; }
    var nav = e.target.closest && e.target.closest("[data-nav], .brand");
    if (nav) {
      closeDrawer();
      if (qBox.value || activeTag) {
        qBox.value = ""; activeTag = "";
        syncClearBtn();
        renderFilterBanner();
        buildTopics();
      }
    }
  });
  window.addEventListener("hashchange", function () {
    if (qBox.value.trim() || activeTag) {
      qBox.value = ""; activeTag = "";
      syncClearBtn();
      renderFilterBanner();
      buildTopics();
    }
    route();
  });

  syncClearBtn();
  getJSON("issues/index.json").then(function (j) {
    issues = (j.issues || []).slice().sort(function (a, b) { return a.id < b.id ? 1 : -1; });
    route(); buildTopics();
  }).catch(function () { view.innerHTML = '<div class="loading-box">Không tải được danh sách số.</div>'; });
})();
