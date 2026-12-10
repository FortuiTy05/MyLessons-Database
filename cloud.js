/* 学习进度规划 · 云端同步层
   作者：FortuiTy Liu ｜ 2026-12-10
   方式：本地优先 + 云端镜像。同步渲染架构不变，变更后异步回写；离线保留本机数据。
   说明：不引入第三方库；会话与数据均按登录用户隔离。 */
(function (global) {
  "use strict";
  var LP = global.LP;
  var CFG = global.APP_CONFIG || {};
  var BASE = String(CFG.url || "").replace(/\/+$/, "");
  var KEY = String(CFG.publishableKey || "");
  var FEED = String(CFG.feedPath || "/functions/v1/calendar-feed");
  var SESSION_KEY = "study-planner.session.v1";
  var DIRTY_KEY = "study-planner.dirty.v1";

  var C = {};
  var session = null;
  var pushTimer = null;
  var pushing = false;
  var queuedState = null;

  /* ---------- 确定性短 id → UUID（本地字符串 id 与云端 uuid 列对齐） ---------- */
  var UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  function hash32(s, seed) {
    var h = (seed >>> 0) ^ 2166136261;
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  }
  function hex8(n) { return ("00000000" + (n >>> 0).toString(16)).slice(-8); }
  C.toUuid = function (id) {
    var s = String(id == null ? "" : id);
    if (UUID_RE.test(s)) return s;
    var v = hex8(hash32(s, 0x9e3779b9)) + hex8(hash32(s, 0x85ebca6b)) +
            hex8(hash32(s, 0xc2b2ae35)) + hex8(hash32(s, 0x27d4eb2f));
    v = v.slice(0, 12) + "5" + v.slice(13, 16) + "a" + v.slice(17);
    return v.slice(0, 8) + "-" + v.slice(8, 12) + "-" + v.slice(12, 16) +
           "-" + v.slice(16, 20) + "-" + v.slice(20, 32);
  };
  function U(id) { return C.toUuid(id); }

  C.calendarUrl = function (token) { return BASE + FEED + "?token=" + token; };

  /* ---------- 表顺序（外键依赖） ---------- */
  var TABLES = ["semesters", "courses", "requirements", "materials", "tasks",
                "task_points", "progress_snapshots", "plan_items", "settings"];
  var DELETE_ORDER = ["progress_snapshots", "plan_items", "task_points", "materials",
                      "tasks", "requirements", "courses", "semesters", "settings"];

  /* ---------- 枚举归一（与数据库 check 约束对齐，避免整批写入被拒） ---------- */
  var ENUM = {
    semStatus: ["active", "archived"],
    demand: ["high", "normal"],
    reqType: ["scope", "knowledge", "chapter"],
    matKind: ["exam_scope", "past_paper", "slides", "assignment", "dataset", "guide", "tool"],
    taskStatus: ["todo", "doing", "done"],
    priority: ["P0", "P1", "P2", "P3"],
    source: ["auto", "manual"]
  };
  function pick(v, allowed, fallback) { return allowed.indexOf(v) >= 0 ? v : fallback; }
  // 导入包可能使用自定义资料类型；未知值保守归入最接近的合法类别
  var KIND_ALIAS = {
    workbook: "dataset", starter: "dataset", case: "dataset", spreadsheet: "dataset",
    video: "slides", lecture: "slides", pdf: "slides", slides_pdf: "slides",
    notes: "guide", reading: "guide", handout: "guide", textbook: "guide"
  };
  function matKind(v) {
    if (ENUM.matKind.indexOf(v) >= 0) return v;
    return KIND_ALIAS[v] || "slides";
  }
  function chunks(list, size) {
    var out = [];
    for (var i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
    return out;
  }

  /* ---------- 运行时状态 → 云端行 ---------- */
  C.toRows = function (st, uid) {
    var rows = {};
    rows.semesters = (st.semesters || []).map(function (x) {
      return { id: U(x.id), user_id: uid, name: x.name, start_date: x.start_date,
               end_date: x.end_date, status: pick(x.status, ENUM.semStatus, "active") };
    });
    rows.courses = (st.courses || []).map(function (x) {
      return { id: U(x.id), user_id: uid, semester_id: U(x.semester_id),
               name: x.name, code: x.code || "",
               demand_level: pick(x.demand_level, ENUM.demand, "normal"),
               exam_date: x.exam_date || null, color: x.color || null };
    });
    rows.requirements = (st.requirements || []).map(function (x) {
      return { id: U(x.id), user_id: uid, course_id: U(x.course_id),
               parent_id: x.parent_id ? U(x.parent_id) : null,
               type: pick(x.type, ENUM.reqType, "scope"), title: x.title,
               sort_order: x.sort_order || 0 };
    });
    rows.materials = (st.materials || []).map(function (x) {
      return { id: U(x.id), user_id: uid,
               semester_id: x.semester_id ? U(x.semester_id) : null,
               course_id: x.course_id ? U(x.course_id) : null,
               requirement_id: x.requirement_id ? U(x.requirement_id) : null,
               kind: matKind(x.kind), title: x.title || "",
               code: x.code || "", slides: x.slides == null ? null : Number(x.slides),
               file_url: x.file_url || "", storage_path: x.storage_path || null,
               note: x.note || "" };
    });
    rows.tasks = (st.tasks || []).map(function (x) {
      return { id: U(x.id), user_id: uid, semester_id: U(x.semester_id),
               course_id: U(x.course_id),
               requirement_id: x.requirement_id ? U(x.requirement_id) : null,
               title: x.title, note: x.note || "", due_date: x.due_date,
               status: pick(x.status, ENUM.taskStatus, "todo"),
               priority_suggested: pick(x.priority_suggested, ENUM.priority, "P3"),
               priority_manual: ENUM.priority.indexOf(x.priority_manual) >= 0 ? x.priority_manual : null,
               priority_locked: !!x.priority_locked,
               completed_at: x.completed_at || null };
    });
    rows.task_points = (st.task_points || []).map(function (x) {
      return { id: U(x.id), user_id: uid, task_id: U(x.task_id), title: x.title,
               sort_order: x.sort_order || 0, done: !!x.done,
               checked_at: x.checked_at || null };
    });
    rows.progress_snapshots = (st.progress_snapshots || []).map(function (x) {
      return { id: U(x.id || ("snap-" + x.semester_id + "-" + x.snapshot_date)), user_id: uid,
               semester_id: x.semester_id ? U(x.semester_id) : null,
               course_id: null, task_id: null, snapshot_date: x.snapshot_date,
               total_points: Number(x.total_points) || 0,
               done_points: Number(x.done_points) || 0,
               progress_pct: Number(x.progress_pct) || 0 };
    });
    rows.plan_items = (st.plan_items || []).map(function (x) {
      return { id: U(x.id), user_id: uid, task_id: U(x.task_id),
               planned_start: x.planned_start, planned_end: x.planned_end,
               source: pick(x.source, ENUM.source, "auto"), locked: !!x.locked };
    });
    var s = st.settings || {};
    rows.settings = { id: U("settings-" + uid), user_id: uid,
      reminder_lead_minutes: s.reminder_lead_minutes == null ? 60 : Number(s.reminder_lead_minutes),
      ics_token: s.ics_token,
      priority_bands: s.priority_bands || { p0_max: 1, p1_max: 3, p2_max: 7 },
      demand_boost: s.demand_boost || "same_band_first",
      calendar_url: s.calendar_url || C.calendarUrl(s.ics_token || ""),
      term_start: s.term_start || null, term_end: s.term_end || null,
      blocked_dates: st.blocked_dates || [] };
    return rows;
  };

  /* ---------- 云端行 → 运行时状态 ---------- */
  C.fromRows = function (rows, localState) {
    function arr(k) { return Array.isArray(rows[k]) ? rows[k] : []; }
    var set = (!Array.isArray(rows.settings) && rows.settings) ? rows.settings : {};
    var st = {
      version: 1,
      semesters: arr("semesters").map(function (x) {
        return { id: x.id, name: x.name, start_date: x.start_date, end_date: x.end_date,
                 status: x.status || "active" };
      }),
      courses: arr("courses").map(function (x) {
        return { id: x.id, semester_id: x.semester_id, name: x.name, code: x.code || "",
                 exam_date: x.exam_date, demand_level: x.demand_level || "normal",
                 color: x.color || "" };
      }),
      requirements: arr("requirements").map(function (x) {
        return { id: x.id, course_id: x.course_id, parent_id: x.parent_id || null,
                 type: x.type || "scope", title: x.title, sort_order: x.sort_order || 0 };
      }),
      materials: arr("materials").map(function (x) {
        return { id: x.id, semester_id: x.semester_id, course_id: x.course_id,
                 requirement_id: x.requirement_id || null, kind: x.kind, title: x.title,
                 code: x.code || "", slides: x.slides == null ? null : Number(x.slides),
                 file_url: x.file_url || "", storage_path: x.storage_path || null,
                 note: x.note || "" };
      }),
      tasks: arr("tasks").map(function (x) {
        return { id: x.id, semester_id: x.semester_id, course_id: x.course_id,
                 requirement_id: x.requirement_id || null, title: x.title, note: x.note || "",
                 due_date: x.due_date,
                 status: x.status || "todo", priority_suggested: x.priority_suggested || "P3",
                 priority_manual: x.priority_manual || null, priority_locked: !!x.priority_locked,
                 completed_at: x.completed_at || null };
      }),
      task_points: arr("task_points").map(function (x) {
        return { id: x.id, task_id: x.task_id, title: x.title,
                 sort_order: x.sort_order || 0, done: !!x.done,
                 checked_at: x.checked_at || null };
      }),
      progress_snapshots: arr("progress_snapshots").map(function (x) {
        return { id: x.id, semester_id: x.semester_id, snapshot_date: x.snapshot_date,
                 total_points: Number(x.total_points) || 0,
                 done_points: Number(x.done_points) || 0,
                 progress_pct: Number(x.progress_pct) || 0 };
      }),
      plan_items: arr("plan_items").map(function (x) {
        return { id: x.id, task_id: x.task_id, planned_start: x.planned_start,
                 planned_end: x.planned_end, source: x.source || "auto", locked: !!x.locked };
      }),
      blocked_dates: Array.isArray(set.blocked_dates) ? set.blocked_dates : [],
      settings: {
        reminder_lead_minutes: set.reminder_lead_minutes == null ? 60 : Number(set.reminder_lead_minutes),
        ics_token: set.ics_token || LP.uid(),
        priority_bands: set.priority_bands || { p0_max: 1, p1_max: 3, p2_max: 7 },
        demand_boost: set.demand_boost || "same_band_first",
        calendar_url: set.calendar_url || C.calendarUrl(set.ics_token || ""),
        term_start: set.term_start || null, term_end: set.term_end || null
      },
      ui: (localState && localState.ui) ? localState.ui :
          { page: "p1", semesterId: "", openTaskId: null, planScale: "all",
            global: { course: "", priority: "", range: "all" },
            filterCourse: "", filterPriority: "", filterStatus: "", query: "", importPreview: null },
      diagnostics: null
    };
    st.ui.global = st.ui.global || { course: "", priority: "", range: "all" };
    st.ui.openTaskId = null;
    st.ui.importPreview = null;
    var ids = st.semesters.map(function (s) { return s.id; });
    if (ids.indexOf(st.ui.semesterId) < 0) st.ui.semesterId = ids[0] || "";
    return st;
  };

  /* ---------- 会话 ---------- */
  function ls() { return global.localStorage || null; }
  function saveSession(s) {
    session = s;
    try { if (ls()) ls().setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) { /* noop */ }
  }
  function loadSession() {
    try { return JSON.parse((ls() && ls().getItem(SESSION_KEY)) || "null"); } catch (e) { return null; }
  }
  function clearSession() {
    session = null;
    try { if (ls()) ls().removeItem(SESSION_KEY); } catch (e) { /* noop */ }
  }
  function authErr() { var e = new Error("session-expired"); e.name = "AuthError"; return e; }
  C.isAuthError = function (e) {
    return !!e && (e.name === "AuthError" || e.status === 401 || e.status === 403);
  };
  C.hasSession = function () { return !!session; };
  C.currentUser = function () { return session && session.user; };

  function hdr(extra, withBody) {
    var h = { apikey: KEY, Authorization: "Bearer " + (session ? session.access_token : "") };
    if (withBody) h["Content-Type"] = "application/json";
    if (extra) Object.keys(extra).forEach(function (k) { h[k] = extra[k]; });
    return h;
  }
  function req(path, method, body, prefer) {
    var opt = { method: method || "GET",
                headers: hdr(prefer ? { Prefer: prefer } : null, body !== undefined) };
    if (body !== undefined) opt.body = JSON.stringify(body);
    return fetch(BASE + path, opt).then(function (r) {
      return r.text().then(function (txt) {
        var d = null;
        try { d = txt ? JSON.parse(txt) : null; } catch (e) { d = txt; }
        if (!r.ok) {
          var err = new Error((d && (d.msg || d.message || d.error_description || d.error)) || ("HTTP " + r.status));
          err.status = r.status;
          throw err;
        }
        return d;
      });
    });
  }
  function ensureSession() {
    if (!session) return Promise.reject(authErr());
    if (!session.expires_at || Date.now() < session.expires_at) return Promise.resolve(session);
    if (!session.refresh_token) { clearSession(); return Promise.reject(authErr()); }
    return req("/auth/v1/token?grant_type=refresh_token", "POST",
               { refresh_token: session.refresh_token })
      .then(function (d) {
        saveSession({ access_token: d.access_token, refresh_token: d.refresh_token,
          expires_at: Date.now() + (d.expires_in || 3600) * 1000 - 60000,
          user: d.user ? { id: d.user.id, email: d.user.email } : (session && session.user) });
        return session;
      }).catch(function (e) { clearSession(); throw e; });
  }

  C.signIn = function (email, password) {
    return fetch(BASE + "/auth/v1/token?grant_type=password", {
      method: "POST", headers: { apikey: KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ email: email, password: password })
    }).then(function (r) {
      return r.text().then(function (txt) {
        var d = {};
        try { d = JSON.parse(txt); } catch (e) { /* noop */ }
        if (!r.ok) {
          var err = new Error(d.msg || d.message || d.error_description || "login-failed");
          err.status = r.status;
          throw err;
        }
        saveSession({ access_token: d.access_token, refresh_token: d.refresh_token,
          expires_at: Date.now() + (d.expires_in || 3600) * 1000 - 60000,
          user: d.user ? { id: d.user.id, email: d.user.email } : { id: "", email: email } });
        return session;
      });
    });
  };
  C.signOut = function () {
    var tok = session && session.access_token;
    clearSession();
    if (!tok) return Promise.resolve();
    return fetch(BASE + "/auth/v1/logout", {
      method: "POST", headers: { apikey: KEY, Authorization: "Bearer " + tok }
    }).then(function () {}, function () {});
  };
  C.updatePassword = function (pw) {
    return ensureSession().then(function () {
      return req("/auth/v1/user", "PUT", { password: pw });
    });
  };

  /* ---------- 拉取与首批数据 ---------- */
  C.pull = function () {
    return ensureSession().then(function () {
      return Promise.all(TABLES.map(function (t) {
        return req("/rest/v1/" + t + "?select=*").then(function (d) {
          return [t, Array.isArray(d) ? d : []];
        });
      }));
    }).then(function (pairs) {
      var rows = {};
      pairs.forEach(function (p) { rows[p[0]] = p[1]; });
      rows.settings = rows.settings[0] || null;
      return rows;
    });
  };
  C.seedIfEmpty = function (rows) {
    if (rows.semesters && rows.semesters.length) return null;
    var st = LP.buildState(global.SEED || {});
    st.settings.calendar_url = C.calendarUrl(st.settings.ics_token);
    return st;
  };

  /* ---------- 全量回写（按外键顺序替换，分批写入 + 整链重试） ---------- */
  C.push = function (st) {
    if (!session) return Promise.reject(authErr());
    var uid = session.user.id;
    var rows = C.toRows(st, uid);
    function writeAll() {
      return ensureSession().then(function () {
        return DELETE_ORDER.reduce(function (chain, t) {
          return chain.then(function () {
            return req("/rest/v1/" + t + "?user_id=eq." + uid, "DELETE", undefined, "return=minimal");
          });
        }, Promise.resolve());
      }).then(function () {
        return TABLES.reduce(function (chain, t) {
          return chain.then(function () {
            var list = Array.isArray(rows[t]) ? rows[t] : [rows[t]];
            var parts = chunks(list.filter(Boolean), 200);
            return parts.reduce(function (c2, part) {
              return c2.then(function () {
                return req("/rest/v1/" + t, "POST", part,
                           "return=minimal,resolution=ignore-duplicates");
              });
            }, Promise.resolve());
          });
        }, Promise.resolve());
      });
    }
    // 中途失败会留下半截数据；整链重试会先清空再重写，保证最终一致
    function attempt(n) {
      return writeAll().catch(function (e) {
        if (n > 0) return attempt(n - 1);
        throw e;
      });
    }
    return attempt(2).then(function () {
      try { if (ls()) ls().removeItem(DIRTY_KEY); } catch (e) { /* noop */ }
      return { ok: true };
    }).catch(function (e) {
      try { if (ls()) ls().setItem(DIRTY_KEY, "1"); } catch (e2) { /* noop */ }
      throw e;
    });
  };

  C.schedulePush = function (st) {
    if (!session) {
      try { if (ls()) ls().setItem(DIRTY_KEY, "1"); } catch (e) { /* noop */ }
      return;
    }
    clearTimeout(pushTimer);
    pushTimer = setTimeout(function () { runPush(st); }, 1200);
  };
  function runPush(st) {
    if (pushing) { queuedState = st; return; }
    pushing = true;
    C.push(st).catch(function () { /* 离线静默，标记后下次重试 */ }).then(function () {
      pushing = false;
      if (queuedState) { var q = queuedState; queuedState = null; runPush(q); }
    });
  }

  /* ---------- 启动 ---------- */
  // 云端明显残缺（写入链中断）或勾选比本地少时，以本地为准回写，避免覆盖本地数据
  function looksBroken(rows, local) {
    if (!local) return false;
    var ct = (rows.tasks || []).length, cp = (rows.task_points || []).length;
    var lt = (local.tasks || []).length, lp = (local.task_points || []).length;
    if (ct === 0 && lt > 0) return true;
    if (cp === 0 && lp > 0) return true;
    var cd = (rows.task_points || []).filter(function (x) { return !!x.done; }).length;
    var ld = (local.task_points || []).filter(function (x) { return !!x.done; }).length;
    return ld > cd;
  }
  C.init = function (opts) {
    opts = opts || {};
    session = loadSession();
    if (!session) { if (opts.onStatus) opts.onStatus("signed-out"); return; }
    ensureSession()
      .then(function () { if (opts.onStatus) opts.onStatus("signed-in"); return C.pull(); })
      .then(function (rows) {
        var seeded = C.seedIfEmpty(rows);
        if (seeded) return C.push(seeded).then(function () { return seeded; });
        var dirty = false;
        try { dirty = !!(ls() && ls().getItem(DIRTY_KEY) === "1"); } catch (e) { /* noop */ }
        if (dirty || looksBroken(rows, opts.localState)) {
          var loc = opts.localState;
          if (loc) {
            // 以本地为准回写时保留云端订阅令牌，避免本地随机值让已订阅的日历链接失效
            if (rows.settings && rows.settings.ics_token) {
              loc.settings = loc.settings || {};
              loc.settings.ics_token = rows.settings.ics_token;
              loc.settings.calendar_url = rows.settings.calendar_url ||
                                          C.calendarUrl(rows.settings.ics_token);
            }
            LP.schedule(loc);
            LP.snapshot(loc);
            LP.store.write(loc);
            return C.push(loc).then(function () { return loc; });
          }
        }
        var st = C.fromRows(rows, opts.localState);
        LP.schedule(st);
        LP.snapshot(st);
        LP.store.write(st);
        return st;
      })
      .then(function (st) {
        // 排程规则变更后只回写一次，保证日历订阅与当前计划一致；成功才落标记
        var key = "study-planner.reschedule.v2";
        var done = false;
        try { done = !!(ls() && ls().getItem(key) === "1"); } catch (e) { /* noop */ }
        if (done || !st || !st.tasks || !st.tasks.length) return st;
        return C.push(st).then(function () {
          try { if (ls()) ls().setItem(key, "1"); } catch (e) { /* noop */ }
          return st;
        }, function () { return st; });
      })
      .then(function (st) { if (opts.onState) opts.onState(st, "synced"); })
      .catch(function (err) {
        if (C.isAuthError(err)) { clearSession(); if (opts.onStatus) opts.onStatus("signed-out"); }
        else if (opts.onState) opts.onState(opts.localState, "offline");
      });
  };

  session = loadSession();
  LP.cloud = C;
})(window);
