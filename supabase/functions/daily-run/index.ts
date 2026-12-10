// 每日任务：写入进度快照 + 项目保活
// 作者：FortuiTy Liu ｜ 2026-12-10
// 依据：V1 设计说明 第 3.2 / 5 / 6 节。
//      - 每日按学期聚合任务点数，写 progress_snapshots，支撑累计完成趋势。
//      - 定时访问本身即产生数据库活动，避免免费项目 7 天无活动被暂停。
//      - 提醒主渠道为日历订阅的 VALARM；Web Push / 邮件兜底需要外部凭据，
//        在接入阶段启用，此处不伪造发送。
// 部署：supabase functions deploy daily-run --no-verify-jwt
// 环境变量：SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY / CRON_SECRET

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

type PointRow = { task_id: string; done: boolean };
type TaskRow = { id: string; semester_id: string };
type SemRow = { id: string; user_id: string; status: string };

Deno.serve(async (req: Request): Promise<Response> => {
  const secret = Deno.env.get("CRON_SECRET");
  if (secret) {
    const got = req.headers.get("x-cron-secret") ?? new URL(req.url).searchParams.get("secret") ?? "";
    if (got !== secret) return new Response("Unauthorized", { status: 401 });
  }

  const supa = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const today = new Date().toISOString().slice(0, 10);
  const { data: sems } = await supa
    .from("semesters")
    .select("id,user_id,status")
    .eq("status", "active");
  if (!sems?.length) return Response.json({ date: today, snapshots: 0 });

  let written = 0;
  for (const sem of sems as SemRow[]) {
    const uid = sem.user_id;
    const { data: tasks } = await supa
      .from("tasks")
      .select("id,semester_id")
      .eq("user_id", uid)
      .eq("semester_id", sem.id);
    const ids = (tasks ?? []).map((t: TaskRow) => t.id);
    if (!ids.length) continue;

    const { data: points } = await supa
      .from("task_points")
      .select("task_id,done")
      .eq("user_id", uid)
      .in("task_id", ids);

    const total = (points ?? []).length;
    const done = (points ?? []).filter((p: PointRow) => p.done).length;
    const pct = total ? Math.round((done / total) * 10000) / 100 : 0;

    // 同日同范围去重：先删后插，避免 null 参与唯一索引造成的重复
    await supa.from("progress_snapshots")
      .delete().eq("user_id", uid).eq("snapshot_date", today)
      .eq("semester_id", sem.id).is("course_id", null).is("task_id", null);

    const { error } = await supa.from("progress_snapshots").insert({
      user_id: uid,
      semester_id: sem.id,
      snapshot_date: today,
      total_points: total,
      done_points: done,
      progress_pct: pct,
    });
    if (!error) written += 1;
  }

  return Response.json({ date: today, snapshots: written });
});
