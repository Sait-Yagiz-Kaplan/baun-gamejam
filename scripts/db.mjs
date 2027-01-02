import pg from "pg";
import fs from "node:fs";
import { password } from "../packages/domain/index.mjs";
const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
await c.connect();
const q = async (s, ...p) => (await c.query(s, p)).rows?.[0]?.id;
try {
  await q("begin");
  await q("select pg_advisory_xact_lock(437665)");
  await q("create table if not exists migrations(id text primary key)");
  for (const f of fs
    .readdirSync("db")
    .filter((x) => x.endsWith(".sql"))
    .sort()) {
    if (!(await q("select id from migrations where id=$1", f))) {
      await q(fs.readFileSync("db/" + f, "utf8"));
      await q("insert into migrations values($1)", f);
    }
  }
  const env = process.env;
  await q(
    "create table if not exists installation(singleton boolean primary key check(singleton),demo boolean not null)",
  );
  await q(
    "insert into installation values(true,$1) on conflict do nothing",
    env.DEMO === "1",
  );
  if (
    !(await q(
      "select 1 as id from installation where demo=$1",
      env.DEMO === "1",
    ))
  )
    throw Error("Demo ve üretim için ayrı veritabanı kullanın");
  if (env.DEMO === "1") {
    if (
      !/^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(env.APP_ORIGIN) ||
      env.DEMO_PASSWORD?.length < 16 ||
      !env.DEMO_PASSWORD
    )
      throw Error("Yerel demo ayarlarını kontrol edin");
    if (!(await q("select id from users limit 1"))) {
      const people = [
        ["admin@example.test", "Sistem Yöneticisi", true],
        ["org@example.test", "Ekin Güneş", false],
        ["juri@example.test", "Defne Kaya", false],
        ["egitmen@example.test", "Umut Yıldız", false],
        ["asistan@example.test", "Yağmur Ak", false],
        ["aday@example.test", "Mert Eren", false],
        ["efe@example.test", "Efe Aslan", false],
        ["ada@example.test", "Ada Tan", false],
        ["cem@example.test", "Cem Işık", false],
        ["deniz@example.test", "Deniz Çınar", false],
        ["ece@example.test", "Ece Yaz", false],
        ["can@example.test", "Can Çelik", false],
        ["ogrenci@ogr.balikesir.edu.test", "Selin Kaya", false],
        ["ogrenci2@ogr.balikesir.edu.test", "Kerem Demir", false],
      ];
      const u = [];
      for (const [email, fullName, isAdmin] of people)
        u.push(
          await q(
            "insert into users(email,name,pass,active,admin) values($1,$2,$3,true,$4) returning id",
            email,
            fullName,
            await password(env.DEMO_PASSWORD),
            isAdmin,
          ),
        );
      const now = Date.now(),
        day = 86400000;
      for (let i = 0; i < 3; i++) {
        const start = now + [21, -1, -365][i] * day;
        const e = await q(
          "insert into events(title,status,seats,opens,closes,starts,ends,results,config) values($1,$2,$3,$4,$5,$6,$7,$8,$9) returning id",
          ["Kış Jam", "Kampüs Jam", "Bahar Jam"][i],
          i === 2 ? "Arşiv" : "Yayında",
          [80, 48, 60][i],
          ...[-42, -7, 0, 2, 4].map((d) => new Date(start + d * day)),
          {
            place: "Balıkesir Üniversitesi",
            theme: ["Sıfır noktası", "Zaman döngüsü", "Yankı"][i],
            color: ["#bdff52", "#68e3ff", "#ffad73"][i],
            description:
              "48 saat boyunca ekibini kur, fikrini oynanabilir bir oyuna dönüştür. Tasarımcılar, geliştiriciler ve sanatçılar aynı kampüste buluşuyor.",
            questions: "Neden katılmak istiyorsun?",
            criteria: "Deneyim:40,Portfolyo:60",
            rubric: "Oynanış:50,Sanat:30,Ses:20",
            creative:
              "Kavram 1|concept,Kavram 2|concept,Renk 1|color,Renk 2|color,Cümle|sentence",
            programmerSeats: [54, 32, 40][i],
            designerSeats: [26, 16, 20][i],
            teamSize: 3,
            threshold: 70,
            certificate: "Katılım Belgesi",
          },
        );
        for (const [j, r] of [
          "Organizatör",
          "Jüri",
          "Eğitmen",
          "Yardımcı",
        ].entries())
          await q("insert into roles values($1,$2,$3)", e, u[j + 1], r);
        const lesson = await q(
          "insert into lessons(e,title,at,minutes,teacher,helper,material) values($1,'Godot ile hızlı prototipleme',$2,90,$3,$4,'https://godotengine.org/') returning id",
          e,
          new Date(start - 3 * day),
          u[3],
          u[4],
        );
        await q(
          "insert into entries(e,uid,kind,body) values($1,$2,'sponsor',$3)",
          e,
          u[1],
          { text: "Piksel Atölye", category: "Ayni", amount: 3000 },
        );
        for (let j = 0; j < 3; j++) {
          const team = i
            ? await q(
                "insert into teams(e,name) values($1,$2) returning id",
                e,
                ["Orbit", "Gece Vardiyası", "Küp"][j],
              )
            : null;
          for (const [k, uid] of u.slice(6 + j * 2, 8 + j * 2).entries()) {
            const cat = k === 0 ? "Programcı" : "Tasarımcı";
            const grades = ["2", "3", "1", "4", "2", "3"];
            const idx = j * 2 + k;
            await q(
              "insert into applications(e,uid,info,verified,verification_status,verification_method,state,team) values($1,$2,$3,true,'Doğrulandı','synthetic_seed',$4,$5)",
              e,
              uid,
              {
                school: "Balıkesir Üniversitesi",
                faculty:
                  cat === "Programcı"
                    ? "Mühendislik Fakültesi"
                    : "Güzel Sanatlar Fakültesi",
                department:
                  cat === "Programcı"
                    ? "Bilgisayar Mühendisliği"
                    : "Grafik Sanatlar",
                phone: "055500010" + String(idx + 1).padStart(2, "0"),
                grade: grades[idx % grades.length],
                gpa: Number((3.1 + (idx % 5) * 0.15).toFixed(2)),
                category: cat,
                skill: cat,
                student: "2024137090" + String(idx + 1).padStart(2, "0"),
                experience: "Sentetik demo oyun geliştirme deneyimi",
                technologies: cat === "Programcı" ? "Godot, TypeScript" : "Blender, Aseprite",
                motivation: "Takımla 48 saatte oyun üretmek",
                baunEmail: true,
                academic: true,
                obsIntegration: false,
              },
              i ? "Katılıyor" : "İncelemede",
              team,
            );
            await q(
              "insert into messages(uid,e,body,sent) values($1,$2,$3,true)",
              uid,
              e,
              i ? "Takımın hazır." : "Başvurun alındı.",
            );
            if (i)
              await q(
                "insert into attendance values($1,$2,$3,'Katıldı')",
                e,
                lesson,
                uid,
              );
          }
          if (i) {
            const g = await q(
              "insert into games(e,team,uid,version,info,final,public) values($1,$2,$3,1,$4,$5,$5) returning id",
              e,
              team,
              u[6 + j * 2],
              {
                title: ["Ay İstasyonu", "Son Vapur", "Orman Ruhu"][j],
                engine: ["Godot", "Unity", "Godot"][j],
                text: [
                  "Terk edilmiş bir üste kayıp sinyali takip et.",
                  "Gece yarısından önce iskeleye ulaş.",
                  "Ormanın seslerini izleyerek bulmacaları çöz.",
                ][j],
                tech: "2D",
              },
              i === 2,
            );
            await q(
              "insert into entries(e,uid,team,kind,body) values($1,$2,$3,'task',$4)",
              e,
              u[6 + j * 2],
              team,
              { text: "Ana menüyü tamamla", state: "Yapılacak" },
            );
            if (i === 2)
              await q(
                "insert into jury values($1,$2,$3,$4,$5,'Başarılı atmosfer',true)",
                e,
                g,
                u[2],
                JSON.stringify(Array(3).fill(92 - j * 5)),
                92 - j * 5,
              );
          }
        }
      }
    }
    const archive = await q(
      "select id from events where title='Bahar Jam' and status='Arşiv'",
    );
    if (
      archive &&
      !(await q("select id from teams where e=$1 and name='Yörünge'", archive))
    ) {
      const author = await q(
        "select id from users where email='efe@example.test'",
      );
      const t = await q(
        "insert into teams(e,name) values($1,'Yörünge') returning id",
        archive,
      );
      const asset = await q(
        "insert into files(e,uid,mime,data) values($1,$2,'text/html',$3) returning id",
        archive,
        author,
        fs.readFileSync("scripts/orbit.html"),
      );
      await q(
        "insert into games(e,uid,team,version,info,asset,final,public) values($1,$2,$3,1,$4,$5,true,true)",
        archive,
        author,
        t,
        {
          title: "Yörünge Sinyali",
          engine: "Canvas",
          tech: "HTML5",
          text: "Ay istasyonunda beş sinyali yakala.",
        },
        asset,
      );
    }
  } else if (env.ADMIN_EMAIL && env.ADMIN_PASSWORD?.length >= 16) {
    await q(
      "insert into users(email,name,pass,active,admin) values(lower($1),$2,$3,true,true) on conflict do nothing",
      env.ADMIN_EMAIL,
      "Yönetici",
      await password(env.ADMIN_PASSWORD),
    );
  }
  await q("commit");
  console.log("Veritabanı hazır");
} finally {
  await c.end();
}
