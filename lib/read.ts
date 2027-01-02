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
  const apps = rankedApps.filter((a) => {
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
    `select g.*,t.name,(select mime='text/html' from files where id=g.asset) playable,(select count(*) from votes where game=g.id) votes,exists(select from votes where game=g.id and uid=$2) voted,
 case when $3 or now()>=ev.results then (select round(avg(score),2) from jury where game=g.id and approved) end score,
 case when $3 then (select count(*) from jury where game=g.id and approved) end done,
 (select marks from jury where game=g.id and uid=$2) mymarks,
 (select feedback from jury where game=g.id and uid=$2) myfeedback,
 (select approved from jury where game=g.id and uid=$2) approved,
 case when g.team=$4 and now()>=ev.results then (select string_agg(feedback,' • ') from jury where game=g.id and approved) end feedback
 from games g join teams t on t.id=g.team join events ev on ev.id=g.e where g.e=$1 and (public or g.team=$4 or $3 or ($5 and final)) order by score desc nulls last,created,id`,
    e,
    uid,
    org,
    team,
    judge,
  );
  const entries = await q(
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
  const missingCreative = org
    ? await q(
        "select a.uid,u.name,a.team from applications a join users u on u.id=a.uid where a.e=$1 and a.state='Katılıyor' and not exists(select 1 from entries x where x.e=a.e and x.uid=a.uid and x.kind='creative') order by u.name",
        e,
      )
    : [];
  if (!org)
    for (const row of entries)
      if (row.kind === "sponsor") row.body = { text: row.body.text };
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
    games,
    entries,
    missingCreative,
    certs,
    audit,
  });
}
