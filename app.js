/* 学习进度规划 · 界面与交互
   作者：FortuiTy Liu ｜ 2026-12-10
   页面：P1 工作台 / P2 学期与课程 / P3 任务 / P4 计划 / P5 分析 / P6 设置 */
(function () {
  "use strict";

  var st = LP.store.read();
  st.ui.global = st.ui.global || { course: "", priority: "", range: "all" };
  var $ = function (s) { return document.querySelector(s); };
  var esc = LP.esc;
  var NAV = [
    { k: "p1", t: "工作台", i: "grid" },
    { k: "p2", t: "学期与课程", i: "book" },
    { k: "p3", t: "任务", i: "list" },
    { k: "p4", t: "计划", i: "calendar" },
    { k: "p5", t: "分析", i: "chart" },
    { k: "p6", t: "设置", i: "settings" }
  ];
  var PRIS = ["P0", "P1", "P2", "P3"];
  var toastTimer = null;

  function icon(n, cls) {
    return '<svg class="ic ' + (cls || "") + '" aria-hidden="true"><use href="#i-' + n + '"></use></svg>';
  }
  function fmt(iso) { return iso ? iso.slice(5).replace("-", "/") : "—"; }
  function toast(msg) {
    var el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove("show"); }, 2200);
  }
  function editable() {
    if (LP.isReadOnly(st)) { toast("这个学期已归档，不能修改"); return false; }
    return true;
  }
  function commit() { LP.commit(st); LP.cloud.schedulePush(st); render(); }
  function semCourse(sem) {
    return st.courses.filter(function (c) { return c.semester_id === sem.id; })[0] || null;
  }
  function semCourses(sem) {
    return st.courses.filter(function (c) { return c.semester_id === sem.id; });
  }
  function courseKey(c) {
    return String((c && (c.code || c.name)) || "").trim();
  }
  /* 导入去向：同名学期复用；学期内同代码/同名的课程视为同一门，只更新它 */
  function importTarget(obj) {
    var o = obj || {};
    var c0 = o.course || {};
    var semName = typeof o.semester === "string" ? o.semester : "";
    var key = courseKey(c0);
    var existing = st.semesters.filter(function (s) { return s.name === semName; })[0] || null;
    var same = null;
    if (existing && key) {
      same = st.courses.filter(function (c) {
        return c.semester_id === existing.id && courseKey(c) === key;
      })[0] || null;
    }
    return { existing: existing, same: same, key: key,
             semesterName: semName, courseName: String(c0.name || "") };
  }
  function priText(t) {
    var p = LP.effectivePriority(t);
    return t.priority_locked && t.priority_manual ? p + " 手动" : p + " 建议";
  }
  function pointRow(p) {
    return '<div class="point-row ' + (p.done ? "done" : "") + '">' +
      '<button class="check ' + (p.done ? "on" : "") + '" data-act="toggle-point" data-id="' + esc(p.id) +
      '" aria-label="勾选任务点">' + icon("check") + "</button>" +
      '<div class="txt">' + esc(p.title) + "</div></div>";
  }
  function riskRow(o) {
    return '<div class="risk-row">' + icon("alert", "ic-sm") +
      '<div class="r-text"><div class="flag">' + esc(o.text) + "</div>" +
      '<div class="r-detail">' + esc(o.detail) + "</div></div></div>";
  }
  function bar(pct) {
    return '<div class="bar"><i style="width:' + Math.max(0, Math.min(100, pct)) + '%"></i></div>';
  }

  /* ---------------- 导航与学期切换 ---------------- */
  function renderNav() {
    $("#nav").innerHTML = NAV.map(function (n) {
      return '<button class="nav-item ' + (st.ui.page === n.k ? "active" : "") +
        '" data-act="nav" data-k="' + n.k + '">' + icon(n.i) + "<span>" + n.t + "</span></button>";
    }).join("");
    $("#semesterSelect").innerHTML = st.semesters.map(function (s) {
      return '<option value="' + esc(s.id) + '"' + (s.id === st.ui.semesterId ? " selected" : "") + ">" +
        esc(s.name) + (s.status === "archived" ? " · 已归档" : "") + "</option>";
    }).join("");
  }

  function renderFilterBar() {
    var g = st.ui.global;
    var sem = LP.activeSemester(st);
    var courses = st.courses.filter(function (c) { return c.semester_id === sem.id; });
    $("#filterbar").innerHTML = '<div class="fb-inner">' +
      '<span class="fb-label">筛选</span>' +
      '<select data-act="g-course" aria-label="课程"><option value="">全部课程</option>' +
      courses.map(function (c) {
        return '<option value="' + esc(c.id) + '"' + (g.course === c.id ? " selected" : "") + ">" +
          esc(c.name) + "</option>";
      }).join("") + "</select>" +
      '<select data-act="g-priority" aria-label="优先级"><option value="">全部优先级</option>' +
      PRIS.map(function (p) {
        return '<option value="' + p + '"' + (g.priority === p ? " selected" : "") + ">" + p + "</option>";
      }).join("") + "</select>" +
      '<select data-act="g-range" aria-label="时间"><option value="all"' +
      (g.range === "all" ? " selected" : "") + ">全部日期</option>" +
      '<option value="week"' + (g.range === "week" ? " selected" : "") + ">前 7 天</option></select>" +
      '<button class="link link-muted fb-clear" data-act="g-clear">清除筛选</button></div>';
  }

  function emptySemester(title) {
    return '<div class="page-head"><div><h1>' + title + "</h1>" +
      '<div class="sub">这个学期还没有课程</div></div></div>' +
      '<div class="empty">在「设置」里导入这个学期的课程数据后，这里会显示内容。</div>';
  }

  /* ---------------- P1 工作台 ---------------- */
  function pageP1(m) {
    var courses = semCourses(m.sem);
    var exams = courses.map(function (c) { return c.exam_date; }).filter(Boolean).sort();
    var exam = exams[0] || m.sem.end_date; // 多课程时取最近的一门考试
    var left = LP.diffDays(m.today, exam);
    var kpi = [
      { v: m.pct, u: "%", label: "已完成 " + m.done + " / " + m.total + " 个任务点" },
      { v: m.overdue.length, u: "", label: "超过截止日仍未完成", alert: m.overdue.length > 0 },
      { v: m.todayItems.length, u: "", label: "今日建议 · 共 " +
        LP.hours(m.todayItems.reduce(function (s, x) { return s + x.hours; }, 0)) + " 小时" },
      { v: m.riskCount, u: "", label: "需要注意的事项", alert: m.riskCount > 0 }
    ];

    var html = '<div class="page-head"><div><h1>工作台</h1>' +
      '<div class="sub">' + esc(m.sem.name) +
      (courses.length > 1 ? " · 共 " + courses.length + " 门课程 · 距最近考试 " : " · 距考试 ") +
      (left >= 0 ? left + " 天" : "已过 " + (-left) + " 天") +
      "</div></div></div>";

    html += '<div class="kpi-row">' + kpi.map(function (k) {
      return '<div class="kpi ' + (k.alert ? "is-alert" : "") + '">' +
        '<div class="kpi-value">' + k.v + (k.u ? '<span class="unit">' + k.u + "</span>" : "") + "</div>" +
        '<div class="kpi-label">' + esc(k.label) + "</div></div>";
    }).join("") + "</div>";

    // 今日建议：按课程汇总，只显示课程与任务总结，不展开任务细节
    html += '<div class="section"><div class="section-head"><h2>今日建议</h2>' +
      '<span class="hint">' + fmt(m.today) + " · 按当前计划生成</span></div>";
    if (!m.todayByCourse.length) html += '<div class="empty">今天没有安排任务。</div>';
    else html += m.todayByCourse.map(function (g) {
      return '<div class="today-group"><div class="row"><div class="row-main">' +
        '<div class="row-title">' + esc(g.name) + "</div>" +
        '<div class="row-note">今日 ' + g.taskCount + " 个任务 · 共 " + g.hours +
        " 小时 · 涉及 " + g.moduleCount + " 个模块 · 任务点 " +
        g.donePoints + " / " + g.totalPoints + "</div></div>" +
        '<div class="row-side">' +
        '<button class="link link-muted" data-act="go-course-tasks" data-id="' + esc(g.id) + '">查看任务' +
        icon("chevron", "ic-sm") + "</button></div></div>" +
        bar(g.pct) + "</div>";
    }).join("");
    html += "</div>";

    // 课程进度
    var r = 46, c = 2 * Math.PI * r, off = c * (1 - m.pct / 100);
    html += '<div class="section"><div class="section-head"><h2>课程进度</h2>' +
      '<span class="hint">按已勾选任务点计算，不加权</span></div>' +
      '<div class="ring-wrap"><svg class="ring" viewBox="0 0 108 108" aria-label="完成率">' +
      '<circle class="ring-bg" cx="54" cy="54" r="' + r + '"></circle>' +
      '<circle class="ring-fg" cx="54" cy="54" r="' + r + '" stroke-dasharray="' + c.toFixed(1) +
      '" stroke-dashoffset="' + off.toFixed(1) + '"></circle>' +
      '<text class="ring-text" x="54" y="54" text-anchor="middle">' + m.pct + "%</text>" +
      '<text class="ring-sub" x="54" y="72" text-anchor="middle">已完成</text></svg>' +
      '<div style="flex:1"><div class="progress-list">' +
      m.byRequirement.map(function (q) {
        return '<div class="progress-item"><div class="top"><span class="name">' + esc(q.title) +
          '</span><span class="tiny">' + q.done + " / " + q.total + "</span></div>" + bar(q.pct) + "</div>";
      }).join("") + "</div></div></div></div>";

    // 需要注意
    var risks = [];
    m.overdue.forEach(function (t) {
      risks.push({ text: "逾期 · " + t.title, detail: "截止 " + t.due_date + "，仍未完成" });
    });
    (m.diagnostics.overflow || []).forEach(function (id) {
      var t = st.tasks.filter(function (x) { return x.id === id; })[0];
      if (t) risks.push({ text: "排不进复习窗口 · " + t.title,
        detail: "预估 " + t.estimated_hours + " 小时，窗口内没有足够空档" });
    });
    (m.diagnostics.late || []).forEach(function (x) {
      var t = st.tasks.filter(function (y) { return y.id === x.task_id; })[0];
      if (t) risks.push({ text: "晚于截止 · " + t.title,
        detail: "截止 " + x.due + "，安排到 " + x.placed });
    });
    (m.diagnostics.overload || []).forEach(function (x) {
      risks.push({ text: "当日超载 · " + x.date, detail: "安排 " + x.hours + " 小时，超过每日上限" });
    });
    if (m.diagnostics.zeroBuffer) {
      risks.push({ text: "复习窗口没有缓冲", detail: "窗口容量 " + m.diagnostics.capacity +
        " 小时，任务合计 " + m.diagnostics.remainingHours + " 小时" });
    }
    html += '<div class="section"><div class="section-head"><h2>需要注意</h2>' +
      '<span class="hint">只列出异常，不自动调整</span></div>';
    html += risks.length ? risks.map(riskRow).join("") : '<div class="empty">暂无需要注意的事项。</div>';
    html += "</div>";
    return html;
  }

  /* ---------------- P2 学期与课程 ---------------- */
  function pageP2(m) {
    var courses = semCourses(m.sem);
    var ro = LP.isReadOnly(st);
    var html = '<div class="page-head"><div><h1>学期与课程</h1>' +
      '<div class="sub">按学期分开管理；归档后只读</div></div></div>';
    if (ro) html += '<div class="readonly-note">' + icon("lock", "ic-sm") +
      "这个学期已归档，内容只读。</div>";

    html += '<div class="section"><div class="section-head"><h2>学期</h2>' +
      '<button class="link" data-act="go-import">' + icon("upload", "ic-sm") + "导入新学期课程</button></div>";
    html += '<div class="rows">' + st.semesters.map(function (s) {
      return '<div class="row"><div class="row-main"><div class="row-title">' + esc(s.name) +
        (s.id === m.sem.id ? " · 当前" : "") + "</div>" +
        '<div class="row-note">' + s.start_date + " 至 " + s.end_date +
        (s.status === "archived" ? " · 已归档，只读" : " · 进行中") + "</div></div>" +
        '<div class="row-side">' +
        (s.id === m.sem.id ? "" :
          '<button class="link link-muted" data-act="switch-sem" data-id="' + esc(s.id) + '">切换</button>') +
        (s.status === "archived"
          ? '<button class="btn" data-act="unarchive" data-id="' + esc(s.id) + '">恢复为进行中</button>'
          : '<button class="btn" data-act="archive" data-id="' + esc(s.id) + '"' + (ro ? " disabled" : "") + '>' +
            icon("archive", "ic-sm") + "归档</button>") +
        "</div></div>";
    }).join("") + "</div></div>";

    if (!courses.length) return html + '<div class="empty">这个学期还没有课程。</div>';
    var dis = ro ? " disabled" : "";
    var multi = courses.length > 1;
    html += '<div class="section"><div class="section-head"><h2>课程</h2>' +
      '<span class="hint">' + (multi ? courses.length + " 门" : esc(courses[0].code || "")) + "</span></div>";
    if (!multi) {
      var c0 = courses[0];
      html += '<div class="setting-row"><div><div class="label">' + esc(c0.name) + "</div>" +
        '<div class="desc">' + esc(c0.scope_note || "考试范围：全部学习过的内容") + "</div></div></div>" +
        '<div class="setting-row"><div><div class="label">考试日期</div>' +
        '<div class="desc">安排与分析按这个日期计算</div></div><div class="control">' +
        '<input type="date" data-act="set-exam" data-id="' + esc(c0.id) + '" value="' +
        esc(c0.exam_date || "") + '"' + dis + "></div></div>" +
        '<div class="setting-row"><div><div class="label">课程需求</div>' +
        '<div class="desc">较高的需求会让任务在同一优先级内排在前面</div></div><div class="control">' +
        '<select data-act="set-demand" data-id="' + esc(c0.id) + '"' + dis + '>' +
        '<option value="normal"' + (c0.demand_level === "normal" ? " selected" : "") + ">默认</option>" +
        '<option value="high"' + (c0.demand_level === "high" ? " selected" : "") + ">需求较高</option>" +
        "</select></div></div>";
    } else {
      html += courses.map(function (c) {
        return '<div class="setting-row"><div><div class="label">' + esc(c.name) + "</div>" +
          '<div class="desc">' + esc(c.code || "—") + " · " +
          esc(c.scope_note || "考试范围：全部学习过的内容") + "</div></div>" +
          '<div class="control"><span class="tiny">考试</span>' +
          '<input type="date" data-act="set-exam" data-id="' + esc(c.id) + '" value="' +
          esc(c.exam_date || "") + '"' + dis + '>' +
          '<select data-act="set-demand" data-id="' + esc(c.id) + '"' + dis + '>' +
          '<option value="normal"' + (c.demand_level === "normal" ? " selected" : "") + ">默认</option>" +
          '<option value="high"' + (c.demand_level === "high" ? " selected" : "") + ">需求较高</option>" +
          "</select></div></div>";
      }).join("");
    }
    html += "</div>";

    // 考试范围
    html += '<div class="section"><div class="section-head"><h2>考试范围</h2>' +
      '<span class="hint">' + m.byRequirement.length + " 个模块</span></div>";
    html += '<div class="rows">' + m.byRequirement.map(function (q) {
      var ts = st.tasks.filter(function (t) { return t.requirement_id === q.id; });
      var qc = multi ? st.courses.filter(function (c) { return c.id === q.course_id; })[0] : null;
      return '<div class="row"><div class="row-main"><div class="row-title">' + esc(q.title) + "</div>" +
        '<div class="row-note">' + (qc ? esc(qc.name) + " · " : "") + ts.length + " 个任务 · " + q.total + " 个任务点 · " + q.hours +
        ' 小时</div><div style="margin-top:9px;max-width:340px">' + bar(q.pct) + "</div></div>" +
        '<div class="row-side"><span class="row-num">' + q.pct + "%</span></div></div>";
    }).join("") + "</div></div>";

    // 资料清单
    var gc = st.ui.global ? st.ui.global.course : "";
    var mats = st.materials.filter(function (x) {
      return x.semester_id === m.sem.id && (!gc || x.course_id === gc);
    });
    html += '<div class="section"><div class="section-head"><h2>资料清单</h2>' +
      '<span class="hint">仅登记名称，不上传文件</span></div>';
    html += mats.length ? '<div class="rows">' + mats.map(function (x) {
      return '<div class="row material-row"><span class="code">' + esc(x.code || "—") + "</span>" +
        '<div class="row-main"><div class="row-title">' + esc(x.title) + "</div>" +
        (x.note ? '<div class="row-note">' + esc(x.note) + "</div>" : "") + "</div>" +
        '<div class="row-side">' + (x.slides ? '<span class="tiny">' + x.slides + " 页</span>" : "") +
        (x.file_url ? '<a class="link" href="' + esc(x.file_url) + '" target="_blank" rel="noopener">' +
          icon("external", "ic-sm") + "打开</a>" : "") + "</div></div>";
    }).join("") + "</div>" : '<div class="empty">没有登记资料。</div>';
    html += "</div>";
    return html;
  }

  /* ---------------- P3 任务 ---------------- */
  function pageP3(m) {
    var ro = LP.isReadOnly(st);
    var ui = st.ui;
    var tasks = st.tasks.filter(function (t) { return t.semester_id === m.sem.id; });
    if (ui.filterCourse) tasks = tasks.filter(function (t) { return t.course_id === ui.filterCourse; });
    if (ui.filterPriority) tasks = tasks.filter(function (t) { return LP.effectivePriority(t) === ui.filterPriority; });
    if (ui.filterStatus) tasks = tasks.filter(function (t) { return t.status === ui.filterStatus; });
    if (ui.query) {
      var q = ui.query.toLowerCase();
      tasks = tasks.filter(function (t) { return t.title.toLowerCase().indexOf(q) >= 0; });
    }
    var planMap = {};
    st.plan_items.forEach(function (p) { planMap[p.task_id] = p; });

    var html = '<div class="page-head"><div><h1>任务</h1>' +
      '<div class="sub">' + tasks.length + " / " + m.tasksTotal + " 个任务</div></div>" +
      '<div class="head-actions"><button class="btn btn-primary" data-act="new-task"' +
      (ro ? " disabled" : "") + ">" + icon("plus", "ic-sm") + "新建任务</button></div></div>";

    html += '<div class="inline-form" style="margin-bottom:8px">' +
      '<label class="field"><span>课程</span><select data-act="filter-course"><option value="">全部</option>' +
      st.courses.filter(function (c) { return c.semester_id === m.sem.id; }).map(function (c) {
        return '<option value="' + esc(c.id) + '"' + (ui.filterCourse === c.id ? " selected" : "") + ">" +
          esc(c.name) + "</option>";
      }).join("") + "</select></label>" +
      '<label class="field"><span>优先级</span><select data-act="filter-priority"><option value="">全部</option>' +
      PRIS.map(function (p) {
        return '<option value="' + p + '"' + (ui.filterPriority === p ? " selected" : "") + ">" + p + "</option>";
      }).join("") + "</select></label>" +
      '<label class="field"><span>状态</span><select data-act="filter-status">' +
      '<option value="">全部</option>' +
      [["todo", "待办"], ["doing", "进行中"], ["done", "已完成"]].map(function (x) {
        return '<option value="' + x[0] + '"' + (ui.filterStatus === x[0] ? " selected" : "") + ">" + x[1] + "</option>";
      }).join("") + "</select></label>" +
      '<label class="field"><span>搜索</span><input type="text" data-act="filter-query" value="' +
      esc(ui.query) + '" placeholder="任务名称"></label></div>';

    html += '<div class="table-wrap"><table><thead><tr>' +
      "<th>任务</th><th>范围</th><th>截止</th><th class=\"num\">工时</th><th>进度</th>" +
      "<th>优先级</th><th>安排</th><th></th></tr></thead><tbody>";
    html += tasks.map(function (t) {
      var pr = LP.taskProgress(st, t.id);
      var req = LP.requirementOf(st, t.requirement_id);
      var p = planMap[t.id];
      return '<tr><td>' + esc(t.title) + "</td>" +
        '<td class="tiny">' + esc(req ? req.title.replace(/^R\d+\s*/, "") : "—") + "</td>" +
        "<td>" + fmt(t.due_date) + (t.status !== "done" && t.due_date < m.today ?
          ' <span class="flag">' + icon("alert", "ic-sm") + "逾期</span>" : "") + "</td>" +
        '<td class="num">' + t.estimated_hours + "</td>" +
        '<td style="min-width:110px"><div class="tiny" style="margin-bottom:6px">' + pr.done + " / " + pr.total +
        "</div>" + bar(LP.pct(pr.done, pr.total)) + "</td>" +
        '<td><span class="pri ' + (t.priority_locked && t.priority_manual ? "pri-locked" : "") + '">' +
        priText(t) + "</span></td>" +
        '<td class="tiny">' + (p ? fmt(p.planned_start) + (p.locked ? " · 已锁定" : "") : "—") + "</td>" +
        '<td><button class="link link-muted" data-act="open-task" data-id="' + esc(t.id) + '">打开' +
        icon("chevron", "ic-sm") + "</button></td></tr>";
    }).join("");
    html += "</tbody></table></div>";
    if (!tasks.length) html += '<div class="empty">没有符合条件的任务。</div>';
    return html;
  }

  /* ---------------- P4 计划 ---------------- */
  function pageP4(m) {
    var ro = LP.isReadOnly(st);
    var dg = m.diagnostics;
    var allDates = dg.dates;
    var scale = (st.ui.global && st.ui.global.range) || "all";
    var dates = scale === "week" ? allDates.slice(0, 7) : allDates;
    var tasks = st.tasks.filter(function (t) { return t.semester_id === m.sem.id; });
    var planMap = {};
    st.plan_items.forEach(function (p) { planMap[p.task_id] = p; });
    var lateIds = {};
    (dg.late || []).forEach(function (x) { lateIds[x.task_id] = true; });

    var html = '<div class="page-head"><div><h1>计划</h1>' +
      '<div class="sub">复习窗口 ' + dg.start + " 至 " + dg.end + " · 每日 " + dg.cap +
      " 小时</div></div></div>";

    // 甘特
    html += '<div class="section"><div class="section-head"><h2>时间安排</h2>' +
      '<span class="hint">拖动条形可改期并锁定</span></div>';
    html += '<div class="gantt-scroll"><table class="gantt"><thead><tr><th class="task-col">任务</th>' +
      dates.map(function (d) {
        var b = (st.blocked_dates || []).filter(function (x) { return x.date === d; })[0];
        return '<th class="date-col ' + (d === m.today ? "is-today" : "") + (b ? " is-blocked" : "") + '">' +
          fmt(d) + (b ? "<br><span class=\"tiny\">" + esc(b.note.split(" ")[0]) + "</span>" : "") + "</th>";
      }).join("") + "</tr></thead><tbody>";
    html += tasks.map(function (t) {
      var p = planMap[t.id];
      var cells = dates.map(function (d) {
        var inner = "";
        if (p && p.planned_start === d) {
          var manual = p.source === "manual" && p.locked;
          inner = '<span class="gantt-bar ' + (manual ? "manual " : "") +
            (lateIds[t.id] ? "late" : "") + '" draggable="' + (ro ? "false" : "true") +
            '" data-task-id="' + esc(t.id) + '" title="' + esc(t.title) + '">' +
            (manual ? icon("lock", "ic-sm") : icon("grip", "ic-sm")) +
            LP.effectivePriority(t) + " · " + t.estimated_hours + "h</span>";
        }
        return '<td class="day-cell" data-date="' + d + '">' + inner + "</td>";
      }).join("");
      return '<tr><td class="task-cell"><div class="row-title">' + esc(t.title) + "</div></td>" + cells + "</tr>";
    }).join("");
    html += "</tbody></table></div></div>";

    // 每日负载
    var cap = dg.cap;
    var maxH = Math.max(cap, Math.max.apply(null, [0].concat(m.loadByDate.map(function (x) { return x.hours; }))));
    html += '<div class="section"><div class="section-head"><h2>每日负载</h2>' +
      '<span class="hint">虚线为每日可用时长</span></div>' +
      '<div class="load-chart"><div class="cap-line" style="bottom:' +
      (Math.round((cap / maxH) * 100)) + '%"></div>' +
      '<span class="cap-label" style="bottom:' + (Math.round((cap / maxH) * 100)) + '%">' + cap + "h</span>" +
      m.loadByDate.map(function (x) {
        return '<div class="load-col"><span class="val ' + (x.over ? "over" : "") + '">' + x.hours + "</span>" +
          '<div class="load-bar ' + (x.over ? "over" : "") + '" style="height:' +
          (Math.round((x.hours / maxH) * 100)) + '%"></div>' +
          '<span class="day ' + (x.blocked ? "blocked" : "") + '">' + fmt(x.date) + "</span></div>";
      }).join("") + "</div>";
    html += '<div class="rows" style="margin-top:14px">' +
      m.loadByDate.filter(function (x) { return x.over || x.blocked; }).map(function (x) {
        return '<div class="row"><div class="row-main"><div class="row-title">' + fmt(x.date) +
          (x.blocked ? " · " + esc(x.blocked.note) : "") + "</div></div>" +
          '<div class="row-side">' + (x.over ? '<span class="flag">' + icon("alert", "ic-sm") +
            "超载 " + (LP.hours(x.hours - x.cap)) + " 小时</span>" :
            '<span class="flag flag-plain">有日程安排</span>') + "</div></div>";
      }).join("") + "</div></div>";

    // 安排诊断
    var dev = m.deviations;
    html += '<div class="section"><div class="section-head"><h2>安排结果</h2>' +
      '<span class="hint">只提醒，不自动调整</span></div>';
    html += '<div class="kpi-row" style="margin-bottom:18px">' +
      [["窗口容量", dg.capacity + " h"], ["任务合计", dg.remainingHours + " h"],
       ["缓冲", dg.buffer + " h"], ["占用天数", m.loadByDate.filter(function (x) { return x.hours > 0; }).length + " 天"]]
      .map(function (x) {
        return '<div class="kpi"><div class="kpi-value" style="font-size:24px">' + x[1] +
          '</div><div class="kpi-label">' + x[0] + "</div></div>";
      }).join("") + "</div>";
    html += dev.length ? '<div class="rows">' + dev.map(function (d) {
      return '<div class="row"><div class="row-main"><div class="row-title">' + esc(d.task) + "</div>" +
        '<div class="row-note">' + esc(d.detail) + "</div></div>" +
        '<div class="row-side"><span class="flag">' + icon("alert", "ic-sm") + esc(d.title) + "</span></div></div>";
    }).join("") + "</div>" : '<div class="empty">没有安排偏差。</div>';
    html += "</div>";

    // 日历订阅
    var url = st.settings.calendar_url || "";
    html += '<div class="section"><div class="section-head"><h2>日历订阅</h2></div>' +
      '<div class="setting-row"><div><div class="label">订阅链接</div>' +
      '<div class="desc">在日历里订阅一次，任务改期后会自动更新</div></div>' +
      '<div class="control"><input type="text" class="readout" readonly value="' + esc(url || "订阅链接尚未生成") + '">' +
      '<button class="btn" data-act="copy-calendar"' + (url ? "" : " disabled") + ">" + icon("copy", "ic-sm") +
      "复制</button>" + '<button class="btn" data-act="reset-token"' + (url ? "" : " disabled") + ">" +
      icon("refresh", "ic-sm") + "重置令牌</button></div></div>" +
      '<div class="tiny" style="margin-top:10px">订阅是单向的：日历里的改动不会写回计划。</div></div>';
    return html;
  }

  /* ---------------- P5 分析 ---------------- */
  function trendSvg(m) {
    var W = 680, H = 168, pad = 30;
    var dates = m.diagnostics.dates || [];
    var n = Math.max(1, dates.length - 1);
    function xOf(d) {
      var i = dates.indexOf(d);
      if (i < 0) i = Math.max(0, LP.diffDays(m.diagnostics.start, d));
      return pad + (W - 2 * pad) * (Math.min(i, n) / n);
    }
    function yOf(p) { return H - pad - (H - 2 * pad) * (p / 100); }
    var base = "M" + pad + "," + yOf(0) + " L" + (W - pad) + "," + yOf(100);
    var pts = m.snapshots.map(function (s) {
      return { x: xOf(s.snapshot_date), y: yOf(s.progress_pct), p: s.progress_pct, d: s.snapshot_date };
    });
    var line = pts.length > 1 ? '<polyline class="actual" points="' +
      pts.map(function (p) { return p.x.toFixed(1) + "," + p.y.toFixed(1); }).join(" ") + '"></polyline>' : "";
    var dots = pts.map(function (p) {
      return '<circle class="dot" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="3.5"></circle>';
    }).join("");
    return '<svg class="chart-svg" viewBox="0 0 ' + W + " " + H + '" preserveAspectRatio="none">' +
      '<line class="axis" x1="' + pad + '" y1="' + (H - pad) + '" x2="' + (W - pad) + '" y2="' + (H - pad) + '"></line>' +
      '<line class="axis" x1="' + pad + '" y1="' + pad + '" x2="' + pad + '" y2="' + (H - pad) + '"></line>' +
      '<path class="baseline" d="' + base + '"></path>' + line + dots +
      '<text x="4" y="' + (pad + 4) + '">100%</text>' +
      '<text x="6" y="' + (H - pad + 4) + '">0%</text>' +
      '<text x="' + (W - pad - 10) + '" y="' + (H - 8) + '">考试</text></svg>';
  }

  function pageP5(m) {
    var html = '<div class="page-head"><div><h1>分析</h1>' +
      '<div class="sub">' + esc(m.sem.name) + " · 只按已记录的数据计算</div></div></div>";

    html += '<div class="section"><div class="section-head"><h2>累计完成</h2>' +
      '<span class="hint">实际完成率与按天数推进的对照</span></div>' +
      '<div class="chart-box">' + trendSvg(m) +
      '<div class="legend"><span><i></i>实际完成</span><span><i class="base"></i>按复习窗口天数推进的对照</span></div>' +
      (m.snapshots.length <= 1 ? '<div class="hint" style="margin-top:12px">连续记录后才能画出折线，目前只有今天的记录。</div>' : "") +
      "</div></div>";

    html += '<div class="section"><div class="section-head"><h2>课程进度对比</h2></div>' +
      m.byCourse.map(function (c) {
        return '<div class="hbar-row"><span class="label">' + esc(c.name) + "</span>" + bar(c.pct) +
          '<span class="pct">' + c.pct + "%</span></div>";
      }).join("") + "</div>";

    html += '<div class="section"><div class="section-head"><h2>每周安排工时</h2>' +
      '<span class="hint">按计划条目求和</span></div>';
    var maxW = Math.max.apply(null, [1].concat(m.weeklyHours.map(function (w) { return w.hours; })));
    html += '<div class="week-bars">' + m.weeklyHours.map(function (w) {
      return '<div class="week-col"><span class="wv">' + w.hours + " h</span>" +
        '<div class="wb" style="height:' + Math.round((w.hours / maxW) * 82) + '%"></div>' +
        '<span class="wl">' + fmt(w.week) + " 起</span></div>";
    }).join("") + "</div></div>";

    html += '<div class="section"><div class="section-head"><h2>优先级与紧急度</h2>' +
      '<span class="hint">未完成任务 · 紧急指剩余 3 天内或已逾期</span></div>' +
      '<div class="quad">' + m.quadrants.map(function (q) {
        return '<div class="quad-cell"><h3>' + q.title + '</h3><div class="desc">' + q.desc + "</div>" +
          '<div class="count">' + q.items.length + "</div><ul>" +
          q.items.slice(0, 4).map(function (t) { return "<li>" + esc(t.title) + "</li>"; }).join("") +
          (q.items.length > 4 ? '<li>还有 ' + (q.items.length - 4) + " 项</li>" : "") +
          "</ul></div>";
      }).join("") + "</div></div>";

    html += '<div class="section"><div class="section-head"><h2>偏差清单</h2></div>' +
      (m.deviations.length ? '<div class="rows">' + m.deviations.map(function (d) {
        return '<div class="row"><div class="row-main"><div class="row-title">' + esc(d.task) + "</div>" +
          '<div class="row-note">' + esc(d.detail) + "</div></div>" +
          '<div class="row-side"><span class="flag">' + icon("alert", "ic-sm") + esc(d.title) + "</span></div></div>";
      }).join("") + "</div>" : '<div class="empty">没有偏差。</div>') + "</div>";

    html += '<div class="section"><div class="section-head"><h2>计算口径</h2></div>' +
      '<div class="muted">进度 = 已勾选任务点 ÷ 总任务点，不加权。累计完成按每日记录绘制，' +
      "对照线按复习窗口天数线性推进。仅使用计数、占比、累计、分组、排序与差值，不做预测；" +
      "归档学期与当前学期分开计算，不混算。</div></div>";
    return html;
  }

  /* ---------------- P6 设置 ---------------- */
  function pageP6(m) {
    var s = st.settings;
    var ro = LP.isReadOnly(st);
    var dis = ro ? " disabled" : "";
    var pv = st.ui.importPreview;
    var html = '<div class="page-head"><div><h1>设置</h1>' +
      '<div class="sub">' + esc(m.sem.name) + "</div></div></div>";

    html += '<div class="section"><div class="section-head"><h2>学习计划</h2></div>' +
      '<div class="setting-row"><div><div class="label">每日可用学习时长</div>' +
      '<div class="desc">改动后会重新安排任务</div></div><div class="control">' +
      '<input type="number" step="0.5" min="0.5" max="16" data-act="set-daily" value="' + s.daily_available_hours +
      '"' + dis + '><span class="tiny">小时</span></div></div>' +
      '<div class="setting-row"><div><div class="label">日历提醒提前量</div>' +
      '<div class="desc">日历事件在计划开始前多久提醒</div></div><div class="control">' +
      '<input type="number" step="15" min="0" max="1440" data-act="set-lead" value="' + s.reminder_lead_minutes +
      '"' + dis + '><span class="tiny">分钟</span></div></div>' +
      '<div class="setting-row"><div><div class="label">学期起止</div>' +
      '<div class="desc">安排时间窗的边界</div></div><div class="control">' +
      '<input type="date" data-act="set-term-start" value="' + esc(m.sem.start_date) + '"' + dis + ">" +
      '<span class="tiny">至</span>' +
      '<input type="date" data-act="set-term-end" value="' + esc(m.sem.end_date) + '"' + dis + "></div></div>" +
      '<div class="setting-row"><div><div class="label">优先级分档</div>' +
      '<div class="desc">按剩余天数分档：不超过以下天数时分别归入 P0 / P1 / P2，其余为 P3</div></div>' +
      '<div class="control bands">' +
      '<input type="number" min="0" max="30" data-act="set-band" data-band="p0_max" value="' +
      s.priority_bands.p0_max + '"' + dis + ">" +
      '<input type="number" min="0" max="30" data-act="set-band" data-band="p1_max" value="' +
      s.priority_bands.p1_max + '"' + dis + ">" +
      '<input type="number" min="0" max="30" data-act="set-band" data-band="p2_max" value="' +
      s.priority_bands.p2_max + '"' + dis + "></div></div></div>";

    var url = s.calendar_url || "";
    html += '<div class="section"><div class="section-head"><h2>日历订阅</h2></div>' +
      '<div class="setting-row"><div><div class="label">订阅链接</div>' +
      '<div class="desc">在日历里订阅一次，任务改期后会自动更新；日历里的改动不会写回计划</div></div>' +
      '<div class="control"><input type="text" class="readout" readonly value="' +
      esc(url || "订阅链接尚未生成") + '">' +
      '<button class="btn" data-act="copy-calendar"' + (url ? "" : " disabled") + ">" +
      icon("copy", "ic-sm") + "复制</button>" +
      '<button class="btn" data-act="reset-token"' + (url ? "" : " disabled") + ">" +
      icon("refresh", "ic-sm") + "重置令牌</button></div></div>" +
      '<div class="tiny" style="margin-top:10px">' +
      (url ? "订阅是单向的：日历里的改动不会写回计划。" : "订阅链接尚未生成。") +
      "</div></div>";

    html += '<div class="section"><div class="section-head"><h2>数据</h2>' +
      '<span class="hint">同名学期的其他课程会保留</span></div>' +
      '<div class="setting-row"><div><div class="label">导入课程数据</div>' +
      '<div class="desc">选择整理好的课程文件；同名课程会被更新，其他课程及其勾选保持不变</div></div>' +
      '<div class="control"><input type="file" accept=".json,application/json" data-act="import-file"' + dis +
      "></div></div>";
    if (pv) {
      var tg = importTarget(pv.obj || {});
      var dest = !tg.existing ? "新建学期「" + (tg.semesterName || pv.name) + "」" :
        (tg.same ? "更新「" + tg.courseName + "」" : "加入「" + tg.semesterName + "」");
      var kept = tg.existing ? st.courses.filter(function (c) {
        return c.semester_id === tg.existing.id;
      }).length : 0;
      html += '<div class="preview-box" style="margin-top:16px">' +
        '<div class="line"><span class="k">学期</span><span>' + esc(pv.name) + "</span></div>" +
        '<div class="line"><span class="k">归属</span><span>' + esc(dest) +
        (tg.existing ? " · 当前 " + kept + " 门课程，其余保留" : "") + "</span></div>" +
        '<div class="line"><span class="k">规模</span><span>' + pv.result.summary.modules + " 个模块 · " +
        pv.result.summary.tasks + " 个任务 · " + pv.result.summary.points + " 个任务点 · " +
        pv.result.summary.hours + " 小时</span></div>";
      if (pv.result.ok) {
        html += '<div class="line"><span class="k">范围预览</span><span>' +
          pv.result.preview.map(function (r) { return esc(r.title); }).join("；") + " …</span></div>" +
          '<div style="margin-top:14px"><button class="btn btn-primary" data-act="import-confirm">导入并切换</button>' +
          ' <button class="btn btn-quiet" data-act="import-cancel">取消</button></div>';
      } else {
        html += '<ul class="err-list">' + pv.result.errors.slice(0, 8).map(function (e) {
          return "<li>" + esc(e) + "</li>";
        }).join("") + "</ul>";
      }
      html += "</div>";
    }
    html += '<div class="setting-row" style="margin-top:18px"><div><div class="label">恢复首批数据</div>' +
      '<div class="desc">清空当前勾选与改期，回到 MISY262 试用包</div></div>' +
      '<div class="control"><button class="btn" data-act="reset-data">' + icon("refresh", "ic-sm") +
      "恢复</button></div></div></div>";
    var u = LP.cloud.currentUser();
    html += '<div class="section"><div class="section-head"><h2>账号</h2></div>' +
      '<div class="setting-row"><div><div class="label">当前账号</div>' +
      '<div class="desc">' + esc(u && u.email ? u.email : "") + "</div></div>" +
      '<div class="control"><button class="btn" data-act="sign-out">退出登录</button></div></div>' +
      '<div class="setting-row"><div><div class="label">设置新密码</div>' +
      '<div class="desc">至少 6 位；保存后下次登录使用新密码</div></div>' +
      '<div class="control pwd-control">' +
      '<input type="password" id="newPassword" autocomplete="new-password" placeholder="新密码">' +
      '<input type="password" id="newPassword2" autocomplete="new-password" placeholder="再输入一次">' +
      '<button class="btn" data-act="change-password">保存</button></div></div></div>';
    return html;
  }

  /* ---------------- 抽屉 ---------------- */
  function drawerHtml() {
    var id = st.ui.openTaskId;
    if (!id) return "";
    var ro = LP.isReadOnly(st);
    var dis = ro ? " disabled" : "";
    var body = "";

    if (id === "new") {
      var sem = LP.activeSemester(st);
      var semCs = semCourses(sem);
      var semCids = {};
      semCs.forEach(function (c) { semCids[c.id] = true; });
      body = '<div class="drawer-head"><h2>新建任务</h2>' +
        '<button class="btn btn-quiet" data-act="close-drawer" aria-label="关闭">' + icon("x") + "</button></div>" +
        '<div class="drawer-grid">' +
        '<label class="field"><span>任务名称</span><input type="text" id="nt-title"></label>' +
        '<label class="field"><span>所属范围</span><select id="nt-req">' +
        st.requirements.filter(function (r) { return semCids[r.course_id]; }).map(function (r) {
          var rc = st.courses.filter(function (c) { return c.id === r.course_id; })[0];
          return '<option value="' + esc(r.id) + '">' +
            (semCs.length > 1 && rc ? esc(rc.name) + " · " : "") + esc(r.title) + "</option>";
        }).join("") + "</select></label>" +
        '<label class="field"><span>截止日期</span><input type="date" id="nt-due" value="' +
        esc(sem.end_date) + '"></label>' +
        '<label class="field"><span>预估工时</span><input type="number" id="nt-hours" step="0.5" min="0" value="1"></label>' +
        "</div>" +
        '<div class="drawer-section"><h3>任务点（每行一个）</h3>' +
        '<textarea id="nt-points" rows="5" style="width:100%;border:1px solid var(--line2);border-radius:6px;padding:10px;font-size:13px"></textarea>' +
        "</div>" +
        '<div style="margin-top:24px"><button class="btn btn-primary" data-act="create-task">创建任务</button></div>';
    } else {
      var t = st.tasks.filter(function (x) { return x.id === id; })[0];
      if (!t) return "";
      var pr = LP.taskProgress(st, t.id);
      var req = LP.requirementOf(st, t.requirement_id);
      var plan = st.plan_items.filter(function (p) { return p.task_id === t.id; })[0];
      body = '<div class="drawer-head"><div><h2>' + esc(t.title) + "</h2>" +
        '<div class="sub">' + esc(req ? req.title : "") + " · 截止 " + t.due_date + "</div></div>" +
        '<button class="btn btn-quiet" data-act="close-drawer" aria-label="关闭">' + icon("x") + "</button></div>";
      body += '<div class="tiny" style="margin-bottom:8px">已完成 ' + pr.done + " / " + pr.total + " 个任务点</div>" +
        bar(LP.pct(pr.done, pr.total));
      body += '<div class="drawer-grid" style="margin-top:22px">' +
        '<label class="field"><span>截止日期</span><input type="date" data-act="set-due" data-id="' +
        esc(t.id) + '" value="' + esc(t.due_date) + '"' + dis + "></label>" +
        '<label class="field"><span>预估工时</span><input type="number" step="0.5" min="0" data-act="set-hours" data-id="' +
        esc(t.id) + '" value="' + t.estimated_hours + '"' + dis + "></label></div>";
      body += '<div class="drawer-section"><h3>优先级</h3>' +
        '<div class="setting-row"><div><div class="label">建议 ' + t.priority_suggested + "</div>" +
        '<div class="desc">' + esc(t._reason || "") + "</div></div>" +
        '<div class="control"><select data-act="set-priority-manual" data-id="' + esc(t.id) + '"' + dis + ">" +
        '<option value="">跟随建议</option>' + PRIS.map(function (p) {
          return '<option value="' + p + '"' + (t.priority_manual === p ? " selected" : "") + ">" + p + "</option>";
        }).join("") + "</select>" +
        '<button class="btn" data-act="toggle-priority-lock" data-id="' + esc(t.id) + '"' + dis + ">" +
        icon(t.priority_locked ? "lock" : "unlock", "ic-sm") +
        (t.priority_locked ? "已锁定" : "锁定") + "</button></div></div></div>";

      if (plan) {
        body += '<div class="drawer-section"><h3>安排</h3><div class="setting-row"><div>' +
          '<div class="label">' + plan.planned_start + "</div>" +
          '<div class="desc">' + (plan.locked ? "手动改期并锁定，重排不会移动" : "自动安排") +
          '</div></div><div class="control">' +
          (plan.locked ? '<button class="btn" data-act="unlock-plan" data-id="' + esc(t.id) + '"' + dis +
            ">恢复自动安排</button>" : "") + "</div></div></div>";
      }

      body += '<div class="drawer-section"><h3>任务点</h3>' +
        LP.pointsOf(st, t.id).map(function (p) {
          return '<div class="point-row ' + (p.done ? "done" : "") + '">' +
            '<button class="check ' + (p.done ? "on" : "") + '" data-act="toggle-point" data-id="' +
            esc(p.id) + '" aria-label="勾选任务点"' + dis + ">" + icon("check") + "</button>" +
            '<div class="txt">' + esc(p.title) + "</div>" +
            '<button class="btn btn-quiet" data-act="del-point" data-id="' + esc(p.id) + '"' + dis +
            ' aria-label="删除任务点">' + icon("x", "ic-sm") + "</button></div>";
        }).join("");
      body += '<div class="inline-form" style="margin-top:14px">' +
        '<input type="text" id="new-point" placeholder="新增任务点"' + dis + ' style="flex:1">' +
        '<button class="btn" data-act="add-point" data-id="' + esc(t.id) + '"' + dis + ">" +
        icon("plus", "ic-sm") + "添加</button></div></div>";
      body += '<div style="margin-top:30px;border-top:1px solid var(--line);padding-top:16px">' +
        '<button class="link" style="color:var(--danger)" data-act="del-task" data-id="' + esc(t.id) + '"' + dis +
        ">删除任务</button></div>";
    }
    return '<div class="drawer-backdrop" data-act="close-drawer"></div>' +
      '<aside class="drawer-panel" role="dialog" aria-modal="true">' + body + "</aside>";
  }

  /* ---------------- 登录 ---------------- */
  function loginMessage(err) {
    if (!err) return "登录失败，请稍后重试";
    var msg = String(err.message || "");
    if (/fetch|network|Failed to fetch|timeout/i.test(msg)) return "无法连接，请稍后重试";
    if (err.status === 400 || err.status === 401 || /credential|password|email|invalid/i.test(msg))
      return "邮箱或密码不正确";
    return "登录失败，请稍后重试";
  }
  function renderLogin(errMsg) {
    var u = LP.cloud.currentUser();
    $("#nav").innerHTML = "";
    $("#filterbar").innerHTML = "";
    $("#drawer").innerHTML = "";
    $("#app").innerHTML = '<div class="login-wrap"><div class="login-inner">' +
      "<h1>登录</h1>" +
      '<div class="login-desc">登录后查看你的学习计划</div>' +
      (errMsg ? '<div class="login-error">' + esc(errMsg) + "</div>" : "") +
      '<label class="field"><span>邮箱</span><input type="email" id="loginEmail" autocomplete="username" value="' +
      esc(u && u.email ? u.email : "") + '"></label>' +
      '<label class="field"><span>密码</span><input type="password" id="loginPassword" autocomplete="current-password"></label>' +
      '<button class="btn btn-primary" id="loginSubmit" data-act="login-submit">登录</button>' +
      "</div></div>";
  }
  function boot() {
    LP.cloud.init({
      localState: st,
      onState: function (next) { st = next; render(); },
      onStatus: function (s) {
        if (s === "signed-out") {
          document.body.classList.add("is-signed-out");
          renderLogin();
        } else document.body.classList.remove("is-signed-out");
      }
    });
  }

  /* ---------------- 渲染 ---------------- */
  function render() {
    st.ui.global = st.ui.global || { course: "", priority: "", range: "all" };
    renderNav();
    renderFilterBar();
    var m = LP.metrics(st);
    var title = (NAV.filter(function (n) { return n.k === st.ui.page; })[0] || NAV[0]).t;
    var hasCourse = m.byCourse.length > 0;
    var html;
    if (!hasCourse && st.ui.page !== "p2" && st.ui.page !== "p6") {
      html = emptySemester(title);
    } else {
      switch (st.ui.page) {
        case "p1": html = pageP1(m); break;
        case "p2": html = pageP2(m); break;
        case "p3": html = pageP3(m); break;
        case "p4": html = pageP4(m); break;
        case "p5": html = pageP5(m); break;
        case "p6": html = pageP6(m); break;
        default: html = pageP1(m);
      }
    }
    $("#app").innerHTML = html;
    $("#drawer").innerHTML = drawerHtml();
  }

  /* ---------------- 导入合并 ---------------- */
  function mergeImport(obj) {
    var fresh = LP.buildState(obj);
    var tg = importTarget(obj);
    var existing = tg.existing, replaced = tg.same;
    var tag = "s" + Date.now().toString(36) + "-";
    var remap = {};
    ["semesters", "courses", "requirements", "materials", "tasks", "task_points", "plan_items"]
      .forEach(function (k) {
        fresh[k].forEach(function (x) { remap[x.id] = tag + x.id; });
      });
    if (existing) remap[fresh.semesters[0].id] = existing.id; // 同名学期复用，不重建
    function R(id) { return id ? (remap[id] || id) : id; }
    function clone(list) {
      return list.map(function (x) {
        var y = Object.assign({}, x);
        y.id = R(y.id);
        ["semester_id", "course_id", "requirement_id", "task_id", "parent_id"]
          .forEach(function (k) { if (y[k] != null) y[k] = R(y[k]); });
        return y;
      });
    }

    if (replaced) {
      // 只移除这一门课的数据；同学期的其他课程及其勾选、计划保持不动
      var tids = {};
      st.tasks.filter(function (t) { return t.course_id === replaced.id; })
        .forEach(function (t) { tids[t.id] = true; });
      st.task_points = st.task_points.filter(function (p) { return !tids[p.task_id]; });
      st.plan_items = st.plan_items.filter(function (p) { return !tids[p.task_id]; });
      st.tasks = st.tasks.filter(function (t) { return !tids[t.id]; });
      st.requirements = st.requirements.filter(function (r) { return r.course_id !== replaced.id; });
      st.materials = st.materials.filter(function (x) { return x.course_id !== replaced.id; });
      st.courses = st.courses.filter(function (c) { return c.id !== replaced.id; });
    }
    if (existing) {
      var ns = fresh.semesters[0];
      if (ns.start_date && (!existing.start_date || ns.start_date < existing.start_date))
        existing.start_date = ns.start_date;
      if (ns.end_date && (!existing.end_date || ns.end_date > existing.end_date))
        existing.end_date = ns.end_date;
      st.settings.term_start = existing.start_date;
      st.settings.term_end = existing.end_date;
    } else {
      st.semesters = st.semesters.concat(clone(fresh.semesters));
    }
    st.courses = st.courses.concat(clone(fresh.courses));
    st.requirements = st.requirements.concat(clone(fresh.requirements));
    st.materials = st.materials.concat(clone(fresh.materials));
    st.tasks = st.tasks.concat(clone(fresh.tasks));
    st.task_points = st.task_points.concat(clone(fresh.task_points));
    st.plan_items = st.plan_items.concat(clone(fresh.plan_items));
    var seen = {};
    st.blocked_dates = (st.blocked_dates || []).concat(fresh.blocked_dates || [])
      .filter(function (b) {
        var k = b && b.date ? b.date : JSON.stringify(b);
        if (seen[k]) return false;
        seen[k] = true; return true;
      });
    st.ui.semesterId = existing ? existing.id : R(fresh.semesters[0].id);
    st.ui.page = "p1";
    st.ui.importPreview = null;
    st.ui.openTaskId = null;
    st.ui.global = { course: "", priority: "", range: "all" };
    st.ui.filterCourse = "";
    commit();
    var cname = fresh.courses[0].name;
    if (!existing) toast("已新增学期「" + tg.semesterName + "」");
    else if (replaced) toast("已更新「" + cname + "」，同学期其他课程保持不变");
    else toast("已把「" + cname + "」加入学期「" + tg.semesterName + "」");
  }

  /* ---------------- 事件 ---------------- */
  document.addEventListener("click", function (e) {
    var el = e.target.closest("[data-act]");
    if (!el) return;
    var act = el.dataset.act, id = el.dataset.id;

    switch (act) {
      case "login-submit": {
        var em = ($("#loginEmail") || {}).value || "";
        var pw = ($("#loginPassword") || {}).value || "";
        var btn = $("#loginSubmit");
        if (!em.trim() || !pw) { renderLogin("请填写邮箱和密码"); break; }
        if (btn) btn.disabled = true;
        LP.cloud.signIn(em.trim(), pw).then(function () {
          document.body.classList.remove("is-signed-out");
          render();
          boot();
        }).catch(function (err) { renderLogin(loginMessage(err)); });
        break;
      }
      case "sign-out": LP.cloud.signOut().then(function () { location.reload(); }); break;
      case "change-password": {
        var np1 = ($("#newPassword") || {}).value || "";
        var np2 = ($("#newPassword2") || {}).value || "";
        if (np1.length < 6) { toast("密码至少 6 位"); break; }
        if (np1 !== np2) { toast("两次输入的密码不一致"); break; }
        LP.cloud.updatePassword(np1).then(function () {
          toast("密码已更新");
          render();
        }).catch(function (err) {
          var msg = String((err && err.message) || "");
          toast(/same_password|different/i.test(msg) ? "新密码不能与当前密码相同" : "密码更新失败，请稍后重试");
        });
        break;
      }
      case "nav": st.ui.page = el.dataset.k; st.ui.openTaskId = null; render(); break;
      case "go-import": st.ui.page = "p6"; render(); break;
      case "go-course-tasks": st.ui.global.course = id; st.ui.page = "p3";
        st.ui.openTaskId = null; render(); break;
      case "g-clear": st.ui.global = { course: "", priority: "", range: "all" }; render(); break;
      case "switch-sem": st.ui.semesterId = id; commit(); break;
      case "archive":
        if (!editable()) break;
        st.semesters.filter(function (s) { return s.id === id; })[0].status = "archived";
        commit(); toast("已归档，内容只读");
        break;
      case "unarchive":
        st.semesters.filter(function (s) { return s.id === id; })[0].status = "active";
        commit(); toast("已恢复为进行中");
        break;
      case "open-task": st.ui.openTaskId = id; render(); break;
      case "new-task": if (editable()) { st.ui.openTaskId = "new"; render(); } break;
      case "close-drawer": st.ui.openTaskId = null; render(); break;
      case "toggle-point": {
        if (!editable()) break;
        var p = st.task_points.filter(function (x) { return x.id === id; })[0];
        if (!p) break;
        p.done = !p.done;
        p.checked_at = p.done ? new Date().toISOString() : null;
        var t = st.tasks.filter(function (x) { return x.id === p.task_id; })[0];
        if (t) {
          var pr = LP.taskProgress(st, t.id);
          t.completed_at = pr.total && pr.done === pr.total ? new Date().toISOString() : null;
        }
        commit();
        break;
      }
      case "del-point": {
        if (!editable()) break;
        st.task_points = st.task_points.filter(function (x) { return x.id !== id; });
        commit();
        break;
      }
      case "add-point": {
        if (!editable()) break;
        var inp = $("#new-point");
        var txt = inp && inp.value.trim();
        if (!txt) { toast("先写下任务点内容"); break; }
        var ps = LP.pointsOf(st, id);
        st.task_points.push({ id: LP.uid(), task_id: id, title: txt,
          sort_order: ps.length, done: false, checked_at: null });
        commit();
        break;
      }
      case "del-task": {
        if (!editable()) break;
        st.task_points = st.task_points.filter(function (x) { return x.task_id !== id; });
        st.plan_items = st.plan_items.filter(function (x) { return x.task_id !== id; });
        st.tasks = st.tasks.filter(function (x) { return x.id !== id; });
        st.ui.openTaskId = null;
        commit(); toast("已删除任务");
        break;
      }
      case "create-task": {
        if (!editable()) break;
        var title = $("#nt-title").value.trim();
        var reqId = $("#nt-req").value;
        var due = $("#nt-due").value;
        var h = Number($("#nt-hours").value) || 0;
        var lines = $("#nt-points").value.split("\n").map(function (x) { return x.trim(); }).filter(Boolean);
        if (!title) { toast("请填写任务名称"); break; }
        if (!lines.length) lines = [title];
        var sem = LP.activeSemester(st);
        var req = st.requirements.filter(function (r) { return r.id === reqId; })[0];
        var cid = req ? req.course_id : (semCourse(sem) ? semCourse(sem).id : "");
        var tid = LP.uid();
        st.tasks.push({ id: tid, semester_id: sem.id, course_id: cid,
          requirement_id: reqId, title: title, note: "", due_date: due, estimated_hours: h,
          status: "todo", priority_suggested: "P3", priority_manual: null,
          priority_locked: false, completed_at: null });
        lines.forEach(function (line, i) {
          st.task_points.push({ id: LP.uid(), task_id: tid, title: line,
            sort_order: i, done: false, checked_at: null });
        });
        st.ui.openTaskId = null;
        commit(); toast("已创建任务");
        break;
      }
      case "toggle-priority-lock": {
        if (!editable()) break;
        var tt = st.tasks.filter(function (x) { return x.id === id; })[0];
        if (!tt) break;
        tt.priority_locked = !tt.priority_locked;
        if (!tt.priority_locked) tt.priority_manual = null;
        commit();
        break;
      }
      case "unlock-plan": {
        if (!editable()) break;
        st.plan_items = st.plan_items.filter(function (x) { return x.task_id !== id; });
        commit(); toast("已恢复自动安排");
        break;
      }
      case "copy-calendar": {
        var url = st.settings.calendar_url || "";
        if (!url) { toast("订阅链接尚未生成"); break; }
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(url).then(function () { toast("已复制订阅链接"); },
            function () { toast("复制失败，请手动选中链接"); });
        } else toast("请手动选中链接复制");
        break;
      }
      case "reset-token": {
        if (!editable()) break;
        st.settings.ics_token = LP.uid();
        st.settings.calendar_url = LP.cloud.calendarUrl(st.settings.ics_token);
        commit(); toast("订阅令牌已更新，需要在日历里重新订阅");
        break;
      }
      case "import-cancel": st.ui.importPreview = null; render(); break;
      case "import-confirm":
        if (st.ui.importPreview && st.ui.importPreview.result.ok) mergeImport(st.ui.importPreview.obj);
        break;
      case "reset-data": {
        var keepToken = st.settings.ics_token;
        var keepUrl = st.settings.calendar_url;
        LP.store.clear();
        st = LP.rebuild(SEED);
        st.settings.ics_token = keepToken;
        st.settings.calendar_url = keepUrl || LP.cloud.calendarUrl(keepToken);
        LP.cloud.schedulePush(st);
        render(); toast("已恢复首批数据");
        break;
      }
      default: break;
    }
  });

  document.addEventListener("change", function (e) {
    var el = e.target.closest("[data-act]");
    if (!el) {
      if (e.target.id === "semesterSelect") { st.ui.semesterId = e.target.value; commit(); }
      return;
    }
    var act = el.dataset.act, id = el.dataset.id, v = el.value;
    switch (act) {
      case "set-exam": {
        if (!editable()) break;
        var cx = st.courses.filter(function (x) {
          return x.id === (id || (semCourse(LP.activeSemester(st)) || {}).id);
        })[0];
        if (!cx) break;
        cx.exam_date = v;
        // 学期终点始终覆盖所有课程里最晚的考试日
        var semx = LP.activeSemester(st);
        var exs = semCourses(semx).map(function (c) { return c.exam_date; }).filter(Boolean);
        if (exs.length) {
          semx.end_date = exs.reduce(function (a, b) { return b > a ? b : a; }, exs[0]);
          st.settings.term_end = semx.end_date;
        }
        commit(); break;
      }
      case "set-demand": {
        if (!editable()) break;
        var cd = st.courses.filter(function (x) {
          return x.id === (id || (semCourse(LP.activeSemester(st)) || {}).id);
        })[0];
        if (cd) cd.demand_level = v;
        commit(); break;
      }
      case "set-due": {
        if (!editable()) break;
        var t1 = st.tasks.filter(function (x) { return x.id === id; })[0];
        if (t1) t1.due_date = v;
        commit(); break;
      }
      case "set-hours": {
        if (!editable()) break;
        var t2 = st.tasks.filter(function (x) { return x.id === id; })[0];
        if (t2) t2.estimated_hours = LP.hours(v);
        commit(); break;
      }
      case "set-priority-manual": {
        if (!editable()) break;
        var t3 = st.tasks.filter(function (x) { return x.id === id; })[0];
        if (t3) { t3.priority_manual = v || null; if (v) t3.priority_locked = true; }
        commit(); break;
      }
      case "set-daily": {
        if (!editable()) break;
        st.settings.daily_available_hours = Math.max(0.5, Number(v) || 3);
        commit(); break;
      }
      case "set-lead": {
        if (!editable()) break;
        st.settings.reminder_lead_minutes = Math.max(0, Number(v) || 0);
        commit(); break;
      }
      case "set-band": {
        if (!editable()) break;
        st.settings.priority_bands[el.dataset.band] = Math.max(0, Number(v) || 0);
        commit(); break;
      }
      case "set-term-start": {
        if (!editable()) break;
        LP.activeSemester(st).start_date = v; st.settings.term_start = v; commit(); break;
      }
      case "set-term-end": {
        if (!editable()) break;
        LP.activeSemester(st).end_date = v; st.settings.term_end = v; commit(); break;
      }
      case "g-course": st.ui.global.course = v; render(); break;
      case "g-priority": st.ui.global.priority = v; render(); break;
      case "g-range": st.ui.global.range = v; render(); break;
      case "filter-course": st.ui.filterCourse = v; render(); break;
      case "filter-priority": st.ui.filterPriority = v; render(); break;
      case "filter-status": st.ui.filterStatus = v; render(); break;
      case "import-file": {
        var f = el.files && el.files[0];
        if (!f) break;
        var reader = new FileReader();
        reader.onload = function (ev) {
          var obj = null, err = null;
          try { obj = JSON.parse(ev.target.result); } catch (ex) { err = "文件不是有效的 JSON"; }
          var result = err ? { ok: false, errors: [err], summary: { modules: 0, tasks: 0, points: 0, hours: 0 }, preview: [] }
                          : LP.validateImport(obj);
          st.ui.importPreview = { obj: obj, name: obj && obj.semester ? obj.semester : f.name, result: result };
          render();
        };
        reader.readAsText(f, "utf-8");
        break;
      }
      default: break;
    }
  });

  var queryTimer = null;
  document.addEventListener("input", function (e) {
    if (e.target.dataset && e.target.dataset.act === "filter-query") {
      clearTimeout(queryTimer);
      var val = e.target.value;
      queryTimer = setTimeout(function () { st.ui.query = val; render(); }, 200);
    }
  });

  document.addEventListener("dragstart", function (e) {
    var bar = e.target.closest ? e.target.closest(".gantt-bar") : null;
    if (!bar) return;
    if (!editable()) { e.preventDefault(); return; }
    e.dataTransfer.setData("text/plain", bar.dataset.taskId);
    e.dataTransfer.effectAllowed = "move";
  });
  document.addEventListener("dragover", function (e) {
    var cell = e.target.closest ? e.target.closest("td.day-cell") : null;
    if (!cell) return;
    e.preventDefault();
    cell.classList.add("drop-active");
  });
  document.addEventListener("dragleave", function (e) {
    var cell = e.target.closest ? e.target.closest("td.day-cell") : null;
    if (cell) cell.classList.remove("drop-active");
  });
  document.addEventListener("drop", function (e) {
    var cell = e.target.closest ? e.target.closest("td.day-cell") : null;
    if (!cell) return;
    e.preventDefault();
    cell.classList.remove("drop-active");
    var tid = e.dataTransfer.getData("text/plain");
    var date = cell.dataset.date;
    if (!tid || !date || !editable()) return;
    st.plan_items = st.plan_items.filter(function (p) { return p.task_id !== tid; });
    st.plan_items.push({ id: "pi-" + tid, task_id: tid, planned_start: date,
      planned_end: date, source: "manual", locked: true });
    commit();
    toast("已改期到 " + fmt(date) + "，并锁定");
  });

  // 仅在 HTTPS 部署环境注册离线外壳；本地预览不启用，避免缓存干扰
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    navigator.serviceWorker.register("./sw.js").catch(function () { /* noop */ });
  }

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Enter") return;
    if (e.target.id !== "loginEmail" && e.target.id !== "loginPassword") return;
    var b = $("#loginSubmit");
    if (b && !b.disabled) b.click();
  });

  if (!LP.cloud.hasSession()) {
    document.body.classList.add("is-signed-out");
    renderLogin();
  } else {
    render();
    boot();
  }
})();
