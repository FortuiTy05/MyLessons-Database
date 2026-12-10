/* 学习进度规划 · 核心逻辑层
   作者：FortuiTy Liu ｜ 2026-12-10
   依据：V1 设计说明 第 3 节（进度口径、建议优先级、自动排程、分析算子白名单）
   口径：仅计数、求和、占比、均值、累计、分组、对比、分档、排序、差值。
        不做回归 / 预测模型 / 机器学习评分 / 加权综合指数。 */
(function (global) {
  "use strict";
  var LP = {};
  var KEY = "study-planner.state.v1";
  var memory = null;

  /* ---------- 日期 ---------- */
  function pad(n) { return n < 10 ? "0" + n : "" + n; }
  function localISO(d) { return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  LP.today = function () { return localISO(new Date()); };
  LP.addDays = function (iso, n) {
    var p = iso.split("-");
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
  };
  // b - a，单位天
  LP.diffDays = function (a, b) {
    var pa = a.split("-"), pb = b.split("-");
    return Math.round((Date.UTC(+pb[0], +pb[1] - 1, +pb[2]) - Date.UTC(+pa[0], +pa[1] - 1, +pa[2])) / 86400000);
  };
  LP.eachDay = function (start, end) {
    var out = [], x = start, guard = 0;
    while (x <= end && guard++ < 400) { out.push(x); x = LP.addDays(x, 1); }
    return out;
  };
  LP.weekKey = function (iso) {
    var p = iso.split("-");
    var d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
    var wd = (d.getUTCDay() + 6) % 7; // 周一 = 0
    d.setUTCDate(d.getUTCDate() - wd);
    return d.toISOString().slice(0, 10);
  };
  LP.uid = function () {
    if (global.crypto && typeof global.crypto.randomUUID === "function") return global.crypto.randomUUID();
    return "x-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 9);
  };
  LP.esc = function (s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  };
  LP.hours = function (v) { return Math.round((Number(v) || 0) * 100) / 100; };
  LP.pct = function (done, total) { return total ? Math.round((done / total) * 10000) / 100 : 0; };

  /* ---------- 由导入 JSON 构建运行时状态 ---------- */
  LP.buildState = function (seed) {
    var s = seed || {};
    var set0 = s.settings || {};
    var course0 = s.course || {};
    var exam = course0.exam_date || set0.term_end || LP.today();
    var start = set0.term_start || exam;
    var sem = {
      id: "sem-1", name: typeof s.semester === "string" ? s.semester : "未命名学期",
      start_date: start, end_date: exam, status: "active"
    };
    var course = {
      id: "c-1", semester_id: sem.id, name: course0.name || "未命名课程",
      code: course0.code || "", exam_date: exam,
      demand_level: course0.demand_level === "high" ? "high" : "normal",
      color: "#0071e3", scope_note: course0.scope_note || ""
    };
    var requirements = [], tasks = [], points = [], materials = [];

    (s.requirements || []).forEach(function (r, ri) {
      var rid = "r-" + (ri + 1);
      requirements.push({
        id: rid, course_id: course.id, parent_id: null, type: "scope",
        title: r.title || ("范围 " + (ri + 1)), sort_order: ri
      });
      (r.tasks || []).forEach(function (t) {
        var tid = "t-" + (tasks.length + 1);
        tasks.push({
          id: tid, semester_id: sem.id, course_id: course.id, requirement_id: rid,
          title: t.title || "未命名任务", note: t.note || "",
          due_date: t.due_date || exam, estimated_hours: LP.hours(t.estimated_hours),
          status: "todo", priority_suggested: "P3", priority_manual: null,
          priority_locked: false, completed_at: null
        });
        (t.points || []).forEach(function (p, pi) {
          points.push({
            id: "p-" + tid + "-" + (pi + 1), task_id: tid,
            title: String(p), sort_order: pi, done: false, checked_at: null
          });
        });
      });
    });

    (s.materials || []).forEach(function (m, i) {
      materials.push({
        id: "m-" + (i + 1), semester_id: sem.id, course_id: course.id, requirement_id: null,
        kind: m.kind || "slides", title: m.title || "", code: m.code || "",
        file_url: m.file_url || "", storage_path: null, note: m.note || "", slides: m.slides || null
      });
    });

    var state = {
      version: 1,
      semesters: [sem], courses: [course], requirements: requirements, materials: materials,
      tasks: tasks, task_points: points, progress_snapshots: [], plan_items: [],
      blocked_dates: s.blocked_dates || [],
      settings: {
        daily_available_hours: set0.daily_available_hours == null ? 3 : Number(set0.daily_available_hours),
        reminder_lead_minutes: set0.reminder_lead_minutes == null ? 60 : Number(set0.reminder_lead_minutes),
        ics_token: LP.uid(),
        priority_bands: { p0_max: 1, p1_max: 3, p2_max: 7 },
        demand_boost: "same_band_first",
        calendar_url: "",
        term_start: start, term_end: exam
      },
      ui: { page: "p1", semesterId: sem.id, openTaskId: null, planScale: "all",
            global: { course: "", priority: "", range: "all" },
            filterCourse: "", filterPriority: "", filterStatus: "", query: "", importPreview: null },
      diagnostics: null
    };
    LP.schedule(state);
    LP.snapshot(state);
    return state;
  };

  /* ---------- 持久化 ---------- */
  LP.store = {
    read: function () {
      var st = null;
      try {
        var raw = global.localStorage && global.localStorage.getItem(KEY);
        if (raw) st = JSON.parse(raw);
      } catch (e) { st = null; }
      if (!st || !st.tasks || !st.tasks.length) st = memory;
      if (st && st.tasks && st.tasks.length) {
        st.ui = st.ui || {};
        st.ui.openTaskId = null;
        st.ui.importPreview = null;
        LP.schedule(st);
        LP.snapshot(st);
        LP.store.write(st);
        return st;
      }
      st = LP.buildState(global.SEED || {});
      LP.store.write(st);
      return st;
    },
    write: function (st) {
      memory = st;
      try { if (global.localStorage) global.localStorage.setItem(KEY, JSON.stringify(st)); } catch (e) { /* 内存兜底 */ }
    },
    clear: function () {
      memory = null;
      try { if (global.localStorage) global.localStorage.removeItem(KEY); } catch (e) { /* noop */ }
    }
  };
  // 任何数据变更后的统一收口：重排 -> 快照 -> 落盘
  LP.commit = function (st) { LP.schedule(st); LP.snapshot(st); LP.store.write(st); };
  LP.rebuild = function (seed) {
    var st = LP.buildState(seed);
    LP.store.write(st);
    return st;
  };

  /* ---------- 查询辅助 ---------- */
  LP.pointsOf = function (st, taskId) {
    return st.task_points.filter(function (p) { return p.task_id === taskId; })
      .sort(function (a, b) { return a.sort_order - b.sort_order; });
  };
  LP.taskProgress = function (st, taskId) {
    var ps = LP.pointsOf(st, taskId);
    return { total: ps.length, done: ps.filter(function (p) { return p.done; }).length };
  };
  LP.courseOf = function (st, id) { return st.courses.filter(function (c) { return c.id === id; })[0] || null; };
  LP.requirementOf = function (st, id) { return st.requirements.filter(function (r) { return r.id === id; })[0] || null; };
  LP.activeSemester = function (st) {
    return st.semesters.filter(function (s) { return s.id === st.ui.semesterId; })[0]
      || st.semesters.filter(function (s) { return s.status === "active"; })[0]
      || st.semesters[0];
  };
  LP.isReadOnly = function (st) {
    var s = LP.activeSemester(st);
    return !!(s && s.status === "archived");
  };

  /* ---------- 建议优先级（V1 3.3） ---------- */
  LP.priorityOf = function (st, task) {
    var today = LP.today();
    var d = LP.diffDays(today, task.due_date);
    var b = st.settings.priority_bands || { p0_max: 1, p1_max: 3, p2_max: 7 };
    var band, reason;
    if (d < 0) { band = "P0"; reason = "已逾期 " + (-d) + " 天"; }
    else if (d <= b.p0_max) { band = "P0"; reason = "剩余 " + d + " 天"; }
    else if (d <= b.p1_max) { band = "P1"; reason = "剩余 " + d + " 天"; }
    else if (d <= b.p2_max) { band = "P2"; reason = "剩余 " + d + " 天"; }
    else { band = "P3"; reason = "剩余 " + d + " 天"; }
    var c = LP.courseOf(st, task.course_id);
    if (c && c.demand_level === "high") reason += " · 需求较高";
    return { band: band, reason: reason, daysLeft: d };
  };
  LP.effectivePriority = function (task) {
    return task.priority_locked && task.priority_manual ? task.priority_manual : task.priority_suggested;
  };

  /* ---------- 自动排程（V1 3.4） ---------- */
  LP.schedule = function (st) {
    var today = LP.today();
    var sem = LP.activeSemester(st);
    // 多课程共用一个学期：复习窗口覆盖到最晚的那门考试
    var semCourses = st.courses.filter(function (c) { return c.semester_id === sem.id; });
    var exam = semCourses.reduce(function (a, c) {
      return c.exam_date && c.exam_date > a ? c.exam_date : a;
    }, sem.end_date || today);
    var start = sem.start_date || today;
    var end = LP.addDays(exam, -1); // 考试当日不排
    if (LP.diffDays(start, today) > 0) start = today;
    var dates = LP.eachDay(start, end);
    var cap = Number(st.settings.daily_available_hours) || 3;
    var rank = { P0: 0, P1: 1, P2: 2, P3: 3 };

    // 建议优先级与状态推导
    st.tasks.forEach(function (t) {
      var p = LP.priorityOf(st, t);
      t.priority_suggested = p.band;
      t._reason = p.reason;
      t._daysLeft = p.daysLeft;
      var pr = LP.taskProgress(st, t.id);
      t.status = pr.total > 0 && pr.done >= pr.total ? "done" : (pr.done > 0 ? "doing" : "todo");
    });

    // 只排当前学期的任务；归档与跨学期数据不混算（A2）
    var semTaskIds = {};
    st.tasks.filter(function (t) { return t.semester_id === sem.id; })
      .forEach(function (t) { semTaskIds[t.id] = true; });
    var semTasks = st.tasks.filter(function (t) { return semTaskIds[t.id]; });
    var pending = semTasks.filter(function (t) { return t.status !== "done"; });
    pending.sort(function (a, b) {
      var ra = rank[LP.effectivePriority(a)], rb = rank[LP.effectivePriority(b)];
      if (ra !== rb) return ra - rb;
      var ca = LP.courseOf(st, a.course_id), cb = LP.courseOf(st, b.course_id);
      var da = ca && ca.demand_level === "high" ? 0 : 1;
      var db = cb && cb.demand_level === "high" ? 0 : 1;
      if (da !== db) return da - db; // 高需求课程同档内靠前
      if (a.due_date !== b.due_date) return a.due_date < b.due_date ? -1 : 1;
      var pa = LP.taskProgress(st, a.id), pb = LP.taskProgress(st, b.id);
      return (pb.total - pb.done) - (pa.total - pa.done);
    });

    var load = {};
    dates.forEach(function (d) { load[d] = 0; });
    // 手动改期并锁定的条目先占住容量，重排跳过
    var manual = (st.plan_items || []).filter(function (p) {
      return p.locked && p.source === "manual" && semTaskIds[p.task_id];
    });
    var otherPlans = (st.plan_items || []).filter(function (p) { return !semTaskIds[p.task_id]; });
    var assigned = {};
    manual.forEach(function (p) {
      var t = st.tasks.filter(function (x) { return x.id === p.task_id; })[0];
      if (!t || t.status === "done") return;
      if (load[p.planned_start] === undefined) p._outOfWindow = true;
      else load[p.planned_start] += Number(t.estimated_hours) || 0;
      assigned[p.task_id] = true;
    });

    var auto = [], overflow = [], late = [];
    pending.forEach(function (t) {
      if (assigned[t.id]) return;
      var h = Number(t.estimated_hours) || 0;
      var placed = null;
      for (var i = 0; i < dates.length; i++) {
        if (load[dates[i]] + h <= cap + 1e-9) {
          load[dates[i]] += h; placed = dates[i]; break;
        }
      }
      if (!placed) { overflow.push(t.id); return; }
      auto.push({ id: "pi-" + t.id, task_id: t.id, planned_start: placed,
                  planned_end: placed, source: "auto", locked: false });
      if (LP.diffDays(t.due_date, placed) > 0) {
        late.push({ task_id: t.id, due: t.due_date, placed: placed });
      }
    });

    st.plan_items = otherPlans.concat(manual).concat(auto);
    var totalHours = semTasks.reduce(function (s, t) { return s + (Number(t.estimated_hours) || 0); }, 0);
    var remainingHours = pending.reduce(function (s, t) { return s + (Number(t.estimated_hours) || 0); }, 0);
    var capacity = dates.length * cap;
    st.diagnostics = {
      start: start, end: end, dates: dates, cap: cap, load: load,
      capacity: LP.hours(capacity), totalHours: LP.hours(totalHours),
      remainingHours: LP.hours(remainingHours),
      buffer: LP.hours(capacity - remainingHours),
      overflow: overflow, late: late,
      overload: dates.filter(function (d) { return load[d] > cap + 1e-9; })
        .map(function (d) { return { date: d, hours: LP.hours(load[d]) }; }),
      zeroBuffer: capacity > 0 && remainingHours >= capacity,
      outOfWindow: manual.filter(function (p) { return p._outOfWindow; }).length
    };
    return st.diagnostics;
  };

  /* ---------- 每日快照（支撑累计趋势） ---------- */
  LP.snapshot = function (st) {
    var today = LP.today();
    var sem = LP.activeSemester(st);
    var ids = {};
    st.tasks.filter(function (t) { return t.semester_id === sem.id; })
      .forEach(function (t) { ids[t.id] = true; });
    var pts = st.task_points.filter(function (p) { return ids[p.task_id]; });
    var total = pts.length;
    var done = pts.filter(function (p) { return p.done; }).length;
    var pct = LP.pct(done, total);
    var hit = st.progress_snapshots.filter(function (s) {
      return s.snapshot_date === today && s.semester_id === sem.id;
    })[0];
    if (hit) { hit.total_points = total; hit.done_points = done; hit.progress_pct = pct; }
    else st.progress_snapshots.push({ semester_id: sem.id, snapshot_date: today,
                                      total_points: total, done_points: done, progress_pct: pct });
    st.progress_snapshots.sort(function (a, b) { return a.snapshot_date < b.snapshot_date ? -1 : 1; });
  };

  /* ---------- 分析指标（白名单算子） ---------- */
  LP.metrics = function (st) {
    var today = LP.today();
    var sem = LP.activeSemester(st);
    var courseIds = {};
    st.courses.filter(function (c) { return c.semester_id === sem.id; })
      .forEach(function (c) { courseIds[c.id] = true; });
    var tasks = st.tasks.filter(function (t) { return courseIds[t.course_id]; });
    var taskIds = {};
    tasks.forEach(function (t) { taskIds[t.id] = true; });
    var pts = st.task_points.filter(function (p) { return taskIds[p.task_id]; });
    var total = pts.length, done = pts.filter(function (p) { return p.done; }).length;

    var byCourse = st.courses.filter(function (c) { return courseIds[c.id]; }).map(function (c) {
      var ids = {};
      tasks.filter(function (t) { return t.course_id === c.id; }).forEach(function (t) { ids[t.id] = true; });
      var ps = pts.filter(function (p) { return ids[p.task_id]; });
      var dn = ps.filter(function (p) { return p.done; }).length;
      return { id: c.id, name: c.name, code: c.code, total: ps.length, done: dn, pct: LP.pct(dn, ps.length) };
    });

    var byRequirement = st.requirements.filter(function (r) { return courseIds[r.course_id]; })
      .sort(function (a, b) { return a.sort_order - b.sort_order; }).map(function (r) {
        var ids = {};
        tasks.filter(function (t) { return t.requirement_id === r.id; }).forEach(function (t) { ids[t.id] = true; });
        var ps = pts.filter(function (p) { return ids[p.task_id]; });
        var dn = ps.filter(function (p) { return p.done; }).length;
        var hrs = tasks.filter(function (t) { return t.requirement_id === r.id; })
          .reduce(function (s, t) { return s + (Number(t.estimated_hours) || 0); }, 0);
        return { id: r.id, title: r.title, total: ps.length, done: dn,
                 pct: LP.pct(dn, ps.length), hours: LP.hours(hrs) };
      });

    var overdue = tasks.filter(function (t) { return t.status !== "done" && t.due_date < today; });
    var dg = st.diagnostics || { dates: [], load: {}, cap: 3, overflow: [], late: [] };
    var planByTask = {};
    st.plan_items.forEach(function (p) { planByTask[p.task_id] = p; });
    var todayItems = st.plan_items.filter(function (p) { return p.planned_start === today; })
      .map(function (p) {
        var t = tasks.filter(function (x) { return x.id === p.task_id; })[0];
        return t ? { task: t, item: p, hours: Number(t.estimated_hours) || 0 } : null;
      }).filter(Boolean).sort(function (a, b) { return b.hours - a.hours; });

    var loadByDate = dg.dates.map(function (d) {
      var blocked = (st.blocked_dates || []).filter(function (b) { return b.date === d; })[0];
      return { date: d, hours: LP.hours(dg.load[d] || 0), cap: dg.cap,
               over: (dg.load[d] || 0) > dg.cap + 1e-9, blocked: blocked || null };
    });

    // 优先级 × 紧急度四象限：高优先 = P0/P1；紧急 = 剩余天数 <= 3 或已逾期
    var quadrants = [
      { key: "q1", title: "紧急且优先", desc: "剩余 3 天内或已逾期 · P0/P1", items: [] },
      { key: "q2", title: "紧急但可缓", desc: "剩余 3 天内或已逾期 · P2/P3", items: [] },
      { key: "q3", title: "优先但不急", desc: "剩余 4 天以上 · P0/P1", items: [] },
      { key: "q4", title: "常规", desc: "剩余 4 天以上 · P2/P3", items: [] }
    ];
    tasks.filter(function (t) { return t.status !== "done"; }).forEach(function (t) {
      var pri = LP.effectivePriority(t);
      var urgent = (t._daysLeft == null ? 0 : t._daysLeft) <= 3;
      var high = pri === "P0" || pri === "P1";
      var q = urgent ? (high ? quadrants[0] : quadrants[1]) : (high ? quadrants[2] : quadrants[3]);
      q.items.push(t);
    });

    // 按周分组求和（工时）
    var weekMap = {};
    st.plan_items.forEach(function (p) {
      var t = tasks.filter(function (x) { return x.id === p.task_id; })[0];
      if (!t) return;
      var k = LP.weekKey(p.planned_start);
      weekMap[k] = (weekMap[k] || 0) + (Number(t.estimated_hours) || 0);
    });
    var weeklyHours = Object.keys(weekMap).sort().map(function (k) {
      return { week: k, hours: LP.hours(weekMap[k]) };
    });

    // 偏差清单
    var deviations = [];
    (dg.late || []).forEach(function (x) {
      var t = tasks.filter(function (y) { return y.id === x.task_id; })[0];
      if (t) deviations.push({ type: "late", title: "晚于截止日", task: t.title,
        detail: "截止 " + x.due + "，安排到 " + x.placed,
        courseId: t.course_id, priority: LP.effectivePriority(t) });
    });
    (dg.overflow || []).forEach(function (id) {
      var t = tasks.filter(function (y) { return y.id === id; })[0];
      if (t) deviations.push({ type: "overflow", title: "排不进复习窗口", task: t.title,
        detail: "预估 " + t.estimated_hours + " 小时，窗口内无足够空档",
        courseId: t.course_id, priority: LP.effectivePriority(t) });
    });
    (dg.overload || []).forEach(function (x) {
      deviations.push({ type: "overload", title: "当日超载", task: x.date,
        detail: "安排 " + x.hours + " 小时，超过每日 " + dg.cap + " 小时",
        courseId: null, priority: null });
    });

    // 计划基线：按复习窗口天数线性推进（简单差值，非预测模型）
    var n = dg.dates.length;
    var elapsed = n ? Math.min(n, Math.max(0, LP.diffDays(dg.start, today) + 1)) : 0;
    var baselinePct = n ? Math.min(100, Math.round((elapsed / n) * 10000) / 100) : 0;

    var riskCount = overdue.length + (dg.overflow || []).length + (dg.late || []).length + (dg.overload || []).length;

    var out = {
      sem: sem, today: today, total: total, done: done, pct: LP.pct(done, total),
      tasksTotal: tasks.length,
      tasksDone: tasks.filter(function (t) { return t.status === "done"; }).length,
      tasksDoing: tasks.filter(function (t) { return t.status === "doing"; }).length,
      overdue: overdue, byCourse: byCourse, byRequirement: byRequirement,
      todayItems: todayItems, loadByDate: loadByDate, quadrants: quadrants,
      weeklyHours: weeklyHours, deviations: deviations, baselinePct: baselinePct,
      snapshots: st.progress_snapshots.filter(function (s) { return s.semester_id === sem.id; }),
      riskCount: riskCount,
      diagnostics: dg
    };

    // 全局筛选：驱动清单与图表；KPI 数字卡保持学期总览
    var g = (st.ui && st.ui.global) || {};
    if (g.course) {
      out.byCourse = out.byCourse.filter(function (c) { return c.id === g.course; });
      out.byRequirement = out.byRequirement.filter(function (r) {
        var rr = LP.requirementOf(st, r.id);
        return rr && rr.course_id === g.course;
      });
      out.todayItems = out.todayItems.filter(function (x) { return x.task.course_id === g.course; });
      out.quadrants.forEach(function (q) {
        q.items = q.items.filter(function (t) { return t.course_id === g.course; });
      });
      out.deviations = out.deviations.filter(function (d) { return !d.courseId || d.courseId === g.course; });
    }
    if (g.priority) {
      out.todayItems = out.todayItems.filter(function (x) {
        return LP.effectivePriority(x.task) === g.priority;
      });
      out.quadrants.forEach(function (q) {
        q.items = q.items.filter(function (t) { return LP.effectivePriority(t) === g.priority; });
      });
      out.deviations = out.deviations.filter(function (d) { return !d.priority || d.priority === g.priority; });
    }
    if (g.range === "week") out.loadByDate = out.loadByDate.slice(0, 7);

    // 今日建议按课程汇总：只给课程与任务总结，不展开任务标题与任务点
    var tgMap = {}, tgOrder = [];
    out.todayItems.forEach(function (x) {
      var cid = x.task.course_id;
      if (!tgMap[cid]) {
        var c = st.courses.filter(function (y) { return y.id === cid; })[0] || {};
        tgMap[cid] = { id: cid, name: c.name || "未命名课程", code: c.code || "",
          taskCount: 0, hours: 0, donePoints: 0, totalPoints: 0, reqIds: {} };
        tgOrder.push(cid);
      }
      var g2 = tgMap[cid];
      g2.taskCount += 1;
      g2.hours += x.hours;
      var pr = LP.taskProgress(st, x.task.id);
      g2.donePoints += pr.done;
      g2.totalPoints += pr.total;
      g2.reqIds[x.task.requirement_id] = true;
    });
    out.todayByCourse = tgOrder.map(function (cid) {
      var g2 = tgMap[cid];
      return { id: g2.id, name: g2.name, code: g2.code, taskCount: g2.taskCount,
        hours: LP.hours(g2.hours), donePoints: g2.donePoints, totalPoints: g2.totalPoints,
        pct: LP.pct(g2.donePoints, g2.totalPoints), moduleCount: Object.keys(g2.reqIds).length };
    });
    return out;
  };

  /* ---------- 导入校验 ---------- */
  LP.validateImport = function (obj) {
    var errors = [], modules = 0, taskCount = 0, pointCount = 0, hourSum = 0;
    if (!obj || typeof obj !== "object" || Array.isArray(obj)) errors.push("文件内容不是有效的对象");
    else {
      if (typeof obj.semester !== "string" || !obj.semester.trim()) errors.push("缺少学期名称");
      if (!obj.course || !obj.course.name) errors.push("缺少课程名称");
      if (!Array.isArray(obj.requirements) || !obj.requirements.length) errors.push("缺少考试范围列表");
      else {
        modules = obj.requirements.length;
        obj.requirements.forEach(function (r, i) {
          if (!r.title) errors.push("第 " + (i + 1) + " 个范围缺少标题");
          if (!Array.isArray(r.tasks) || !r.tasks.length) errors.push("第 " + (i + 1) + " 个范围没有任务");
          else r.tasks.forEach(function (t, j) {
            taskCount++;
            var tag = "范围 " + (i + 1) + " / 任务 " + (j + 1);
            if (!t.title) errors.push(tag + " 缺少标题");
            if (!/^\d{4}-\d{2}-\d{2}$/.test(t.due_date || "")) errors.push(tag + " 的截止日期格式应为 YYYY-MM-DD");
            if (typeof t.estimated_hours !== "number" || isNaN(t.estimated_hours)) errors.push(tag + " 缺少预估工时");
            else hourSum += t.estimated_hours;
            if (!Array.isArray(t.points) || !t.points.length) errors.push(tag + " 没有任务点");
            else pointCount += t.points.length;
          });
        });
      }
    }
    return {
      ok: errors.length === 0, errors: errors,
      summary: { modules: modules, tasks: taskCount, points: pointCount, hours: LP.hours(hourSum) },
      preview: (obj && Array.isArray(obj.requirements) ? obj.requirements.slice(0, 3) : [])
    };
  };

  global.LP = LP;
})(window);
