import {
  Q,
  Input,
  check,
  id,
  num,
  str,
  url,
  stamp,
  json,
  Problem,
  demo,
  env,
  origin,
} from "./core";
import {
  weighted,
  distributeBalanced,
  normalizeCategory,
  parseCreativeDefs,
  digest,
  token,
  password,
  isBaunEmail,
  isValidStudentNumber,
  isValidPhone,
  normalizeGpa,
  VALID_GRADES,
  VALID_CATEGORIES,
  parseQuestionDefs,
  sanitizeAudit,
} from "../packages/domain/index.mjs";
import QRCode from "qrcode";
import { fetchGitHubSummary } from "./github";
export const criteria = (s: string) => {
  const parts = str(s)
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
  check(parts.length > 0, "En az bir ölçüt tanımlayın.", 400);
  return parts.map((x) => {
    const [label, weight] = x.split(":");
    check(label?.trim(), "Ölçüt adı boş olamaz.", 400);
    return num(weight, 100, 1);
  });
};
export async function mutate(
  q: Q,
  u: Record<string, string>,
  a: string,
  b: Input,
) {
  const uid = u.id;
  check(uid);
  check(
    !u.must_change_password,
    "Devam etmeden önce geçici parolanızı değiştirin.",
    403,
  );
  const ok = json({ ok: true });
  if (a === "seen") {
    await q(
      "update messages set seen=true where uid=$1 and due<=now() and not private",
      uid,
    );
    return ok;
  }
  if (a === "access") {
    check(u.admin);
    const targetId = id(b.uid);
    const [target] = await q(
      "select id,disabled,admin,anonymized from users where id=$1",
      targetId,
    );
    check(target && !target.admin && !target.anonymized, "Kullanıcı değiştirilemez.", 409);
    const [updated] = await q(
      "update users set disabled=not disabled where id=$1 and not admin returning disabled",
      targetId,
    );
    if (updated.disabled) {
      await q(
        "update applications set state='Ayrıldı',team=null,reason='Hesap yönetici tarafından pasifleştirildi' where uid=$1 and state in ('Katılıyor','Davet') and exists(select 1 from events where id=applications.e and status<>'Arşiv')",
        targetId,
      );
    }
    await q("delete from tickets where uid=$1", targetId);
    await q(
      "insert into audit(uid,action,details) values($1,'access',$2)",
      uid,
      sanitizeAudit({
        target: targetId,
        beforeDisabled: target.disabled,
        afterDisabled: updated.disabled,
      }),
    );
    return ok;
  }
  if (a === "retention") {
    check(u.admin);
    const purgedTickets = (
      await q("delete from tickets where expires<now() returning hash")
    ).length;
    const purgedLimits = (
      await q("delete from limits where until_at<now() returning key")
    ).length;
    const purgedPrivateMessages = (
      await q(
        "delete from messages where private and (sent or due<now()-interval '1 hour') returning id",
      )
    ).length;
    await q(
      "insert into audit(uid,action,details) values($1,'retention',$2)",
      uid,
      sanitizeAudit({ purgedTickets, purgedLimits, purgedPrivateMessages }),
    );
    return json({
      ok: true,
      purgedTickets,
      purgedLimits,
      purgedPrivateMessages,
    });
  }
  if (a === "anonymize") {
    check(u.admin);
    const targetId = id(b.uid);
    const [target] = await q(
      "select id,disabled,admin,anonymized from users where id=$1",
      targetId,
    );
    check(
      target && !target.admin && target.disabled && !target.anonymized,
      "Yalnızca pasifleştirilmiş yönetici dışı hesaplar anonimleştirilebilir.",
      409,
    );
    const anonEmail = "anon-" + targetId + "@anonymized.invalid";
    await q(
      "update users set email=$1,name='Anonimleştirilmiş Kullanıcı',bio='',anonymized=true,active=false,disabled=true where id=$2",
      anonEmail,
      targetId,
    );
    await q("delete from tickets where uid=$1", targetId);
    const transcripts = await q(
      "select transcript from applications where uid=$1 and transcript is not null",
      targetId,
    );
    await q(
      "update applications set transcript=null, info=jsonb_build_object('anonymized',true,'skill',coalesce(info->>'skill',''),'category',coalesce(info->>'category','')) where uid=$1",
      targetId,
    );
    for (const row of transcripts)
      await q("delete from files where id=$1 and uid=$2", row.transcript, targetId);
    await q(
      "insert into audit(uid,action,details) values($1,'anonymize',$2)",
      uid,
      sanitizeAudit({ target: targetId, transcriptsDeleted: transcripts.length }),
    );
    return ok;
  }
  if (a === "create" && !b.e) {
    check(u.admin);
    const [v] = await q(
      "insert into events(title,status,seats,opens,closes,starts,ends,results,config) values($1,'Taslak',1,now(),now()+interval '1 day',now()+interval '2 day',now()+interval '3 day',now()+interval '4 day','{}') returning id",
      str(b.title),
    );
    return mutate(q, u, "edit", { ...b, e: v.id });
  }
  const e = id(b.e);
  const [ev] = await q(
    "select *,now() as clock from events where id=$1 for update",
    e,
  );
  check(ev);
  const roles = (
    await q("select role from roles where e=$1 and uid=$2", e, uid)
  ).map((x) => x.role);
  const org = !!u.admin || roles.includes("Organizatör"),
    live = ev.status === "Yayında",
    now = ev.clock,
    c = ev.config;
  check(live || org || (ev.status === "Arşiv" && a === "revoke"));
  const [me] = await q(
    "select * from applications where e=$1 and uid=$2",
    e,
    uid,
  );
  const member = me?.state === "Katılıyor",
    team = me?.team;
  const one = async (s: string, ...p: unknown[]) => {
    const [row] = await q(s, ...p);
    check(row, "Kayıt bulunamadı veya durum değişti.", 409);
    return row;
  };
  const notify = (who: string, body: string) =>
    q(
      "insert into messages(e,uid,body) values($1,$2,$3)",
      e,
      who,
      ev.title + " · " + body,
    );
  const all = (body: string) =>
    q(
      "insert into messages(e,uid,body) select e,uid,$2 from applications where e=$1 and state='Katılıyor'",
      e,
      ev.title + " · " + body,
    );
  const peer = async () =>
    one(
      "select * from applications where e=$1 and uid=$2 and state='Katılıyor'",
      e,
      id(b.uid),
    );
  const lesson = async () =>
    one("select * from lessons where e=$1 and id=$2", e, id(b.lesson));
  const isLessonStaff = async (
    l: { id: string; teacher: string; helper?: string | null },
    personId: string,
  ) => {
    if (l.teacher === personId || l.helper === personId) return true;
    return !!(
      await q(
        "select 1 from lesson_staff where e=$1 and lesson=$2 and uid=$3",
        e,
        l.id,
        personId,
      )
    ).length;
  };
  const marks = (rubric: string) => {
    const values = b.marks?.split(",").map((v) => num(str(v), 100, 0)) || [];
    const score = weighted(criteria(rubric), values);
    check(score !== null, "Her ölçüt için 0–100 arasında bir puan girin.", 400);
    return [JSON.stringify(values), score];
  };
  const entry = async (
    body: object,
    t: string | null = null,
    parent: string | null = null,
  ) =>
    one(
      "insert into entries(e,uid,team,kind,body,parent) values($1,$2,$3,$4,$5,$6) returning id",
      e,
      uid,
      t,
      a,
      body,
      parent,
    );
  const detail: Record<string, unknown> = { target: b.uid || b.id || b.lesson };
  if (ev.status === "Arşiv")
    check(["copy", "revoke", "create"].includes(a) && org);
  switch (a) {
    case "copy":
    case "create":
    case "edit": {
      check(org);
      if (a === "copy") {
        const item = await one(
          "insert into events(title,year,status,seats,opens,closes,starts,ends,results,config) select $2,year+1,'Taslak',seats,opens+interval '1 year',closes+interval '1 year',starts+interval '1 year',ends+interval '1 year',results+interval '1 year',config from events where id=$1 returning id",
          e,
          str(b.title, 80),
        );
        await q("insert into roles values($1,$2,'Organizatör')", item.id, uid);
        break;
      }
      check(/^#[0-9a-f]{6}$/i.test(b.color));
      criteria(b.criteria);
      criteria(b.rubric);
      const validFonts = [
        "Manrope",
        "Space Grotesk",
        "System",
        "Serif",
        "Mono",
      ];
      const validLayouts = ["classic", "compact", "showcase"];
      const fontFamily = b.fontFamily
        ? str(b.fontFamily, 40)
        : String(c?.fontFamily || "Manrope");
      check(validFonts.includes(fontFamily), "Geçersiz yazı tipi.", 400);
      const layout = b.layout
        ? str(b.layout, 30)
        : String(c?.layout || "classic");
      check(validLayouts.includes(layout), "Geçersiz ana sayfa düzeni.", 400);
      const secondaryColor = b.secondaryColor
        ? str(b.secondaryColor, 20)
        : String(c?.secondaryColor || "");
      if (secondaryColor)
        check(/^#[0-9a-f]{6}$/i.test(secondaryColor), "Geçersiz ikincil renk.", 400);
      const startsDate = stamp(b.starts);
      const evYear = b.year
        ? num(b.year, 2100, 2020)
        : startsDate.getUTCFullYear();
      const cfg: Record<string, unknown> = {
        ...c,
        description: str(b.description),
        place: str(b.place),
        contact:
          b.contact !== undefined
            ? b.contact
              ? str(b.contact, 300)
              : ""
            : c?.contact || "",
        rules:
          b.rules !== undefined
            ? b.rules
              ? str(b.rules, 4000)
              : ""
            : c?.rules || "",
        faq:
          b.faq !== undefined
            ? b.faq
              ? str(b.faq, 4000)
              : ""
            : c?.faq || "",
        theme: str(b.theme),
        color: b.color,
        secondaryColor,
        fontFamily,
        layout,
        logoFile:
          b.logoFile !== undefined
            ? b.logoFile
              ? id(b.logoFile)
              : ""
            : c?.logoFile || "",
        coverFile:
          b.coverFile !== undefined
            ? b.coverFile
              ? id(b.coverFile)
              : ""
            : c?.coverFile || "",
        backgroundFile:
          b.backgroundFile !== undefined
            ? b.backgroundFile
              ? id(b.backgroundFile)
              : ""
            : c?.backgroundFile || "",
        questions: str(b.questions),
        criteria: b.criteria,
        rubric: b.rubric,
        creative: str(b.creative),
        threshold: num(b.threshold, 100, 0),
        certificate: str(b.certificate),
        priorityBonusGrade:
          b.priorityBonusGrade !== undefined && b.priorityBonusGrade !== ""
            ? num(b.priorityBonusGrade, 50, 0)
            : Number(c?.priorityBonusGrade ?? 5),
        priorityBonusRejected:
          b.priorityBonusRejected !== undefined &&
          b.priorityBonusRejected !== ""
            ? num(b.priorityBonusRejected, 50, 0)
            : Number(c?.priorityBonusRejected ?? 5),
        programmerSeats:
          b.programmerSeats !== undefined && b.programmerSeats !== ""
            ? num(b.programmerSeats, 5000, 0)
            : Number(c?.programmerSeats ?? 0),
        designerSeats:
          b.designerSeats !== undefined && b.designerSeats !== ""
            ? num(b.designerSeats, 5000, 0)
            : Number(c?.designerSeats ?? 0),
        teamSize:
          b.teamSize !== undefined && b.teamSize !== ""
            ? num(b.teamSize, 20, 1)
            : Number(c?.teamSize ?? 3),
        programmersPerTeam:
          b.programmersPerTeam !== undefined && b.programmersPerTeam !== ""
            ? num(b.programmersPerTeam, 20, 0)
            : c?.programmersPerTeam !== undefined
              ? Number(c.programmersPerTeam)
              : undefined,
        designersPerTeam:
          b.designersPerTeam !== undefined && b.designersPerTeam !== ""
            ? num(b.designersPerTeam, 20, 0)
            : c?.designersPerTeam !== undefined
              ? Number(c.designersPerTeam)
              : undefined,
        allowOverbookInvites:
          b.allowOverbookInvites !== undefined
            ? b.allowOverbookInvites === "true" || b.allowOverbookInvites === "1"
            : Boolean(c?.allowOverbookInvites ?? false),
        creativeDeadline:
          b.creativeDeadline !== undefined
            ? b.creativeDeadline
              ? stamp(b.creativeDeadline).toISOString()
              : ""
            : c?.creativeDeadline || "",
        publicSchedule:
          b.publicSchedule !== undefined
            ? b.publicSchedule !== "false" && b.publicSchedule !== "0"
            : c?.publicSchedule !== false,
        publicTeams:
          b.publicTeams !== undefined
            ? b.publicTeams !== "false" && b.publicTeams !== "0"
            : c?.publicTeams !== false,
        publicGallery:
          b.publicGallery !== undefined
            ? b.publicGallery !== "false" && b.publicGallery !== "0"
            : c?.publicGallery !== false,
      };
      if (b.faculties) {
        try {
          const parsed = JSON.parse(b.faculties);
          check(
            parsed && typeof parsed === "object" && !Array.isArray(parsed),
            "Fakülte/bölüm listesi geçerli JSON nesnesi olmalı.",
            400,
          );
          cfg.faculties = parsed;
        } catch (err) {
          if (err instanceof Problem) throw err;
          throw new Problem(
            "Fakülte/bölüm listesi geçerli JSON biçiminde olmalıdır.",
            400,
          );
        }
      }
      const args = [
        str(b.title, 80),
        evYear,
        b.status,
        num(b.seats, 5000),
        ...[b.opens, b.closes, b.starts, b.ends, b.results].map(stamp),
        cfg,
      ];
      if (a === "edit") {
        const [counts] = await q(
          "select count(*) filter(where state in ('Davet','Katılıyor'))::int n,count(*)::int total from applications where e=$1",
          e,
        );
        check(
          counts.n <= Number(b.seats) &&
            (!counts.total ||
              (c.questions === cfg.questions && c.criteria === cfg.criteria)),
          "Mevcut başvurularla çelişen değişiklik.",
          409,
        );
        if (c.rubric !== cfg.rubric)
          check(!(await q("select 1 from jury where e=$1 limit 1", e)).length);
        detail.before = ev;
        await q(
          "update events set title=$1,year=$2,status=$3,seats=$4,opens=$5,closes=$6,starts=$7,ends=$8,results=$9,config=$10 where id=$11",
          ...args,
          e,
        );
        await q(
          "insert into theme_snapshots(e,version,snapshot) select $1,coalesce(max(version),0)+1,$2 from theme_snapshots where e=$1",
          e,
          {
            color: cfg.color,
            secondaryColor: cfg.secondaryColor,
            fontFamily: cfg.fontFamily,
            layout: cfg.layout,
            logoFile: cfg.logoFile,
            coverFile: cfg.coverFile,
            backgroundFile: cfg.backgroundFile,
            status: b.status,
          },
        );
        if (+ev.ends !== +stamp(b.ends)) await all("Teslim tarihi değişti.");
      } else {
        const item = await one(
          "insert into events(title,year,status,seats,opens,closes,starts,ends,results,config) values($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) returning id",
          ...args,
        );
        await q("insert into roles values($1,$2,'Organizatör')", item.id, uid);
        await q(
          "insert into theme_snapshots(e,version,snapshot) values($1,1,$2)",
          item.id,
          {
            color: cfg.color,
            secondaryColor: cfg.secondaryColor,
            fontFamily: cfg.fontFamily,
            layout: cfg.layout,
            logoFile: cfg.logoFile,
            coverFile: cfg.coverFile,
            backgroundFile: cfg.backgroundFile,
            status: b.status,
          },
        );
      }
      break;
    }
    case "unassign": {
      check(org && uid !== b.uid);
      await one(
        "delete from roles where e=$1 and uid=$2 and role=$3 returning role",
        e,
        id(b.uid),
        str(b.role),
      );
      detail.role = b.role;
      await notify(b.uid, "Kaldırılan rol · " + b.role);
      break;
    }
    case "role": {
      check(
        org &&
          ["Organizatör", "Jüri", "Eğitmen", "Yardımcı", "Mentor"].includes(
            b.role,
          ),
      );
      const person = await one(
        "select id from users where email=lower($1) and active and not disabled",
        str(b.email),
      );
      if (b.role === "Jüri")
        check(
          !(
            await q(
              "select 1 from applications where e=$1 and uid=$2",
              e,
              person.id,
            )
          ).length,
        );
      await q("insert into roles values($1,$2,$3)", e, person.id, b.role);
      detail.target = person.id;
      break;
    }
    case "apply":
    case "updateApplication": {
      check(
        live && now >= ev.opens && now < ev.closes && !roles.includes("Jüri"),
        "Başvuru alınmıyor.",
        409,
      );
      if (a === "updateApplication")
        check(
          me && me.state === "İncelemede",
          "Onaylanmış, davet edilmiş veya sonuçlanmış başvuru güncellenemez.",
          409,
        );
      check(
        isBaunEmail(u.email, demo, env.BAUN_EMAIL_DOMAINS),
        "Yalnızca Balıkesir Üniversitesi (@ogr.balikesir.edu.tr / @balikesir.edu.tr) e-posta adresi ile başvuru yapılabilir.",
        403,
      );
      const studentNo = str(b.student, 40);
      check(
        isValidStudentNumber(studentNo),
        "Geçerli bir BAÜN öğrenci numarası (9-12 rakam) girin.",
        400,
      );
      const phone = str(b.phone, 30);
      check(
        isValidPhone(phone),
        "Geçerli bir telefon numarası girin (örn. 05XXXXXXXXX).",
        400,
      );
      const grade = str(b.grade, 30);
      check(
        VALID_GRADES.includes(grade),
        "Geçerli bir sınıf seçin (Hazırlık, 1, 2, 3, 4, Yüksek Lisans).",
        400,
      );
      const gpa = normalizeGpa(b.gpa);
      check(gpa !== null, "GNO 0.00 ile 4.00 arasında olmalıdır.", 400);
      const category = str(b.category, 30);
      check(
        VALID_CATEGORIES.includes(category),
        "Kategori Programcı veya Tasarımcı olmalıdır.",
        400,
      );
      const faculty = str(b.faculty || b.school, 120);
      const department = str(b.department, 120);
      const fullName = str(b.fullName || u.name, 80);
      const qDefs = parseQuestionDefs(String(c.questions || ""));
      const answers = qDefs.map((qd) =>
        qd.required
          ? str(b[qd.key], 1500)
          : b[qd.key]
            ? str(b[qd.key], 1500)
            : "",
      );
      const info = {
        fullName,
        email: u.email,
        phone,
        school: str(b.school || "Balıkesir Üniversitesi", 120),
        faculty,
        department,
        student: studentNo,
        grade,
        gpa,
        category,
        skill: b.skill ? str(b.skill, 80) : category,
        github: url(b.github),
        portfolio: url(b.portfolio),
        experience: b.experience ? str(b.experience, 1500) : "",
        technologies: b.technologies ? str(b.technologies, 500) : "",
        motivation: b.motivation ? str(b.motivation, 1500) : "",
        answers,
        academic: true,
        baunEmail: true,
        baunDomainType: u.email.endsWith(".test")
          ? "synthetic_demo"
          : "institutional",
        obsIntegration: false,
      };
      if (a === "apply") {
        check(b.file, "Transkript PDF belgesi yüklenmesi zorunludur.", 400);
      }
      let transcriptId: string | null = me?.transcript || null;
      if (b.file) {
        await one(
          "select 1 from files where e=$1 and uid=$2 and id=$3 and mime='application/pdf' and coalesce(size_bytes, octet_length(data), 0)<=10485760",
          e,
          uid,
          id(b.file),
        );
        transcriptId = b.file;
      }
      check(
        transcriptId,
        "Transkript PDF belgesi yüklenmesi zorunludur.",
        400,
      );
      if (a === "apply") {
        await q(
          "insert into applications(e,uid,info,transcript,verification_status,verification_method) values($1,$2,$3,$4,'Beklemede','manual_pending')",
          e,
          uid,
          info,
          transcriptId,
        );
        await notify(uid, "Başvurunuz alındı.");
      } else {
        const prevInfo = (me.info || {}) as Record<string, unknown>;
        const transcriptChanged = !!(b.file && b.file !== me.transcript);
        const identityFields: Array<[string, unknown, unknown]> = [
          ["student", prevInfo.student, info.student],
          ["fullName", prevInfo.fullName, info.fullName],
          ["faculty", prevInfo.faculty || prevInfo.school, info.faculty],
          ["school", prevInfo.school, info.school],
          ["department", prevInfo.department, info.department],
          ["grade", prevInfo.grade, info.grade],
          ["gpa", Number(prevInfo.gpa), Number(info.gpa)],
          ["category", prevInfo.category, info.category],
          ["phone", prevInfo.phone, info.phone],
        ];
        const changedFields = identityFields
          .filter(([, prevVal, nextVal]) => String(prevVal ?? "") !== String(nextVal ?? ""))
          .map(([field]) => field);
        const identityChanged = changedFields.length > 0;
        const mustInvalidate =
          transcriptChanged ||
          identityChanged ||
          me.verification_method === "legacy_review_required";
        await q(
          mustInvalidate
            ? "update applications set info=$3,transcript=$4,verified=false,verification_status='Beklemede',verification_method='re_review_required',verification_note=$5,verified_by=null,verified_at=null where e=$1 and uid=$2"
            : "update applications set info=$3 where e=$1 and uid=$2",
          e,
          uid,
          info,
          ...(mustInvalidate
            ? [
                transcriptId,
                transcriptChanged
                  ? "Transkript güncellendi; yeniden manuel doğrulama gerekli"
                  : "Kimlik/akademik bilgi güncellendi (" +
                    changedFields.join(", ") +
                    "); yeniden manuel doğrulama gerekli",
              ]
            : []),
        );
        if (mustInvalidate && me.verified) {
          await q(
            "insert into messages(uid,e,body) select uid,$1,$2 from roles where e=$1 and role='Organizatör'",
            e,
            ev.title +
              " · Doğrulanmış başvuru güncellendi, yeniden doğrulama gerekiyor.",
          );
        }
        detail.transcriptChanged = transcriptChanged;
        detail.identityChanged = identityChanged;
        detail.changedFields = changedFields;
        detail.verificationInvalidated = mustInvalidate;
        await notify(
          uid,
          mustInvalidate
            ? "Başvurunuz güncellendi; öğrencilik durumunuz yeniden manuel doğrulama bekliyor."
            : "Başvurunuz güncellendi.",
        );
      }
      break;
    }
    case "verify": {
      check(org);
      const targetUid = id(b.uid);
      const decision = b.decision || "Onay";
      check(["Onay", "Red"].includes(decision), "Geçersiz doğrulama kararı.", 400);
      const appRow = await one(
        "select a.*,u.email from applications a join users u on u.id=a.uid where a.e=$1 and a.uid=$2",
        e,
        targetUid,
      );
      const note = b.note
        ? str(b.note, 300)
        : decision === "Onay"
          ? "BAÜN e-postası ve transkript organizatör tarafından manuel doğrulandı"
          : "Öğrencilik kanıtı doğrulanamadı";
      if (decision === "Onay") {
        check(
          appRow.transcript,
          "Transkript PDF belgesi olmadan öğrencilik doğrulanamaz.",
          409,
        );
        await one(
          "select 1 from files where id=$1 and e=$2 and uid=$3 and mime='application/pdf'",
          appRow.transcript,
          e,
          targetUid,
        );
        check(
          isBaunEmail(appRow.email, demo, env.BAUN_EMAIL_DOMAINS),
          "BAÜN kurumsal e-posta adresi olmadan doğrulama yapılamaz.",
          409,
        );
        check(
          isValidStudentNumber(appRow.info?.student || ""),
          "Geçerli BAÜN öğrenci numarası olmadan doğrulama yapılamaz.",
          409,
        );
        await q(
          "update applications set verified=true,verification_status='Doğrulandı',verification_method='manual_evidence',verification_note=$3,verified_by=$4,verified_at=now() where e=$1 and uid=$2",
          e,
          targetUid,
          note,
          uid,
        );
        detail.transcriptRef = appRow.transcript;
        detail.student = appRow.info?.student;
      } else {
        await q(
          "update applications set verified=false,verification_status='Reddedildi',verification_method='manual_evidence',verification_note=$3,verified_by=$4,verified_at=now() where e=$1 and uid=$2",
          e,
          targetUid,
          note,
          uid,
        );
        await notify(targetUid, "Öğrencilik doğrulaması reddedildi · " + note);
      }
      detail.decision = decision;
      detail.method = "manual_evidence";
      detail.reviewer = uid;
      detail.obsIntegration = false;
      detail.note = note;
      break;
    }
    case "review": {
      check(org && uid !== b.uid);
      const reviewNote = b.note ? str(b.note, 1000) : "";
      await q(
        "insert into reviews(e,applicant,uid,marks,score,note) values($1,$2,$3,$4,$5,$6) on conflict(e,applicant,uid) do update set marks=excluded.marks,score=excluded.score,note=excluded.note",
        e,
        id(b.uid),
        uid,
        ...marks(c.criteria),
        reviewNote,
      );
      detail.hasNote = !!reviewNote;
      break;
    }
    case "decide": {
      check(
        org && uid !== b.uid && ["Davet", "Yedek", "Ret"].includes(b.state),
      );
      const hrs = num(b.hours || "48", 720);
      await one(
        "update applications set state=$3,reason=$4,deadline=case when $3='Davet' then now()+$5*interval '1 hour' end where e=$1 and uid=$2 and state<>'Katılıyor' and ((verified and verification_status='Doğrulandı') or $3<>'Davet') returning uid",
        e,
        id(b.uid),
        b.state,
        str(b.reason),
        hrs,
      );
      await notify(
        b.uid,
        b.state +
          " · " +
          b.reason +
          (b.state === "Davet"
            ? " • " + hrs + " saat içinde onaylayın."
            : ""),
      );
      if (b.state === "Davet") {
        const admitSecret = token();
        await q(
          "insert into tickets values($1,$2,'admit',now()+$3*interval '1 hour')",
          digest(admitSecret),
          b.uid,
          hrs,
        );
        await q(
          "insert into messages(e,uid,body,private) values($1,$2,$3,true)",
          e,
          b.uid,
          ev.title +
            " · Kabul tek kullanımlık kimlik bağlantısı\n" +
            origin +
            "/#admit=" +
            admitSecret,
        );
      }
      detail.state = b.state;
      detail.reason = b.reason;
      break;
    }
    case "admitAccount": {
      check(org);
      const targetEmail = str(b.email, 254).toLowerCase();
      check(
        isBaunEmail(targetEmail, demo, env.BAUN_EMAIL_DOMAINS),
        "Yalnızca BAÜN e-posta adresi için hesap daveti oluşturulabilir.",
        400,
      );
      const targetName = str(b.name, 80);
      const hrs = num(b.hours || "48", 720);
      const tempPass = token().slice(0, 16);
      const existing = await q("select id from users where email=$1", targetEmail);
      const targetUid = existing.length
        ? existing[0].id
        : (
            await one(
              "insert into users(email,name,pass,active,must_change_password) values($1,$2,$3,false,true) returning id",
              targetEmail,
              targetName,
              await password(tempPass),
            )
          ).id;
      const [existingApp] = await q(
        "select * from applications where e=$1 and uid=$2",
        e,
        targetUid,
      );
      const hasVerifiedManualEvidence = Boolean(
        existingApp &&
          existingApp.verified === true &&
          existingApp.verification_status === "Doğrulandı" &&
          existingApp.verification_method === "manual_evidence" &&
          existingApp.verified_by &&
          existingApp.verified_at &&
          existingApp.transcript &&
          isValidStudentNumber(existingApp.info?.student || ""),
      );
      const admitSecret = token();
      await q(
        "insert into tickets values($1,$2,'admit',now()+$3*interval '1 hour')",
        digest(admitSecret),
        targetUid,
        hrs,
      );
      let invitedForAdmission = false;
      if (hasVerifiedManualEvidence && existingApp.state !== "Katılıyor") {
        // Preserve existing genuine manual verification evidence (verified_by, verified_at, transcript, note) untouched!
        await one(
          "update applications set state='Davet',reason=$3,deadline=now()+$4*interval '1 hour' where e=$1 and uid=$2 and verified and verification_status='Doğrulandı' and verification_method='manual_evidence' returning uid",
          e,
          targetUid,
          str(b.reason || "Kabul edildi"),
          hrs,
        );
        invitedForAdmission = true;
      }
      await q(
        "insert into messages(e,uid,body,private) values($1,$2,$3,true)",
        e,
        targetUid,
        ev.title +
          (invitedForAdmission
            ? " · Kabul edildiniz! Hesabınızı etkinleştirmek ve parolanızı belirlemek için tek kullanımlık bağlantı:\n"
            : " · Hesap oluşturma ve doğrulama daveti! Parolanızı belirleyip BAÜN başvuru ve transkript belgenizi yükleyin:\n") +
          origin +
          "/#admit=" +
          admitSecret,
      );
      detail.target = targetUid;
      detail.createdAccount = !existing.length;
      detail.invitedForAdmission = invitedForAdmission;
      detail.verificationRequired = !hasVerifiedManualEvidence;
      await q(
        "insert into audit(uid,e,action,details) values($1,$2,$3,$4)",
        uid,
        e,
        a,
        sanitizeAudit(detail),
      );
      return json({
        ok: true,
        accountCreated: !existing.length,
        invitedForAdmission,
        verificationRequired: !hasVerifiedManualEvidence,
      });
    }
    case "accept":
      await one(
        "update applications set state='Katılıyor' where e=$1 and uid=$2 and state='Davet' and deadline>now() and verified and verification_status='Doğrulandı' returning uid",
        e,
        uid,
      );
      break;
    case "decline": {
      const reason = b.reason ? str(b.reason, 300) : "Katılımcı daveti reddetti";
      await one(
        "update applications set state='Ret',reason=$3,deadline=null where e=$1 and uid=$2 and state='Davet' returning uid",
        e,
        uid,
        reason,
      );
      const [promoted] = await q(
        `update applications set state='Davet',deadline=now()+interval '48 hours' where e=$1 and uid=(
          select a.uid from applications a join users u on a.uid=u.id
          where a.e=$1 and a.state='Yedek' and a.verified and a.verification_status='Doğrulandı' and not u.disabled and u.active
          order by (select avg(score) from reviews r where r.e=a.e and r.applicant=a.uid) desc nulls last,a.created,a.uid limit 1
        ) returning uid`,
        e,
      );
      if (promoted) {
        await notify(
          promoted.uid,
          "Yedek daveti · Katılımınızı 48 saat içinde onaylayın.",
        );
      }
      detail.reason = reason;
      detail.promoted = promoted?.uid || null;
      break;
    }
    case "retryMail": {
      check(org);
      const msgId = id(b.id);
      await one(
        "update messages set retry=now(),tries=0,last_error='' where id=$1 and e=$2 and not sent and isfinite(retry) returning id",
        msgId,
        e,
      );
      detail.target = msgId;
      break;
    }
    case "lesson":
    case "assignLessonStaff":
    case "reschedule": {
      check(org);
      if (a === "reschedule") {
        detail.before = await lesson();
        delete (detail.before as { qr?: string }).qr;
        await q(
          "update lessons set at=$1,qr=null where id=$2",
          stamp(b.at),
          b.lesson,
        );
      } else if (a === "assignLessonStaff") {
        const l = await lesson();
        const staffUid = id(b.uid);
        const staffRole = str(b.role, 30);
        check(["Eğitmen", "Yardımcı"].includes(staffRole), "Geçersiz rol.", 400);
        await one(
          "select 1 from roles where e=$1 and uid=$2 and role=$3",
          e,
          staffUid,
          staffRole,
        );
        if (b.remove === "1" || b.remove === "true") {
          check(
            !(staffRole === "Eğitmen" && l.teacher === staffUid),
            "Ana eğitmen kaldırılamaz.",
            409,
          );
          await q(
            "delete from lesson_staff where e=$1 and lesson=$2 and uid=$3 and role=$4",
            e,
            l.id,
            staffUid,
            staffRole,
          );
        } else {
          await q(
            "insert into lesson_staff(e,lesson,uid,role) values($1,$2,$3,$4) on conflict do nothing",
            e,
            l.id,
            staffUid,
            staffRole,
          );
        }
        detail.lesson = l.id;
        detail.role = staffRole;
        break;
      } else {
        const valid = async (person: string, role: string) =>
          one(
            "select 1 from roles where e=$1 and uid=$2 and role=$3",
            e,
            id(person),
            role,
          );
        const teacherIds = Array.from(
          new Set(
            [b.teacher, ...(b.teachers ? b.teachers.split(",") : [])]
              .map((x) => x?.trim())
              .filter(Boolean),
          ),
        );
        check(teacherIds.length > 0, "En az bir eğitmen seçin.", 400);
        for (const tId of teacherIds) await valid(tId, "Eğitmen");
        const helperIds = Array.from(
          new Set(
            [b.helper, ...(b.helpers ? b.helpers.split(",") : [])]
              .map((x) => x?.trim())
              .filter(Boolean),
          ),
        );
        for (const hId of helperIds) await valid(hId, "Yardımcı");
        const primaryTeacher = teacherIds[0];
        const primaryHelper = helperIds.find((h) => h !== primaryTeacher) || null;
        const createdLesson = await one(
          "insert into lessons(e,title,at,minutes,teacher,helper,material,location,description) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id",
          e,
          str(b.title),
          stamp(b.at),
          num(b.minutes, 1440),
          primaryTeacher,
          primaryHelper,
          url(b.material),
          b.location ? str(b.location, 160) : "",
          b.description ? str(b.description, 1500) : "",
        );
        for (const tId of teacherIds) {
          await q(
            "insert into lesson_staff(e,lesson,uid,role) values($1,$2,$3,'Eğitmen') on conflict do nothing",
            e,
            createdLesson.id,
            tId,
          );
        }
        for (const hId of helperIds) {
          await q(
            "insert into lesson_staff(e,lesson,uid,role) values($1,$2,$3,'Yardımcı') on conflict do nothing",
            e,
            createdLesson.id,
            hId,
          );
        }
      }
      await all("Eğitim programı güncellendi.");
      break;
    }
    case "material": {
      const l = await lesson();
      check(org || (await isLessonStaff(l, uid)));
      const matType = b.materialType
        ? str(b.materialType, 40)
        : "Bağlantı";
      check(
        ["Not", "Sunum", "PDF", "Kaynak Kodu", "Video", "Bağlantı"].includes(
          matType,
        ),
        "Geçersiz materyal türü.",
        400,
      );
      if (b.file) {
        await one(
          "select 1 from files where id=$1 and e=$2 and uid=$3",
          id(b.file),
          e,
          uid,
        );
      }
      check(
        b.url || b.file || b.text,
        "Bağlantı, dosya veya açıklama girin.",
        400,
      );
      await entry({
        lesson: l.id,
        lessonTitle: l.title,
        title: str(b.title, 120),
        materialType: matType,
        url: url(b.url),
        file: b.file || "",
        text: b.text ? str(b.text, 1500) : "",
      });
      detail.lesson = l.id;
      break;
    }
    case "declareDuration": {
      const l = await lesson();
      check(await isLessonStaff(l, uid), "Bu dersin görevlisi değilsiniz.", 403);
      const mins = num(b.minutes, 1440, 1);
      const note = b.note ? str(b.note, 300) : "";
      await entry({
        lesson: l.id,
        lessonTitle: l.title,
        minutes: mins,
        note,
      });
      await q(
        "insert into messages(uid,e,body) select uid,$1,$2 from roles where e=$1 and role='Organizatör'",
        e,
        ev.title + " · " + l.title + " için " + mins + " dk gerçekleşen süre beyanı girildi.",
      );
      detail.lesson = l.id;
      detail.minutes = mins;
      break;
    }
    case "qr":
    case "attend":
    case "scan": {
      const l = await lesson();
      if (a === "scan") {
        check(
          member && l.qr === digest(str(b.code)) && l.until_at > now,
          "Kod geçersiz veya süresi dolmuş.",
          403,
        );
        const lateMs = Number(c.lateMinutes ?? 15) * 60000;
        const attState = +now - +l.at > lateMs ? "Geç" : "Katıldı";
        await q(
          "insert into attendance values($1,$2,$3,$4)",
          e,
          l.id,
          uid,
          attState,
        );
        detail.lesson = l.id;
        detail.state = attState;
        break;
      }
      check(org || (await isLessonStaff(l, uid)));
      if (a === "qr") {
        const code = token();
        await q(
          "update lessons set qr=$1,until_at=now()+interval '2 minute' where id=$2",
          digest(code),
          l.id,
        );
        const link =
          process.env.APP_ORIGIN + "/?e=" + e + "#scan=" + l.id + "." + code;
        return json({ qr: await QRCode.toDataURL(link), link });
      }
      await peer();
      check(["Katıldı", "Geç", "Mazeretli", "Yok"].includes(b.state));
      detail.before = (
        await q(
          "select state from attendance where lesson=$1 and uid=$2",
          l.id,
          b.uid,
        )
      )[0];
      detail.state = b.state;
      detail.lesson = l.id;
      await q(
        "insert into attendance values($1,$2,$3,$4) on conflict(e,lesson,uid) do update set state=excluded.state",
        e,
        l.id,
        b.uid,
        b.state,
      );
      if (b.state === "Yok") {
        const [stat] = await q(
          "select count(*) as total,count(*) filter(where state in ('Katıldı','Geç','Mazeretli')) as valid from lessons ls left join attendance a on a.lesson=ls.id and a.uid=$1 where ls.e=$2 and ls.at<=now()",
          b.uid,
          e,
        );
        const rate = +stat.total ? Math.round((100 * +stat.valid) / +stat.total) : 100;
        await notify(
          b.uid,
          l.title +
            " için devamsızlık kaydı girildi." +
            (rate < Number(c.threshold ?? 70)
              ? ` Devam oranınız (%${rate}) gereken eşiğin (%${c.threshold ?? 70}) altına düştü.`
              : ""),
        );
      }
      break;
    }
    case "tariff": {
      check(org);
      const l = await lesson();
      const targetUid = id(b.uid);
      check(await isLessonStaff(l, targetUid));
      const hourly = num(b.rate);
      detail.hourly = hourly;
      detail.lesson = l.id;
      detail.target = targetUid;
      await q(
        "insert into rates values($1,$2,$3,$4) on conflict(e,lesson,uid) do update set hourly=excluded.hourly",
        e,
        l.id,
        targetUid,
        hourly,
      );
      break;
    }
    case "pay": {
      check(org);
      const l = await lesson();
      const targetUid = id(b.uid);
      check(await isLessonStaff(l, targetUid));
      const note = b.note ? str(b.note) : "";
      if (note)
        await one(
          "select 1 from payments where lesson=$1 and uid=$2 and note=''",
          l.id,
          targetUid,
        );
      const rateVal = b.rate
        ? num(b.rate)
        : (
            await one(
              "select hourly from rates where lesson=$1 and uid=$2",
              l.id,
              targetUid,
            )
          ).hourly;
      const minutesVal = num(b.minutes, 1440, note ? -1440 : 1);
      await q(
        "insert into payments(e,lesson,uid,rate,minutes,note,status) values($1,$2,$3,$4,$5,$6,'Onaylandı')",
        e,
        l.id,
        targetUid,
        rateVal,
        minutesVal,
        note,
      );
      detail.target = targetUid;
      detail.lesson = l.id;
      detail.minutes = minutesVal;
      detail.rate = Number(rateVal);
      detail.isCorrection = Boolean(note);
      detail.note = note;
      detail.reason = note;
      break;
    }
    case "paid": {
      check(org);
      const payNote = b.paymentNote ? str(b.paymentNote, 300) : "";
      const paidAt = b.paidAt ? stamp(b.paidAt) : now;
      await one(
        "update payments set paid=true,status='Ödendi',paid_at=$3,payment_note=$4 where e=$1 and id=$2 returning id",
        e,
        id(b.id),
        paidAt,
        payNote,
      );
      detail.paidAt = paidAt;
      detail.paymentNote = payNote;
      break;
    }
    case "preview":
    case "allocate":
    case "reallocate": {
      check(org);
      const size = num(b.size || String(c?.teamSize || 4), 20);
      const teamCountOpt = b.teamCount ? num(b.teamCount, 500, 1) : undefined;
      const minProgOpt =
        b.minProgrammers !== undefined && b.minProgrammers !== ""
          ? num(b.minProgrammers, 20, 0)
          : c?.programmersPerTeam !== undefined
            ? Number(c.programmersPerTeam)
            : undefined;
      const minDesOpt =
        b.minDesigners !== undefined && b.minDesigners !== ""
          ? num(b.minDesigners, 20, 0)
          : c?.designersPerTeam !== undefined
            ? Number(c.designersPerTeam)
            : undefined;

      if (a === "reallocate") {
        check(
          !(await q("select 1 from games where e=$1 limit 1", e)).length,
          "Oyun teslimi bulunan etkinlikte tüm takımlar sıfırlanamaz.",
          409,
        );
        const allParticipants = await q(
          "select uid,name,info->>'category' category,info->>'skill' skill from applications join users on id=uid where e=$1 and state='Katılıyor' order by uid",
          e,
        );
        check(allParticipants.length, "Dağıtılacak katılımcı yok.", 409);
        const plan = distributeBalanced(allParticipants, {
          size,
          teamCount: teamCountOpt,
          minProgrammers: minProgOpt,
          minDesigners: minDesOpt,
        });
        check(plan.ok, plan.error || "Kategori denge kuralı sağlanamıyor.", 409);
        await q("update applications set team=null where e=$1", e);
        await q(
          "delete from teams where e=$1 and id not in (select distinct team from entries where e=$1 and team is not null)",
          e,
        );
        const map = new Map<number, string>();
        const prefix = str(b.prefix || "Takım", 40);
        const suffix = String(Date.now()).slice(-4);
        const snapshot: Record<string, number> = {};
        for (const item of plan.assignments) {
          if (!map.has(item.team)) {
            map.set(
              item.team,
              (
                await one(
                  "insert into teams(e,name) values($1,$2) returning id",
                  e,
                  prefix + " " + item.team + "-" + suffix,
                )
              ).id,
            );
          }
          await q(
            "update applications set team=$1 where uid=$2 and e=$3",
            map.get(item.team),
            item.uid,
            e,
          );
          snapshot[item.uid] = item.team;
        }
        const reason = b.reason
          ? str(b.reason, 300)
          : "Takımlar yeniden oluşturuldu";
        await q(
          "insert into entries(e,uid,kind,body) values($1,$2,'team_history',$3)",
          e,
          uid,
          { action: "reallocate", reason, size, teams: snapshot },
        );
        detail.reason = reason;
        detail.teamCount = map.size;
        await all("Takım dağılımı yeniden oluşturuldu.");
        break;
      }

      const people = await q(
        "select uid,name,info->>'category' category,info->>'skill' skill from applications join users on id=uid where e=$1 and state='Katılıyor' and team is null order by uid",
        e,
      );
      check(people.length, "Dağıtılacak katılımcı yok.", 409);
      if (a === "preview") {
        const plan = distributeBalanced(people, {
          size,
          teamCount: teamCountOpt,
          minProgrammers: minProgOpt,
          minDesigners: minDesOpt,
        });
        check(plan.ok, plan.error || "Kategori denge kuralı sağlanamıyor.", 409);
        const byUid = new Map(people.map((p) => [p.uid, p]));
        return json({
          preview: plan.assignments.map((x) => ({
            ...byUid.get(x.uid),
            category: x.category,
            team: x.team,
          })),
        });
      }
      const map = new Map<number, string>();
      check(people.every((p) => b[p.uid]));
      const grouped = new Map<number, typeof people>();
      for (const p of people) {
        const n = num(b[p.uid], people.length);
        const arr = grouped.get(n) || [];
        arr.push(p);
        grouped.set(n, arr);
      }
      const teamNums = Array.from(grouped.keys());
      const reqProg =
        minProgOpt !== undefined
          ? minProgOpt
          : teamNums.length >= 2
            ? 1
            : 0;
      const reqDes =
        minDesOpt !== undefined ? minDesOpt : teamNums.length >= 2 ? 1 : 0;
      for (const [n, members] of grouped.entries()) {
        check(members.length <= size, "Takım boyutu aşıldı.", 400);
        const progCount = members.filter(
          (m) => normalizeCategory(m.category || m.skill) === "Programcı",
        ).length;
        const desCount = members.filter(
          (m) => normalizeCategory(m.category || m.skill) === "Tasarımcı",
        ).length;
        check(
          progCount >= reqProg && desCount >= reqDes,
          `Takım ${n} kategori denge koşulunu sağlamıyor (en az ${reqProg} programcı, ${reqDes} tasarımcı gerekli).`,
          409,
        );
      }
      const snapshot: Record<string, number> = {};
      for (const p of people) {
        const n = num(b[p.uid], people.length);
        if (!map.has(n))
          map.set(
            n,
            (
              await one(
                "insert into teams(e,name) values($1,$2) returning id",
                e,
                str(b.prefix || "Takım") + " " + n,
              )
            ).id,
          );
        await q(
          "update applications set team=$1 where uid=$2 and e=$3",
          map.get(n),
          p.uid,
          e,
        );
        detail[p.uid] = n;
        snapshot[p.uid] = n;
      }
      await q(
        "insert into entries(e,uid,kind,body) values($1,$2,'team_history',$3)",
        e,
        uid,
        { action: "allocate", size, teams: snapshot },
      );
      await all("Takım dağılımı tamamlandı.");
      break;
    }
    case "move": {
      check(org);
      const target = await peer();
      const targetTeam = id(b.team);
      const reason = b.reason ? str(b.reason, 300) : "Organizatör düzenlemesi";
      await q(
        "update applications set team=$1 where e=$2 and uid=$3",
        targetTeam,
        e,
        b.uid,
      );
      await q(
        "insert into entries(e,uid,team,kind,body) values($1,$2,$3,'team_history',$4)",
        e,
        uid,
        targetTeam,
        {
          action: "move",
          targetUid: b.uid,
          beforeTeam: target.team,
          afterTeam: targetTeam,
          reason,
        },
      );
      detail.beforeTeam = target.team;
      detail.team = targetTeam;
      detail.reason = reason;
      break;
    }
    case "withdraw": {
      const targetUid = b.uid && org ? id(b.uid) : uid;
      check(targetUid === uid || org);
      const targetApp = await one(
        "select * from applications where e=$1 and uid=$2 and state in ('Katılıyor','Davet')",
        e,
        targetUid,
      );
      const reason = b.reason ? str(b.reason, 300) : "Katılımcı ayrıldı";
      const prevTeam = targetApp.team;
      await q(
        "update applications set state='Ayrıldı',team=null,reason=$3 where e=$1 and uid=$2",
        e,
        targetUid,
        reason,
      );
      if (prevTeam) {
        await q(
          "insert into entries(e,uid,team,kind,body) values($1,$2,$3,'team_history',$4)",
          e,
          uid,
          prevTeam,
          { action: "withdraw", targetUid, previousTeam: prevTeam, reason },
        );
        await q(
          "insert into messages(uid,e,body) select uid,e,$2 from applications where e=$1 and team=$3 and state='Katılıyor'",
          e,
          ev.title + " · Takımınızdan bir üye ayrıldı.",
          prevTeam,
        );
      }
      await q(
        "insert into messages(uid,e,body) select uid,$1,$2 from roles where e=$1 and role='Organizatör'",
        e,
        ev.title + " · Katılımcı ayrıldı (" + reason + ").",
      );
      detail.target = targetUid;
      detail.previousTeam = prevTeam;
      detail.previousState = targetApp.state;
      detail.newState = "Ayrıldı";
      detail.reason = reason;
      break;
    }
    case "support": {
      check(org || roles.includes("Mentor"));
      const ticket = await one(
        "select team from entries where e=$1 and id=$2 and kind='mentor'",
        e,
        id(b.id),
      );
      await entry({ text: str(b.text) }, ticket.team, b.id);
      await q(
        "insert into messages(uid,e,body) select uid,e,$2 from applications where team=$1",
        ticket.team,
        ev.title + " · Mentor yanıtı geldi.",
      );
      break;
    }
    case "team": {
      check(member && team);
      if (b.file) {
        await one(
          "select 1 from files where id=$1 and e=$2 and uid=$3 and mime like 'image/%'",
          id(b.file),
          e,
          uid,
        );
        await q(
          "update teams set profile=$1,repo=$2,name=$3,logo=$4 where id=$5",
          str(b.text),
          url(b.repo),
          str(b.name),
          b.file,
          team,
        );
      } else {
        await q(
          "update teams set profile=$1,repo=$2,name=$3 where id=$4",
          str(b.text),
          url(b.repo),
          str(b.name),
          team,
        );
      }
      break;
    }
    case "task":
    case "log":
    case "mentor": {
      check(member && team);
      const assignee =
        a === "task" && b.assignee ? id(b.assignee) : null;
      await entry(
        {
          text: str(b.text),
          state: a === "mentor" ? "Açık" : "Yapılacak",
          assignee,
        },
        team,
      );
      break;
    }
    case "progress":
      check(
        team && member && ["Yapılacak", "Sürüyor", "Bitti"].includes(b.state),
      );
      await one(
        "update entries set body=body||$1 where id=$2 and team=$3 and kind='task' returning id",
        { state: b.state },
        id(b.id),
        team,
      );
      break;
    case "creative": {
      check(member);
      if (c.creativeDeadline) {
        const due = new Date(c.creativeDeadline);
        check(
          !Number.isNaN(due.getTime()) && now <= due,
          "Yaratıcı girdi gönderim süresi doldu.",
          409,
        );
      }
      const defs = parseCreativeDefs(String(c.creative || ""));
      const items = defs.map((def) => {
        const val = str(b[def.key], 500);
        if (def.type === "color") {
          check(
            /^#[0-9a-f]{6}$/i.test(val),
            `${def.label} için geçerli renk kodu (#RRGGBB) seçin.`,
            400,
          );
        }
        return { label: def.label, type: def.type, value: val };
      });
      const body = {
        items,
        answers: items.map((x) => x.value),
      };
      const [existing] = await q(
        "select id from entries where e=$1 and uid=$2 and kind='creative' order by created desc limit 1",
        e,
        uid,
      );
      if (existing) {
        await q(
          "update entries set body=$1,team=$2,created=now() where id=$3",
          body,
          team || null,
          existing.id,
        );
        detail.updated = true;
      } else {
        await entry(body, team || null);
      }
      break;
    }
    case "submit": {
      check(
        member && team && now >= ev.starts && now < ev.ends,
        "Teslim aralığı dışında veya takım bulunamadı.",
        409,
      );
      // Lock team row to serialize concurrent version allocation cleanly!
      await one("select id from teams where id=$1 and e=$2 for update", team, e);
      const teamMembers = await q(
        "select u.name, a.info->>'category' category from applications a join users u on u.id=a.uid where a.e=$1 and a.team=$2 and a.state='Katılıyor' order by u.name",
        e,
        team,
      );
      const info = {
        title: str(b.title),
        text: str(b.text, 2000),
        genre: b.genre ? str(b.genre, 80) : "",
        engine: str(b.engine),
        tech: str(b.tech),
        repo: url(str(b.repo)),
        downloadUrl: url(b.downloadUrl),
        instructions: b.instructions ? str(b.instructions, 2000) : "",
        video: url(b.video),
        cover: url(b.cover),
        coverFile: b.coverFile ? id(b.coverFile) : "",
        screens: url(b.screens),
        memberRoles: b.memberRoles
          ? str(b.memberRoles, 1500)
          : teamMembers
              .map((m) => `${m.name} (${m.category || "Üye"})`)
              .join(", "),
      };
      if (b.coverFile) {
        await one(
          "select 1 from files where id=$1 and e=$2 and uid=$3 and mime like 'image/%'",
          id(b.coverFile),
          e,
          uid,
        );
      }
      if (b.file)
        await one(
          "select 1 from files where id=$1 and e=$2 and uid=$3 and mime in ('application/zip','text/html')",
          id(b.file),
          e,
          uid,
        );
      await q(
        "insert into games(e,team,uid,info,asset,version) select $1,$2,$3,$4,$5,coalesce(max(version),0)+1 from games where team=$2",
        e,
        team,
        uid,
        info,
        b.file || null,
      );
      break;
    }
    case "assignJury": {
      check(org);
      const gameId = id(b.id);
      const judgeUid = id(b.uid);
      await one("select 1 from games where e=$1 and id=$2 and final", e, gameId);
      await one(
        "select 1 from roles where e=$1 and uid=$2 and role='Jüri'",
        e,
        judgeUid,
      );
      if (b.remove === "1" || b.remove === "true") {
        await q(
          "delete from jury_assignments where e=$1 and game=$2 and uid=$3",
          e,
          gameId,
          judgeUid,
        );
      } else {
        await q(
          "insert into jury_assignments(e,game,uid) values($1,$2,$3) on conflict do nothing",
          e,
          gameId,
          judgeUid,
        );
      }
      detail.game = gameId;
      detail.target = judgeUid;
      break;
    }
    case "final":
    case "publish": {
      check(org);
      if (a === "final")
        await one(
          "update games set final=true where e=$1 and id=$2 returning id",
          e,
          id(b.id),
        );
      else
        await one(
          "update games set public=true where e=$1 and id=$2 and final returning id",
          e,
          id(b.id),
        );
      break;
    }
    case "judge": {
      check(roles.includes("Jüri") && now < ev.results);
      const gameId = id(b.id);
      await one(
        "select id from games where e=$1 and id=$2 and final and team is distinct from $3 and uid<>$4",
        e,
        gameId,
        team || null,
        uid,
      );
      const hasAssignments = (
        await q("select 1 from jury_assignments where e=$1 limit 1", e)
      ).length;
      if (hasAssignments) {
        check(
          (
            await q(
              "select 1 from jury_assignments where e=$1 and game=$2 and uid=$3",
              e,
              gameId,
              uid,
            )
          ).length,
          "Bu oyun için jüri atamanız bulunmuyor.",
          403,
        );
      }
      await q(
        "insert into jury values($1,$2,$3,$4,$5,$6,$7) on conflict(e,game,uid) do update set marks=excluded.marks,score=excluded.score,feedback=excluded.feedback,approved=excluded.approved",
        e,
        gameId,
        uid,
        ...marks(c.rubric),
        str(b.feedback),
        b.approved === "Onay",
      );
      break;
    }
    case "vote": {
      check(now < ev.results);
      const targetGame = await one(
        "select id,team from games where id=$1 and e=$2 and public",
        id(b.id),
        e,
      );
      check(
        !team || targetGame.team !== team,
        "Kendi takımınızın oyununa oy veremezsiniz.",
        403,
      );
      await q("insert into votes values($1,$2,$3)", e, targetGame.id, uid);
      break;
    }
    case "announce": {
      check(org);
      await q(
        `insert into messages(uid,e,body,due) select distinct uid,$1::uuid,$2::text,$3::timestamptz from (select uid,role from roles where e=$1 union select uid,state from applications where e=$1) r where $4='Tümü' or role=$4`,
        e,
        ev.title + " · " + str(b.text),
        b.due ? stamp(b.due) : now,
        str(b.role),
      );
      break;
    }
    case "question":
    case "answer":
    case "rating":
    case "excuse": {
      const l = await lesson();
      check(
        a === "answer"
          ? org || (await isLessonStaff(l, uid))
          : member,
      );
      if (a === "rating") {
        const score = num(b.rating, 5);
        const text = str(b.text);
        const [existing] = await q(
          "select id from entries where e=$1 and uid=$2 and kind='rating' and body->>'lessonId'=$3 limit 1",
          e,
          uid,
          l.id,
        );
        if (existing) {
          await q(
            "update entries set body=$1,created=now() where id=$2",
            { lessonId: l.id, lesson: l.title, text, rating: score },
            existing.id,
          );
        } else {
          await entry({ lessonId: l.id, lesson: l.title, text, rating: score });
        }
        break;
      }
      const parentId = a === "answer" && b.parent ? id(b.parent) : null;
      await entry(
        {
          lessonId: l.id,
          lesson: l.title,
          text: str(b.text),
          rating: null,
        },
        null,
        parentId,
      );
      break;
    }
    case "post": {
      check(org || member);
      if (b.file)
        await one(
          "select 1 from files where id=$1 and e=$2 and uid=$3 and mime like 'image/%'",
          id(b.file),
          e,
          uid,
        );
      await entry({
        text: str(b.text),
        album: b.album || "",
        tags: b.tags || "",
        taggedTeam: b.taggedTeam ? id(b.taggedTeam) : "",
        taggedUser: b.taggedUser ? id(b.taggedUser) : "",
        video: url(b.video),
        file: b.file || "",
        visibility: b.visibility === "Herkes" ? "Herkes" : "Katılımcılar",
      });
      break;
    }
    case "like":
    case "comment":
    case "report": {
      const p = await one(
        "select * from entries where e=$1 and id=$2 and kind='post' and not hidden",
        e,
        id(b.id),
      );
      check(member || org || p.body.visibility === "Herkes");
      await entry(
        {
          text: a === "like" ? "" : str(b.text),
          visibility: p.body.visibility,
        },
        null,
        p.id,
      );
      break;
    }
    case "hide":
      check(org);
      await one(
        "update entries set hidden=true where e=$1 and (id=$2 or parent=$2) and kind in ('post','comment','like') returning id",
        e,
        id(b.id),
      );
      break;
    case "sponsor":
    case "income":
    case "expense":
    case "equipment":
    case "food":
    case "duty":
    case "award": {
      check(org);
      if (a === "sponsor" && b.file) {
        await one(
          "select 1 from files where id=$1 and e=$2 and uid=$3 and mime like 'image/%'",
          id(b.file),
          e,
          uid,
        );
      }
      await entry(
        {
          text: str(b.text),
          category: b.category || "",
          amount: num(b.amount || "0", 100000000, 0),
          url: url(b.url),
          logo: b.file || "",
          quantity: b.quantity ? num(b.quantity, 10000, 1) : undefined,
          inventoryCode: b.inventoryCode ? str(b.inventoryCode, 60) : undefined,
          workspace: b.workspace ? str(b.workspace, 120) : undefined,
          status: a === "duty" ? b.status || "Yapılacak" : undefined,
          assignee: a === "duty" && b.assignee ? id(b.assignee) : undefined,
        },
        b.team ? id(b.team) : null,
      );
      break;
    }
    case "dutyStatus": {
      check(org);
      const nextStatus = str(b.status, 30);
      check(
        ["Yapılacak", "Sürüyor", "Tamamlandı"].includes(nextStatus),
        "Geçersiz görev durumu.",
        400,
      );
      await one(
        "update entries set body=body||$1 where e=$2 and id=$3 and kind='duty' returning id",
        { status: nextStatus },
        e,
        id(b.id),
      );
      detail.status = nextStatus;
      break;
    }
    case "issue": {
      check(org);
      const targetUid = id(b.uid);
      const certRole = b.role ? str(b.role, 30) : "Katılımcı";
      check(
        ["Katılımcı", "Eğitmen", "Yardımcı", "Jüri", "Ödül"].includes(certRole),
        "Geçersiz belge rolü.",
        400,
      );
      if (certRole === "Katılımcı") {
        await peer();
        const [v] = await q(
          "select count(*) as total,count(*) filter(where state in ('Katıldı','Geç','Mazeretli')) as valid from lessons l left join attendance a on lesson=l.id and uid=$1 where l.e=$2 and l.at<=now()",
          targetUid,
          e,
        );
        check(
          +v.total > 0 && (100 * v.valid) / v.total >= c.threshold,
          "Devam koşulu sağlanmadı.",
          409,
        );
      } else if (certRole === "Ödül") {
        await peer();
      } else {
        await one(
          "select 1 from roles where e=$1 and uid=$2 and role=$3",
          e,
          targetUid,
          certRole,
        );
      }
      const person = await one("select name from users where id=$1", targetUid);
      const awardTitle = b.awardTitle ? str(b.awardTitle, 120) : "";
      const certTitle =
        certRole === "Katılımcı"
          ? c.certificate
          : certRole === "Ödül"
            ? awardTitle || "Başarı ve Ödül Belgesi"
            : certRole + " Teşekkür Belgesi";
      await q(
        "insert into certificates(e,uid,details) values($1,$2,$3)",
        e,
        targetUid,
        {
          name: person.name,
          title: certTitle,
          event: ev.title,
          role: certRole,
          awardTitle,
          accent: c.color || "#427359",
        },
      );
      await notify(targetUid, certTitle + " sertifikanız hazır.");
      detail.role = certRole;
      break;
    }
    case "issueEligible": {
      check(org);
      let issuedCount = 0;
      const eligibleParticipants = await q(
        `select a.uid, u.name from applications a join users u on u.id=a.uid
         where a.e=$1 and a.state='Katılıyor'
         and (select count(*) from lessons l where l.e=$1 and l.at<=now()) > 0
         and (100.0 * (select count(*) from lessons l join attendance at on at.lesson=l.id and at.uid=a.uid where l.e=$1 and l.at<=now() and at.state in ('Katıldı','Geç','Mazeretli')) / (select count(*) from lessons l where l.e=$1 and l.at<=now())) >= $2`,
        e,
        Number(c.threshold ?? 70),
      );
      for (const p of eligibleParticipants) {
        const res = await q(
          "insert into certificates(e,uid,details) values($1,$2,$3) on conflict do nothing returning id",
          e,
          p.uid,
          {
            name: p.name,
            title: c.certificate,
            event: ev.title,
            role: "Katılımcı",
            accent: c.color || "#427359",
          },
        );
        if (res.length) {
          issuedCount++;
          await notify(p.uid, "Sertifikanız hazır.");
        }
      }
      const staffRoles = await q(
        "select r.uid, r.role, u.name from roles r join users u on u.id=r.uid where r.e=$1 and r.role in ('Eğitmen','Yardımcı','Jüri')",
        e,
      );
      for (const sr of staffRoles) {
        const res = await q(
          "insert into certificates(e,uid,details) values($1,$2,$3) on conflict do nothing returning id",
          e,
          sr.uid,
          {
            name: sr.name,
            title: sr.role + " Teşekkür Belgesi",
            event: ev.title,
            role: sr.role,
            accent: c.color || "#427359",
          },
        );
        if (res.length) {
          issuedCount++;
          await notify(sr.uid, sr.role + " belgeniz hazır.");
        }
      }
      detail.issuedCount = issuedCount;
      return json({ ok: true, issuedCount });
    }
    case "githubInspect": {
      check(org);
      const targetUrl = url(str(b.url, 500));
      const summary = await fetchGitHubSummary(targetUrl);
      detail.targetUrl = targetUrl;
      detail.status = summary.status;
      return json({ ok: true, github: summary });
    }
    case "revoke":
      check(org);
      await one(
        "update certificates set revoked=true where e=$1 and id=$2 returning id",
        e,
        id(b.id),
      );
      break;
    default:
      throw new Problem("Bilinmeyen işlem.", 404);
  }
  await q(
    "insert into audit(uid,e,action,details) values($1,$2,$3,$4)",
    uid,
    e,
    a,
    sanitizeAudit(detail),
  );
  return ok;
}
