// 日历订阅源（单向只读）
// 作者：FortuiTy Liu ｜ 2026-12-10
// 依据：V1 设计说明 第 5 节。按不可猜测的 ics_token 取回 user_id，
//      只输出 VEVENT 字段，不暴露业务表；日历内的改动不回写。
// 部署：supabase functions deploy calendar-feed --no-verify-jwt
// 环境变量：SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY（仅服务端）

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type TaskRow = {
  id: string;
  title: string;
  due_date: string;
  priority_suggested: string;
  priority_manual: string | null;
  priority_locked: boolean;
  course_id: string;
};
type PlanRow = {
  task_id: string;
  planned_start: string;
  planned_end: string;
  source: string;
  locked: boolean;
};
type CourseRow = { id: string; name: string };

const esc = (s: string): string =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n");

// RFC 5545 折行：单行不超过 75 字节，续行以空格开头
const fold = (line: string): string => {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let cur = "";
  let len = 0;
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length;
    if (len + n > 75) {
      out.push(cur);
      cur = " " + ch;
      len = 1 + n;
    } else {
      cur += ch;
      len += n;
    }
  }
  if (cur) out.push(cur);
  return out.join("\r\n");
};

const stamp = (d: Date): string => d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
const day = (iso: string): string => iso.replace(/-/g, "");
const nextDay = (iso: string): string => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
};

Deno.serve(async (req: Request): Promise<Response> => {
  const url = new URL(req.url);
  const token = url.searchParams.get("token") ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(token)) {
    return new Response("Not found", { status: 404 });
  }

  const supa = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const { data: setting } = await supa
    .from("settings")
    .select("user_id, reminder_lead_minutes")
    .eq("ics_token", token)
    .maybeSingle();
  if (!setting) return new Response("Not found", { status: 404 });

  const uid = setting.user_id;
  const [{ data: plans }, { data: tasks }, { data: courses }] = await Promise.all([
    supa.from("plan_items").select("task_id,planned_start,planned_end,source,locked").eq("user_id", uid),
    supa.from("tasks").select("id,title,due_date,priority_suggested,priority_manual,priority_locked,course_id").eq("user_id", uid),
    supa.from("courses").select("id,name").eq("user_id", uid),
  ]);

  const taskMap = new Map<string, TaskRow>((tasks ?? []).map((t: TaskRow) => [t.id, t]));
  const courseMap = new Map<string, string>((courses ?? []).map((c: CourseRow) => [c.id, c.name]));
  const lead = Math.max(0, Number(setting.reminder_lead_minutes ?? 60));
  const now = stamp(new Date());

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Study Planner//Calendar Feed//ZH",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:MyLesson",
    "X-WR-TIMEZONE:Asia/Shanghai",
  ];

  for (const p of (plans ?? []) as PlanRow[]) {
    const t = taskMap.get(p.task_id);
    if (!t) continue;
    const pri = t.priority_locked && t.priority_manual ? t.priority_manual : t.priority_suggested;
    const course = courseMap.get(t.course_id) ?? "";
    const summary = `${pri} ${t.title}`;
    const desc = [
      `课程：${course}`,
      `截止：${t.due_date}`,
      `安排：${p.planned_start}${p.source === "manual" ? "（已手动改期）" : ""}`,
    ].join("\n");

    lines.push(
      "BEGIN:VEVENT",
      `UID:${t.id}@study-planner`,
      `DTSTAMP:${now}`,
      `DTSTART;VALUE=DATE:${day(p.planned_start)}`,
      `DTEND;VALUE=DATE:${nextDay(p.planned_end)}`,
      `SUMMARY:${esc(summary)}`,
      `DESCRIPTION:${esc(desc)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(summary)}`,
      `TRIGGER:-PT${lead}M`,
      "END:VALARM",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  const body = lines.map(fold).join("\r\n") + "\r\n";

  return new Response(body, {
    headers: {
      "content-type": "text/calendar; charset=utf-8",
      "cache-control": "no-cache, max-age=0",
      "content-disposition": 'inline; filename="study-plan.ics"',
    },
  });
});
