/* Bản tin Rối loạn nhịp & Tim mạch — trang tĩnh, không cần build.
   Thêm số mới: đặt file issues/YYYY-MM-DD.md và thêm một mục vào issues/index.json. */
(function () {
  "use strict";
  var view = document.getElementById("view");
  var qBox = document.getElementById("q");
  var topicsBox = document.getElementById("topics");
  var issues = [];          // từ index.json, mới nhất trước
  var cache = {};           // id -> parsed issue
  var activeTag = "";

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
      out.push('<a href="' + esc(u) + '" target="_blank" rel="noopener">' + esc(label) + "</a>");
    });
    (text.match(/PMID (\d{5,9})/g) || []).forEach(function (p) {
      var n = p.replace("PMID ", "");
      out.push('<a href="https://pubmed.ncbi.nlm.nih.gov/' + n + '/" target="_blank" rel="noopener">PubMed</a>');
    });
    return out.join("");
  }
  function fmtDate(iso) {
    var p = iso.split("-");
    return p[2] + "/" + p[1] + "/" + p[0];
  }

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

  /* ---------- hiển thị ---------- */
  function renderArticle(a, n, issueId, extraHead) {
    var h = '<article class="item" id="' + issueId + "-a" + n + '">';
    if (extraHead) h += extraHead;
    h += '<h3><span class="num">' + n + ".</span>" + inline(a.vi) + "</h3>";
    if (a.orig) h += '<p class="orig">' + inline(a.orig) + "</p>";
    if (a.meta) h += '<p class="meta">' + inline(a.meta) + "</p>";
    if (a.tags.length) {
      h += '<div class="tags">' + a.tags.map(function (t) {
        return '<button class="tag" data-tag="' + esc(t) + '">' + esc(t) + "</button>";
      }).join("") + "</div>";
    }
    var links = "";
    h += "<ul>";
    a.bullets.forEach(function (b) {
      if (/^\*\*Link:?\*\*/i.test(b)) { links = linkButtons(b); return; }
      var cls = /^\*\*Ý nghĩa/i.test(b) ? ' class="key"' : "";
      h += "<li" + cls + ">" + inline(b) + "</li>";
    });
    h += "</ul>";
    if (links) h += '<p class="links">' + links + "</p>";
    return h + "</article>";
  }

  function renderIssue(d, focus) {
    var i = issues.findIndex(function (x) { return x.id === d.meta.id; });
    var newer = issues[i - 1], older = issues[i + 1];
    var h = '<section class="issue-head">';
    h += '<div class="kicker">' + (i === 0 ? "Số mới nhất · " : "") + "Ra ngày " + fmtDate(d.meta.published || d.meta.id) + "</div>";
    h += "<h1>Tuần " + esc(d.meta.week) + "</h1>";
    d.intro.forEach(function (p) { h += '<p class="intro">' + inline(p) + "</p>"; });
    h += '<div class="pager"><span>' + (older ? '<a href="#' + older.id + '">← Số trước (' + esc(older.week) + ")</a>" : "") +
      "</span><span>" + (newer ? '<a href="#' + newer.id + '">Số sau (' + esc(newer.week) + ") →</a>" : "") + "</span></div>";
    h += "</section>";

    var n = 0, toc = [];
    d.sections.forEach(function (s) { s.articles.forEach(function (a) { n++; toc.push([n, a.vi]); }); });
    if (toc.length) {
      h += '<nav class="toc"><ol>' + toc.map(function (t) {
        return '<li><a href="#' + d.meta.id + "-a" + t[0] + '">' + inline(t[1]) + "</a></li>";
      }).join("") + "</ol></nav>";
    }
    n = 0;
    d.sections.forEach(function (s) {
      if (s.title) h += '<h2 class="sec">' + inline(s.title) + "</h2>";
      var hl = /đáng chú ý nhất/i.test(s.title);
      s.paras.forEach(function (p) { h += "<p" + (hl ? ' class="highlight"' : "") + ">" + inline(p) + "</p>"; });
      if (s.bullets.length) h += '<div class="plain"><ul>' + s.bullets.map(function (b) { return "<li>" + inline(b) + "</li>"; }).join("") + "</ul></div>";
      s.articles.forEach(function (a) { n++; h += renderArticle(a, n, d.meta.id); });
    });
    view.innerHTML = h;
    document.title = "Tuần " + d.meta.week + " · Bản tin Rối loạn nhịp & Tim mạch";
    if (focus) {
      var el = document.getElementById(d.meta.id + "-" + focus);
      if (el) setTimeout(function () { el.scrollIntoView({ behavior: "smooth", block: "start" }); }, 30);
    } else window.scrollTo(0, 0);
  }

  function renderArchive() {
    var h = '<section class="issue-head"><div class="kicker">Lưu trữ</div><h1>Các số bản tin</h1>' +
      '<p class="intro">' + issues.length + " số, mới nhất ở trên.</p></section>";
    var month = "";
    h += '<ul class="archive-list">';
    issues.forEach(function (x) {
      var m = (x.published || x.id).slice(0, 7);
      if (m !== month) {
        month = m;
        h += '</ul><div class="month">Tháng ' + m.slice(5) + "/" + m.slice(0, 4) + '</div><ul class="archive-list">';
      }
      h += '<li><a class="wk" href="#' + x.id + '">Tuần ' + esc(x.week) + "</a>" +
        (x.headline ? '<p class="hl">' + inline(x.headline) + "</p>" : "") + "</li>";
    });
    h += "</ul>";
    view.innerHTML = h;
    document.title = "Các số · Bản tin Rối loạn nhịp & Tim mạch";
    window.scrollTo(0, 0);
  }

  function highlight(html, words) {
    if (!words.length) return html;
    // chỉ tô trong phần chữ, không đụng thẻ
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
    var q = qBox.value.trim();
    var words = norm(q).split(/\s+/).filter(Boolean);
    view.innerHTML = '<p class="muted">Đang tìm…</p>';
    loadAll().then(function (docs) {
      var hits = [];
      docs.forEach(function (d) {
        var n = 0;
        d.sections.forEach(function (s) {
          s.articles.forEach(function (a) {
            n++;
            var hay = norm([a.vi, a.orig, a.meta, a.tags.join(" "), a.bullets.join(" ")].join(" "));
            var okTag = !activeTag || a.tags.indexOf(activeTag) !== -1;
            var okQ = words.every(function (w) { return hay.indexOf(w) !== -1; });
            if (okTag && okQ) hits.push({ d: d, a: a, n: n });
          });
          if (!activeTag && words.length) {
            s.bullets.forEach(function (b) {
              var hay = norm(b);
              if (words.every(function (w) { return hay.indexOf(w) !== -1; })) hits.push({ d: d, b: b, sec: s.title });
            });
          }
        });
      });
      var label = [];
      if (q) label.push("“" + esc(q) + "”");
      if (activeTag) label.push("chủ đề " + esc(activeTag));
      var h = '<div class="results-head">' + hits.length + " kết quả cho " + label.join(" + ") +
        ' · <a href="#" id="clear">Xoá lọc</a></div>';
      hits.forEach(function (x) {
        var from = '<div class="from"><a href="#' + x.d.meta.id + (x.a ? "-a" + x.n : "") + '">Tuần ' + esc(x.d.meta.week) + "</a>" +
          (x.sec ? " · " + inline(x.sec) : "") + "</div>";
        if (x.a) h += renderArticle(x.a, x.n, x.d.meta.id, from);
        else h += '<article class="item">' + from + '<div class="plain"><ul><li>' + inline(x.b) + "</li></ul></div></article>";
      });
      if (!hits.length) h += '<p class="muted">Không thấy bài nào. Thử từ khoá khác, ví dụ viết không dấu hoặc tên viết tắt.</p>';
      view.innerHTML = highlight(h, words);
      var c = document.getElementById("clear");
      if (c) c.addEventListener("click", function (e) { e.preventDefault(); clearFilters(); });
    });
  }

  function buildTopics() {
    loadAll().then(function (docs) {
      var count = {};
      docs.forEach(function (d) { d.sections.forEach(function (s) { s.articles.forEach(function (a) {
        a.tags.forEach(function (t) { count[t] = (count[t] || 0) + 1; });
      }); }); });
      var tags = Object.keys(count).sort(function (a, b) { return count[b] - count[a] || a.localeCompare(b, "vi"); });
      var LIMIT = 10;
      var h = tags.map(function (t, i) {
        return '<button class="chip' + (i >= LIMIT ? " extra" : "") + (t === activeTag ? " on" : "") + '" data-tag="' + esc(t) + '">' + esc(t) + "</button>";
      }).join("");
      if (tags.length > LIMIT) h += '<button class="chip" id="more">+ ' + (tags.length - LIMIT) + " chủ đề</button>";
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
    Array.prototype.forEach.call(topicsBox.querySelectorAll(".chip"), function (c) { c.classList.remove("on"); });
    route();
  }

  /* ---------- điều hướng ---------- */
  function setNav(which) {
    Array.prototype.forEach.call(document.querySelectorAll(".nav a"), function (a) {
      a.classList.toggle("on", a.getAttribute("data-nav") === which);
    });
  }
  function route() {
    if (!issues.length) { view.innerHTML = '<p class="muted">Chưa có số nào.</p>'; return; }
    if (qBox.value.trim() || activeTag) { renderSearch(); return; }
    var hash = decodeURIComponent(location.hash.replace(/^#/, ""));
    if (hash === "luu-tru") { setNav("archive"); renderArchive(); return; }
    var m = hash.match(/^(\d{4}-\d{2}-\d{2})(?:-(a\d+))?$/) || [];
    var parts = [m[1], m[2]];
    var meta = issues.find(function (x) { return x.id === parts[0]; }) || issues[0];
    setNav(meta === issues[0] ? "latest" : "");
    view.innerHTML = '<p class="muted">Đang tải…</p>';
    loadIssue(meta).then(function (d) { renderIssue(d, parts[1]); })
      .catch(function () { view.innerHTML = '<p class="muted">Không tải được số này.</p>'; });
  }

  var timer;
  qBox.addEventListener("input", function () {
    clearTimeout(timer);
    timer = setTimeout(function () { if (qBox.value.trim() || activeTag) renderSearch(); else route(); }, 200);
  });
  document.addEventListener("click", function (e) {
    var t = e.target.closest && e.target.closest("[data-tag]");
    if (t) { e.preventDefault(); setTag(t.getAttribute("data-tag")); }
    var nav = e.target.closest && e.target.closest(".nav a, .brand");
    if (nav && (qBox.value || activeTag)) { qBox.value = ""; activeTag = ""; buildTopics(); }
  });
  window.addEventListener("hashchange", function () {
    if (qBox.value.trim() || activeTag) { qBox.value = ""; activeTag = ""; buildTopics(); }
    route();
  });

  getJSON("issues/index.json").then(function (j) {
    issues = (j.issues || []).slice().sort(function (a, b) { return a.id < b.id ? 1 : -1; });
    route(); buildTopics();
  }).catch(function () { view.innerHTML = '<p class="muted">Không tải được danh sách số.</p>'; });
})();
