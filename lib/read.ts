import { Q, id, demo, json } from "./core";
import {
  DEFAULT_BAUN_CATALOG,
  computePriorityScore,
} from "../packages/domain/index.mjs";
export type ReadFilters = {
  appState?: string | null;
  appCategory?: string | null;
  appGrade?: string | null;
  appFaculty?: string | null;
  appSearch?: string | null;
  appSort?: string | null;
  page?: string | null;
  pageSize?: string | null;
  postAlbum?: string | null;
  postDate?: string | null;
};
export async function read(
  q: Q,
  u: Record<string, string>,
  eid: string | null,
  filters: ReadFilters = {},
) {
  const uid = u.id || null;
  const events = await q(
    `select e.*,array(select role from roles where e=e.id and uid=$1) roles,
 (select count(*)::int from applications where e=e.id) applicants,
 (select count(*)::int from applications where e=e.id and state='Katılıyor') participants,
 case when $2 or exists(select from roles where e=e.id and uid=$1 and role='Organizatör') then json_build_object(
 'rejected',(select count(*) from applications where e=e.id and state='Ret'),
 'invited',(select count(*) from applications where e=e.id and state='Davet'),
 'reserve',(select count(*) from applications where e=e.id and state='Yedek'),
 'minutes',(select coalesce(sum(minutes),0) from lessons where e=e.id),
 'fees',(select coalesce(sum(amount),0) from payments where e=e.id),
 'income',(select coalesce(sum((body->>'amount')::numeric),0) from entries where e=e.id and (kind='income' or (kind='sponsor' and body->>'category'='Nakdi'))),
 'outlay',(select coalesce(sum((body->>'amount')::numeric),0) from entries where e=e.id and kind in ('food','expense')),
 'scored',(select count(*) from jury where e=e.id and approved),
 'expected',(select count(*) from roles where e=e.id and role='Jüri')*(select count(*) from games where e=e.id and final)
 ) end metrics,
 (select count(*)::int from teams where e=e.id) teams,
 (select count(*)::int from games where e=e.id and public) games
 from events e where status<>'Taslak' or $2 or exists(select from roles where e=e.id and uid=$1 and role='Organizatör') order by starts desc`,
    uid,
    !!u.admin,
  );
  for (const ev of events)
    if (ev.starts > new Date() && !ev.roles.includes("Organizatör") && !u.admin)
      delete ev.config.theme;
  const ev = eid ? events.find((x) => x.id === eid) : events[0];
  const inbox = uid
    ? await q(
        "select id,body,seen,due from messages where uid=$1 and due<=now() and not private order by due desc limit 100",
        uid,
      )
    : [];
  const users = u.admin
    ? await q("select id,email,name,disabled,anonymized from users order by name")
    : [];
  if (!ev)
    return json({
      demo,
      events,
      users,
      inbox,
      u,
      effectiveRoles: uid
        ? u.admin
          ? ["Sistem yöneticisi"]
          : ["Başvuru sahibi"]
        : ["Ziyaretçi"],
    });
  const e = id(ev.id),
    org = !!u.admin || ev.roles.includes("Organizatör"),
    judge = ev.roles.includes("Jüri");
  const [me] = await q(
    "select * from applications where e=$1 and uid=$2",
    e,
    uid,
  );
  const member = me?.state === "Katılıyor",
    team = me?.team || null,
    staff =
      org || ev.roles.some((r: string) => ["Eğitmen", "Yardımcı"].includes(r));
  const rawApps = org
    ? await q(
        `select a.*,u.name,u.email,
         (select avg(score)::numeric(5,2) from reviews where e=a.e and applicant=a.uid) score,
         (select count(*)::int from applications where e<>a.e and uid=a.uid and state='Ret') rejected,
         coalesce((select json_agg(json_build_object('uid',r.uid,'reviewer',ru.name,'score',r.score,'marks',r.marks,'note',r.note) order by ru.name) from reviews r join users ru on ru.id=r.uid where r.e=a.e and r.applicant=a.uid), '[]'::json) reviews
         from applications a join users u on u.id=a.uid where a.e=$1`,
        e,
      )
    : [];
  const gradeBonus = Number(ev.config?.priorityBonusGrade ?? 5);
  const rejBonus = Number(ev.config?.priorityBonusRejected ?? 5);
  const rankedApps = rawApps
    .map((a) => {
      const p = computePriorityScore(
        Number(a.score || 0),
        a.info?.grade || "",
        Number(a.rejected || 0),
        gradeBonus,
        rejBonus,
      );
      return {
        ...a,
        grade_priority: p.gradePriority,
        has_prior_rejection: p.hasPriorRejection,
        priority_score: p.priorityScore,
      };
    })
    .sort(
      (a, b) =>
        b.priority_score - a.priority_score ||
        Number(b.score ?? -1) - Number(a.score ?? -1) ||
        Number(b.has_prior_rejection) - Number(a.has_prior_rejection) ||
        Number(b.grade_priority) - Number(a.grade_priority) ||
        Date.parse(a.created) - Date.parse(b.created),
    )
    .map((a, idx) => ({
      ...a,
      rank: idx + 1,
      suggested_list: idx < Number(ev.seats || 0) ? "Asil" : "Yedek",
    }));
  const filteredApps = rankedApps.filter((a) => {
    if (filters.appState && a.state !== filters.appState) return false;
    if (filters.appCategory && a.info?.category !== filters.appCategory)
      return false;
    if (filters.appGrade && a.info?.grade !== filters.appGrade) return false;
    if (filters.appFaculty && a.info?.faculty !== filters.appFaculty)
      return false;
    if (filters.appSearch) {
      const term = filters.appSearch.toLocaleLowerCase("tr");
      const hay = JSON.stringify({
        name: a.name,
        email: a.email,
        student: a.info?.student,
        faculty: a.info?.faculty,
        department: a.info?.department,
      }).toLocaleLowerCase("tr");
      if (!hay.includes(term)) return false;
    }
    return true;
  });
  if (filters.appSort === "gpa") {
    filteredApps.sort(
      (a, b) => Number(b.info?.gpa ?? -1) - Number(a.info?.gpa ?? -1),
    );
  } else if (filters.appSort === "score") {
    filteredApps.sort(
      (a, b) => Number(b.score ?? -1) - Number(a.score ?? -1),
    );
  } else if (filters.appSort === "name") {
    filteredApps.sort((a, b) =>
      String(a.name || "").localeCompare(String(b.name || ""), "tr"),
    );
  } else if (filters.appSort === "created") {
    filteredApps.sort(
      (a, b) => Date.parse(b.created) - Date.parse(a.created),
    );
  }
  const pageNum = Math.max(1, Number(filters.page || 1) || 1);
  const pageSizeNum = filters.pageSize
    ? Math.min(100, Math.max(1, Number(filters.pageSize) || 20))
    : 0;
  const apps = pageSizeNum
    ? filteredApps.slice((pageNum - 1) * pageSizeNum, pageNum * pageSizeNum)
    : filteredApps;
  const pagination = {
    apps: {
      page: pageNum,
      pageSize: pageSizeNum || filteredApps.length,
      total: filteredApps.length,
      totalPages: pageSizeNum
        ? Math.max(1, Math.ceil(filteredApps.length / pageSizeNum))
        : 1,
    },
  };
  const people =
    staff || member
      ? await q(
          "select a.uid,name,team from applications a join users on id=a.uid where e=$1 and state='Katılıyor' and ($2 or team=$3 or a.uid=$4)",
          e,
          staff,
          team,
          uid,
        )
      : [];
  const roles =
    org || staff
      ? await q(
          "select role,name,uid from roles join users on users.id=uid where e=$1",
          e,
        )
      : await q(
          "select role,name from roles join users on users.id=uid where e=$1",
          e,
        );
  const lessons = await q(
    `select l.id,l.title,l.at,l.minutes,l.location,l.description,
     case when $2 then l.teacher end teacher,
     case when $2 then l.helper end helper,
     t.name teacher_name,
     h.name helper_name,
     coalesce((select json_agg(json_build_object('uid',case when $3 then ls.uid else null end,'name',su.name,'role',ls.role) order by ls.role,su.name) from lesson_staff ls join users su on su.id=ls.uid where ls.lesson=l.id), '[]'::json) staff_list,
     case when $2 then l.material end material
     from lessons l
     join users t on t.id=l.teacher
     left join users h on h.id=l.helper
     where l.e=$1 order by l.at`,
    e,
    member || staff,
    org || staff,
  );
  const effectiveRoles = !uid
    ? ["Ziyaretçi"]
    : [
        ...(u.admin ? ["Sistem yöneticisi"] : []),
        ...ev.roles,
        ...(member ? ["Katılımcı"] : me ? ["Başvuru sahibi"] : []),
      ];
  if (uid && !effectiveRoles.length) effectiveRoles.push("Başvuru sahibi");
  const attendance = await q(
    "select a.* from attendance a join lessons l on l.id=a.lesson where a.e=$1 and ($2 or a.uid=$3 or (l.teacher=$3 and exists(select 1 from roles where e=a.e and uid=$3 and role='Eğitmen')) or (l.helper=$3 and exists(select 1 from roles where e=a.e and uid=$3 and role='Yardımcı')) or exists(select 1 from lesson_staff ls where ls.lesson=l.id and ls.uid=$3))",
    e,
    org,
    uid,
  );
  const attendanceHistory = uid
    ? await q(
        "select action,at,details from audit where e=$1 and action in ('attend','scan') and ($2 or uid=$3 or details->>'target'=$3::text) order by at desc limit 50",
        e,
        org,
        uid,
      )
    : [];
  const pastLessonCount = lessons.filter(
    (l) => new Date(l.at).getTime() <= Date.now(),
  ).length;
  const thresholdVal = Number(ev.config?.threshold ?? 70);
  const attendanceReport = org
    ? people.map((p) => {
        const attended = attendance.filter(
          (a) =>
            a.uid === p.uid &&
            a.state !== "Yok" &&
            lessons.some(
              (l) =>
                l.id === a.lesson && new Date(l.at).getTime() <= Date.now(),
            ),
        ).length;
        const rate = pastLessonCount
          ? Math.round((100 * attended) / pastLessonCount)
          : 100;
        return {
          uid: p.uid,
          name: p.name,
          attended,
          total: pastLessonCount,
          rate,
          meetsThreshold: rate >= thresholdVal,
        };
      })
    : [];
  const rates = await q(
    "select r.*,name from rates r join users on users.id=r.uid where e=$1 and ($2 or uid=$3)",
    e,
    org,
    uid,
  );
  const payments = await q(
    "select p.*,name from payments p join users on users.id=p.uid where e=$1 and ($2 or uid=$3) order by p.id",
    e,
    org,
    uid,
  );
  const feeSummary = await q(
    "select p.uid,u.name,sum(p.minutes)::int total_minutes,sum(p.amount)::numeric(12,2) total_amount,sum(case when p.paid then p.amount else 0 end)::numeric(12,2) paid_amount from payments p join users u on u.id=p.uid where p.e=$1 and ($2 or p.uid=$3) group by p.uid,u.name order by u.name",
    e,
    org,
    uid,
  );
  const mailQueue = org
    ? await q(
        "select m.id,u.email,m.due,m.sent,m.tries,m.retry,m.last_error,m.private from messages m join users u on u.id=m.uid where m.e=$1 order by m.due desc limit 50",
        e,
      )
    : [];
  const teams =
    org || member || staff || ev.config?.publicTeams !== false
      ? await q(
          "select id,name,profile,logo,case when $2 or id=$3 then repo end repo from teams where e=$1 order by name",
          e,
          org,
          team,
        )
      : [];
  const games = await q(
    `select g.*,t.name,(select mime='text/html' from files where id=g.asset) playable,(select count(*)::int from votes where game=g.id) votes,exists(select from votes where game=g.id and uid=$2) voted,
 case when $3 or now()>=ev.results then (select round(avg(score),2) from jury where game=g.id and approved) end score,
 case when $3 then (select count(*)::int from jury where game=g.id and approved) end done,
 (select marks from jury where game=g.id and uid=$2) mymarks,
 (select feedback from jury where game=g.id and uid=$2) myfeedback,
 (select approved from jury where game=g.id and uid=$2) approved,
 case when g.team=$4 and now()>=ev.results then (select string_agg(feedback,' • ') from jury where game=g.id and approved) end feedback
 from games g join teams t on t.id=g.team join events ev on ev.id=g.e where g.e=$1 and (public or g.team=$4 or $3 or ($5 and final)) order by score desc nulls last,(select count(*) from votes where game=g.id) desc,created asc,id asc`,
    e,
    uid,
    org,
    team,
    judge,
  );
  const rawEntries = await q(
    `select x.*,name from entries x join users on users.id=x.uid where x.e=$1 and ($2 or (not x.hidden and (x.kind='sponsor' or (x.kind='award' and $7) or (x.kind in ('post','like','comment') and (x.body->>'visibility'='Herkes' or $3)) or (x.kind in ('question','answer','material') and ($3 or $4)) or (x.kind='duration_claim' and x.uid=$6) or ((x.kind in ('task','log','mentor','support') and team=$5 or x.kind in ('mentor','support') and $8)) or (x.kind='creative' and (x.uid=$6 or ($5::uuid is not null and exists(select 1 from applications ca where ca.e=x.e and ca.uid=x.uid and ca.team=$5 and ca.state='Katılıyor')))) or (x.kind in ('excuse','rating','report') and uid=$6)))) order by created desc`,
    e,
    org,
    member,
    staff,
    team,
    uid,
    ev.results <= new Date(),
    ev.roles.includes("Mentor"),
  );
  const entries = rawEntries.filter((x) => {
    if (x.kind !== "post") return true;
    if (filters.postAlbum && x.body?.album !== filters.postAlbum) return false;
    if (
      filters.postDate &&
      !new Date(x.created).toISOString().startsWith(filters.postDate)
    )
      return false;
    return true;
  });
  const missingCreative = org
    ? await q(
        "select a.uid,u.name,a.team from applications a join users u on u.id=a.uid where a.e=$1 and a.state='Katılıyor' and not exists(select 1 from entries x where x.e=a.e and x.uid=a.uid and x.kind='creative') order by u.name",
        e,
      )
    : [];
  if (!org)
    for (const row of entries)
      if (row.kind === "sponsor")
        row.body = {
          text: row.body.text,
          url: row.body.url || "",
          logo: row.body.logo || "",
          category: row.body.category || "",
        };
  const teamProgress = org
    ? teams.map((t) => {
        const tGames = games.filter((g) => g.team === t.id);
        const tTasks = entries.filter((x) => x.team === t.id && x.kind === "task");
        const tLogs = entries.filter((x) => x.team === t.id && x.kind === "log");
        return {
          teamId: t.id,
          teamName: t.name,
          members: people.filter((p) => p.team === t.id).length,
          tasksTodo: tTasks.filter((x) => x.body?.state === "Yapılacak").length,
          tasksDoing: tTasks.filter((x) => x.body?.state === "Sürüyor").length,
          tasksDone: tTasks.filter((x) => x.body?.state === "Bitti").length,
          devlogs: tLogs.length,
          versions: tGames.length,
          hasFinal: tGames.some((g) => g.final),
          hasPublic: tGames.some((g) => g.public),
        };
      })
    : [];
  const juryProgress =
    org || judge
      ? await q(
          `select r.uid, u.name,
           (select count(*)::int from games g where g.e=$1 and g.final and (not exists(select 1 from jury_assignments ja where ja.e=$1) or exists(select 1 from jury_assignments ja where ja.e=$1 and ja.game=g.id and ja.uid=r.uid))) expected,
           (select count(*)::int from jury j where j.e=$1 and j.uid=r.uid and j.approved) approved,
           (select count(*)::int from jury j where j.e=$1 and j.uid=r.uid and not j.approved) drafts
           from roles r join users u on u.id=r.uid where r.e=$1 and r.role='Jüri' and ($2 or r.uid=$3) order by u.name`,
          e,
          org,
          uid,
        )
      : [];
  const countBy = (arr: Array<Record<string, unknown>>, fn: (x: Record<string, unknown>) => string) => {
    const out: Record<string, number> = {};
    for (const item of arr) {
      const k = fn(item) || "Belirtilmemiş";
      out[k] = (out[k] || 0) + 1;
    }
    return out;
  };
  const analytics = org
    ? {
        byFaculty: countBy(rankedApps, (a) => String((a.info as Record<string, unknown>)?.faculty || (a.info as Record<string, unknown>)?.school || "")),
        byDepartment: countBy(rankedApps, (a) => String((a.info as Record<string, unknown>)?.department || "")),
        byGrade: countBy(rankedApps, (a) => String((a.info as Record<string, unknown>)?.grade || "")),
        byCategory: countBy(rankedApps, (a) => String((a.info as Record<string, unknown>)?.category || (a.info as Record<string, unknown>)?.skill || "")),
        byState: countBy(rankedApps, (a) => String(a.state || "")),
        repeatApplicants: rankedApps.filter((a) => Number(a.rejected || 0) > 0).length,
        avgAttendance: attendanceReport.length
          ? Math.round(
              attendanceReport.reduce((s, r) => s + r.rate, 0) /
                attendanceReport.length,
            )
          : 0,
        trainingHours:
          Math.round((Number(ev.metrics?.minutes || 0) / 60) * 100) / 100,
      }
    : null;
  const themeSnapshots = org
    ? await q(
        "select version,snapshot,created_at from theme_snapshots where e=$1 order by version desc limit 20",
        e,
      )
    : [];
  const certs = await q(
    "select c.*,ev.title event_title from certificates c join events ev on ev.id=c.e where ($2 and c.e=$1) or c.uid=$3 order by c.issued desc",
    e,
    org,
    uid,
  );
  const audit = org
    ? await q(
        "select action,at,name,details from audit left join users on users.id=uid where e=$1 order by at desc limit 100",
        e,
      )
    : [];
  return json({
    demo,
    player: process.env.GAME_ORIGIN || "http://localhost:3079",
    events,
    users,
    inbox,
    u,
    effectiveRoles,
    catalog: ev.config?.faculties || DEFAULT_BAUN_CATALOG,
    ev,
    org,
    staff,
    judge,
    member,
    me,
    apps,
    pagination,
    people,
    roles,
    lessons,
    attendance,
    attendanceHistory,
    attendanceReport,
    rates,
    payments,
    feeSummary,
    mailQueue,
    teams,
    teamProgress,
    games,
    juryProgress,
    analytics,
    themeSnapshots,
    entries,
    missingCreative,
    certs,
    audit,
  });
}
