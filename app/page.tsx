"use client";
import {
  useState,
  useEffect,
  FormEvent,
  CSSProperties,
  ReactNode,
} from "react";
import {
  Sun,
  Moon,
  ArrowUpRight,
  ArrowRight,
  CalendarDays,
  MapPin,
  UsersRound,
  Gamepad2,
  Check,
  Bell,
  ChevronRight,
  Clock3,
  Search,
  LogOut,
  Menu,
  X,
  Trophy,
  Download,
} from "lucide-react";
import Image from "next/image";
type Dict = Record<string, string>;
type EventInfo = {
  id: string;
  title: string;
  year?: number;
  status: string;
  opens: string;
  closes: string;
  starts: string;
  ends: string;
  results: string;
  seats: number;
  participants: number;
  applicants: number;
  teams: number;
  games: number;
  metrics?: Record<string, number>;
  config: Dict;
  roles: string[];
};
type Row = Dict & {
  info: Dict;
  body: Dict;
  details: Dict;
  reviews?: Array<{
    uid: string;
    reviewer: string;
    score: string;
    marks: number[];
    note: string;
  }>;
  rank?: number;
  suggested_list?: string;
  priority_score?: number;
  grade_priority?: boolean;
};
type State = {
  player: string;
  demo: boolean;
  org: boolean;
  staff: boolean;
  member: boolean;
  judge: boolean;
  effectiveRoles?: string[];
  catalog?: Record<string, string[]>;
  events: EventInfo[];
  ev: EventInfo;
  u: Dict;
  me?: Row;
  apps: Row[];
  teams: Row[];
  teamProgress?: Array<{
    teamId: string;
    teamName: string;
    members: number;
    tasksTodo: number;
    tasksDoing: number;
    tasksDone: number;
    devlogs: number;
    versions: number;
    hasFinal: boolean;
    hasPublic: boolean;
  }>;
  users: Row[];
  people: Row[];
  games: Row[];
  juryProgress?: Array<{
    uid: string;
    name: string;
    expected: number;
    approved: number;
    drafts: number;
  }>;
  analytics?: {
    byFaculty: Record<string, number>;
    byDepartment: Record<string, number>;
    byGrade: Record<string, number>;
    byCategory: Record<string, number>;
    byState: Record<string, number>;
    repeatApplicants: number;
    avgAttendance: number;
    trainingHours: number;
  } | null;
  rates: Row[];
  payments: Row[];
  feeSummary?: Array<{
    uid: string;
    name: string;
    total_minutes: number;
    total_amount: string;
    paid_amount: string;
  }>;
  mailQueue?: Array<{
    id: string;
    email: string;
    due: string;
    sent: boolean;
    tries: number;
    retry: string;
    last_error: string;
  }>;
  attendance: Row[];
  attendanceHistory?: Array<{
    action: string;
    at: string;
    details: Record<string, unknown>;
  }>;
  attendanceReport?: Array<{
    uid: string;
    name: string;
    attended: number;
    total: number;
    rate: number;
    meetsThreshold: boolean;
  }>;
  roles: Row[];
  entries: Row[];
  missingCreative?: Array<{ uid: string; name: string; team: string | null }>;
  lessons: Row[];
  inbox: Dict[];
  certs: Row[];
  audit: Row[];
};
const dt = (s: string, time = false) =>
  new Date(s).toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    year: "numeric",
    ...(time ? { hour: "2-digit", minute: "2-digit" } : {}),
  });
const inputDate = (s: string) =>
  new Date(Date.parse(s) - new Date(s).getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 16);
const phases = (v: EventInfo, t: number) =>
  v.status === "Arşiv"
    ? "Arşiv"
    : v.status === "Taslak"
      ? "Taslak"
      : t < Date.parse(v.opens)
        ? "Yakında"
        : t < Date.parse(v.closes)
          ? "Başvurular açık"
          : t < Date.parse(v.starts)
            ? "Eğitim"
            : t < Date.parse(v.ends)
              ? "Yarışma sürüyor"
              : t < Date.parse(v.results)
                ? "Jüri aşaması"
                : "Tamamlandı";
const art = (v: EventInfo) =>
  v.config?.coverFile
    ? "/api/file?id=" + v.config.coverFile
    : v.config?.backgroundFile
      ? "/api/file?id=" + v.config.backgroundFile
      : "/scene" +
        (v.status === "Arşiv" ? 2 : v.title.includes("Kampüs") ? 1 : 0) +
        ".png";
const fontCss = (name?: string) =>
  name === "Space Grotesk"
    ? '"Space Grotesk Variable", sans-serif'
    : name === "Serif"
      ? "Georgia, serif"
      : name === "Mono"
        ? "ui-monospace, monospace"
        : name === "System"
          ? "system-ui, sans-serif"
          : '"Manrope Variable", sans-serif';
const fields: Dict = {
  title: "Başlık",
  year: "Yıl",
  contact: "İletişim bilgisi",
  rules: "Yarışma kuralları",
  faq: "SSS (her satır: Soru | Yanıt)",
  secondaryColor: "İkincil tema rengi",
  fontFamily: "Yazı tipi",
  layout: "Ana sayfa düzeni",
  genre: "Oyun türü",
  downloadUrl: "İndirme bağlantısı",
  instructions: "Oynanış talimatları",
  memberRoles: "Ekip üyeleri ve görevleri",
  quantity: "Adet",
  inventoryCode: "Envanter kodu",
  workspace: "Çalışma alanı",
  url: "Web bağlantısı",
  email: "E-posta",
  name: "Ad soyad",
  password: "Parola",
  currentPassword: "Mevcut parola",
  decision: "Doğrulama kararı",
  fullName: "Ad soyad",
  phone: "Telefon (05XXXXXXXXX)",
  faculty: "Fakülte / Yüksekokul",
  school: "Üniversite",
  department: "Bölüm",
  student: "Öğrenci numarası",
  grade: "Sınıf",
  gpa: "Genel Not Ortalaması (0.00–4.00)",
  experience: "Önceki oyun geliştirme deneyimi",
  technologies: "Bilinen teknoloji ve araçlar",
  motivation: "Katılım motivasyonu",
  priorityBonusGrade: "2./3. sınıf öncelik puanı",
  priorityBonusRejected: "Önceki yıl ret öncelik puanı",
  github: "GitHub",
  portfolio: "Portfolyo",
  text: "Açıklama",
  video: "Video bağlantısı",
  skill: "Uzmanlık",
  seats: "Kontenjan",
  programmerSeats: "Programcı kontenjanı (0=sınırsız)",
  designerSeats: "Tasarımcı kontenjanı (0=sınırsız)",
  teamSize: "Varsayılan takım boyutu",
  programmersPerTeam: "Takım başına min. programcı",
  designersPerTeam: "Takım başına min. tasarımcı",
  minProgrammers: "Min. programcı / takım",
  minDesigners: "Min. tasarımcı / takım",
  teamCount: "Takım sayısı",
  creativeDeadline: "Yaratıcı girdi son tarihi",
  theme: "Yarışma teması",
  color: "Vurgu rengi",
  place: "Konum",
  description: "Tanıtım",
  opens: "Başvuru başlangıcı",
  closes: "Son başvuru",
  starts: "Jam başlangıcı",
  ends: "Teslim sonu",
  results: "Sonuçlar",
  threshold: "Devam eşiği (%)",
  certificate: "Belge başlığı",
  questions: "Sorular (virgülle)",
  creative: "Yaratıcı alanlar",
  criteria: "Başvuru ölçütleri",
  rubric: "Jüri ölçütleri",
  minutes: "Süre (dk)",
  at: "Tarih ve saat",
  material: "Materyal",
  materialType: "Materyal türü",
  location: "Ders konumu",
  paymentNote: "Ödeme açıklaması",
  awardTitle: "Ödül başlığı",
  rate: "Saatlik ücret (₺)",
  note: "Düzeltme gerekçesi",
  id: "Belge numarası",
  marks: "Puanlar (virgülle)",
  reason: "Gerekçe",
  role: "Rol",
  state: "Durum",
  hours: "Davet süresi (saat)",
  uid: "Kişi",
  team: "Takım",
  teacher: "Eğitmen",
  helper: "Yardımcı",
  size: "Takım büyüklüğü",
  prefix: "Takım adı kökü",
  repo: "Kaynak kodu",
  engine: "Oyun motoru",
  tech: "Teknolojiler",
  cover: "Kapak bağlantısı",
  screens: "Ekran görüntüleri",
  approved: "Karar",
  feedback: "Geri bildirim",
  rating: "Puan (1–5)",
  category: "Kategori",
  tags: "Etiketler",
  amount: "Tutar (₺)",
  album: "Albüm",
  visibility: "Görünürlük",
  due: "Gönderim zamanı",
  status: "Yayın durumu",
  bio: "Hakkımda",
};
type Field = string | [string, string[], string?];
const dtKeys = [
  "at",
  "due",
  "opens",
  "closes",
  "starts",
  "ends",
  "results",
  "creativeDeadline",
];
const roles = ["Organizatör", "Eğitmen", "Yardımcı", "Jüri", "Mentor"];
const money = (n: number) =>
  n.toLocaleString("tr-TR", { style: "currency", currency: "TRY" });
const safe = (x: unknown) => String(x ?? "");
function section(label: string, body: ReactNode, open = false) {
  return (
    <details open={open}>
      <summary>{label}</summary>
      {body}
    </details>
  );
}
async function api(path: string, data?: Dict | File) {
  const res = await fetch(
    "/api/" + path,
    data
      ? {
          method: "POST",
          headers: {
            "x-jam": "1",
            "Content-Type":
              data instanceof File ? data.type : "application/json",
          },
          body: data instanceof File ? data : JSON.stringify(data),
        }
      : { cache: "no-store" },
  );
  const v = await res.json();
  if (!res.ok) throw Error(v.error);
  return v;
}
async function uploadWithProgress(
  path: string,
  file: File,
  onProgress: (pct: number) => void,
): Promise<Dict> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", "/api/" + path);
    xhr.setRequestHeader("x-jam", "1");
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");
    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable) {
        onProgress(Math.min(100, Math.round((ev.loaded / ev.total) * 100)));
      }
    };
    xhr.onload = () => {
      try {
        const parsed = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) resolve(parsed);
        else reject(Error(parsed.error || "Dosya yüklenemedi."));
      } catch {
        reject(Error("Dosya yüklenemedi."));
      }
    };
    xhr.onerror = () => reject(Error("Ağ hatası nedeniyle dosya yüklenemedi."));
    xhr.send(file);
  });
}
function addr(tab: string, e = "", game = "") {
  return (
    "/?tab=" +
    encodeURIComponent(tab) +
    (e ? "&e=" + e : "") +
    (game ? "&game=" + game : "")
  );
}
export default function Page() {
  const [size, saveSize] = useState("4");
  const [data, set] = useState<State>(),
    [tab, setTab] = useState("Ana sayfa"),
    [error, fail] = useState(""),
    [msg, say] = useState(""),
    [busy, lock] = useState(false),
    [light, toggle] = useState(false),
    [mobile, menu] = useState(false),
    [filter, search] = useState(""),
    [yearFilter, setYearFilter] = useState(""),
    [albumFilter, setAlbumFilter] = useState(""),
    [dateFilter, setDateFilter] = useState(""),
    [liveWall, setLiveWall] = useState(false),
    [appPage, setAppPage] = useState(1),
    [appSort, setAppSort] = useState("priority"),
    [uploadPct, setUploadPct] = useState<number | null>(null),
    [tick, time] = useState(0),
    [qr, code] = useState<Dict>(),
    [preview, plan] = useState<Dict[]>([]),
    [secret, remember] = useState(""),
    [game, gameId] = useState("");
  useEffect(() => {
    const p = new URLSearchParams(location.search),
      [mode, key] = location.hash.slice(1).split("=");
    const target =
      key && ["activate", "reset", "admit", "scan"].includes(mode)
        ? mode
        : p.get("tab") || "Ana sayfa";
    const load = () =>
      api("state" + (p.get("e") ? "?e=" + p.get("e") : ""))
        .then(set)
        .catch((x) => fail(x.message));
    Promise.resolve().then(() => {
      setTab(target);
      remember(key);
      gameId(p.get("game") || "");
      toggle(localStorage.theme === "light");
      time(Date.now());
      return load();
    });
    const t = setInterval(() => time(Date.now()), 1000),
      refresh = setInterval(load, target === "Duvar" ? 10000 : 60000);
    return () => {
      clearInterval(t);
      clearInterval(refresh);
    };
  }, []);
  useEffect(() => {
    if (msg || error) {
      const t = setTimeout(() => {
        say("");
        if (data) fail("");
      }, 5000);
      return () => clearTimeout(t);
    }
  }, [msg, error, data]);
  if (!data)
    return (
      <main aria-live="polite">
        {error ? (
          <>
            <p>{error}</p>
            <a href={addr("Ana sayfa")}>Başlangıca dön</a>
          </>
        ) : (
          <div className="skeleton">BAUN GameJam</div>
        )}
      </main>
    );
  const d = data,
    u = d.u,
    ev = d.ev,
    e = ev?.id || "",
    cfg = ev?.config || {},
    me = d.me,
    logged = !!u.id,
    org = d.org || !!u.admin,
    staff = d.staff,
    member = d.member,
    teams = d.teams || [],
    team = teams.find((x) => x.id === me?.team),
    apps = d.apps || [],
    entries = d.entries || [],
    people = d.people || [],
    games = d.games || [],
    all = d.events;
  const phase = ev ? phases(ev, tick) : "",
    active = ev?.status !== "Arşiv",
    open = phase === "Başvurular açık";
  const navigate = (s: string, event = e) => {
    location.href = addr(s, event);
  };
  const nav = (s: string, label = s, event = e) => (
    <a key={s} className={tab === s ? "selected" : ""} href={addr(s, event)}>
      {label}
    </a>
  );
  const panel = [
    "Panelim",
    "Program",
    "Takım",
    "Teslimler",
    "Duvar",
    "Belgeler",
    "Bildirimler",
    ...(org
      ? ["Etkinlik yönetimi", "Adaylar", "Organizasyon", "İşlem geçmişi"]
      : []),
    ...(staff ? ["Hakedişler"] : []),
    ...(d.judge ? ["Jüri"] : []),
    ...(u.admin ? ["Hesaplar"] : []),
    "Profil",
  ];
  const list = (kind: string) =>
    entries.filter((x) => x.kind === kind && !x.hidden);
  const teamOpts = teams.map((x) => x.id + "|" + x.name),
    personOpts = people.map((x) => x.uid + "|" + x.name);
  const teacher = (role: string) =>
    (d.roles || [])
      .filter((x) => x.role === role)
      .map((x) => x.uid + "|" + x.name);
  const matches = (r: unknown) =>
    JSON.stringify(r)
      .toLocaleLowerCase("tr")
      .includes(filter.toLocaleLowerCase("tr"));
  const find = (
    <label className="search">
      <Search size={16} />
      <input
        aria-label="Filtrele"
        placeholder="Filtrele…"
        value={filter}
        onChange={(x) => search(x.target.value)}
      />
    </label>
  );
  async function send(a: string, b: Dict, form: HTMLFormElement) {
    if (
      [
        "disable",
        "logoutAll",
        "access",
        "anonymize",
        "retention",
        "unassign",
        "decide",
        "final",
        "publish",
        "allocate",
        "reallocate",
        "withdraw",
        "paid",
        "pay",
        "revoke",
        "hide",
        "edit",
        "issue",
        "vote",
      ].includes(a) ||
      b.approved === "Onay"
    ) {
      if (!confirm("İşlemi onaylıyor musun?")) return;
    }
    lock(true);
    fail("");
    say("");
    try {
      if (a === "verifyDoc") {
        const x = await api("verify?id=" + encodeURIComponent(b.id));
        say(
          (x.holder || x.details?.holder || "Sahip") +
            " · " +
            (x.event || x.details?.event || "") +
            " · " +
            (x.revoked ? "İptal edildi" : "Geçerli"),
        );
        return;
      }
      if (
        a === "excel" ||
        a === "csv" ||
        a === "candidatesCsv" ||
        a === "candidatesExcel"
      ) {
        const isCand = a === "candidatesCsv" || a === "candidatesExcel";
        const rows = isCand
          ? [
              [
                "Sıra",
                "Önerilen Liste",
                "Ad Soyad",
                "E-posta",
                "Telefon",
                "Öğrenci No",
                "Fakülte",
                "Bölüm",
                "Sınıf",
                "GNO",
                "Kategori",
                "Doğrulama",
                "Puan",
                "Öncelik Puanı",
                "Önceki Ret",
                "Durum",
                "Gerekçe",
              ],
              ...apps.filter(matches).map((x) => [
                x.rank ?? "",
                x.suggested_list ?? "",
                x.info?.fullName || x.name,
                x.email,
                x.info?.phone || "",
                x.info?.student || "",
                x.info?.faculty || x.info?.school || "",
                x.info?.department || "",
                x.info?.grade || "",
                x.info?.gpa ?? "",
                x.info?.category || x.info?.skill || "",
                x.verification_status || (x.verified ? "Doğrulandı" : "Beklemede"),
                x.score ?? "",
                x.priority_score ?? "",
                x.rejected ?? 0,
                x.state,
                x.reason || "",
              ]),
            ]
          : [
              [
                "Etkinlik",
                "Başvuru",
                "Katılım",
                "Takım",
                "Oyun",
                "Ret",
                "Davet",
                "Yedek",
                "Eğitim (dk)",
                "Hakediş (TL)",
                "Gelir (TL)",
                "Diğer gider (TL)",
                "Onaylı puan",
                "Beklenen puan",
              ],
              ...all.map((v) => [
                v.title,
                v.applicants,
                v.participants,
                v.teams,
                v.games,
                ...[
                  "rejected",
                  "invited",
                  "reserve",
                  "minutes",
                  "fees",
                  "income",
                  "outlay",
                  "scored",
                  "expected",
                ].map((k) => v.metrics?.[k] ?? ""),
              ]),
            ];
        const isCsv = a === "csv" || a === "candidatesCsv";
        const blob = isCsv
          ? new Blob(
              [
                "\ufeff" +
                  rows
                    .map((r) =>
                      r
                        .map(
                          (c) =>
                            '"' +
                            String(c)
                              .replace(/^[=+@-]/, "'$&")
                              .replaceAll('"', '""') +
                            '"',
                        )
                        .join(";"),
                    )
                    .join("\r\n"),
              ],
              { type: "text/csv" },
            )
          : new Blob([
              await (
                await import("write-excel-file/browser")
              )
                .default(rows.map((r) => r.map((value) => ({ value }))))
                .toBlob()
                .then((v: Blob) => v.arrayBuffer()),
            ]);
        const link = document.createElement("a");
        link.href = URL.createObjectURL(blob);
        link.download =
          (isCand ? "BAUN-GameJam-Adaylar." : "BAUN-GameJam.") +
          (isCsv ? "csv" : "xlsx");
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 3000);
        return;
      }
      const file = new FormData(form).get("upload");
      if (file instanceof File && file.size) {
        setUploadPct(0);
        b.file = (
          await uploadWithProgress("upload?e=" + e, file, setUploadPct)
        ).id;
        setUploadPct(100);
      }
      const result = await api(a, { e, ...b });
      if (a === "login") {
        if (location.hash.startsWith("#scan")) location.reload();
        else navigate("Panelim");
        return;
      }
      if (["logout", "logoutAll", "disable"].includes(a)) {
        location.href = addr("Ana sayfa");
        return;
      }
      if (a === "preview") {
        saveSize(b.size);
        plan(result.preview);
        return;
      }
      if (a === "qr") {
        code(result);
        return;
      }
      if (["activate", "reset", "redeemAdmission", "scan"].includes(a)) {
        navigate(a === "scan" ? "Program" : "Giriş");
        return;
      }
      if (["forgot", "register"].includes(a)) {
        say("Uygun hesap için e-posta bağlantısı gönderim kuyruğuna alındı.");
        form.reset();
        return;
      }
      if (a === "allocate") plan([]);
      const fresh = await api("state" + (e ? "?e=" + e : ""));
      set(fresh);
      say("İşlem başarılı.");
      form.reset();
      if (a === "apply") navigate("Panelim");
    } catch (err) {
      fail((err as Error).message || "İşlem tamamlanamadı.");
    } finally {
      lock(false);
      setUploadPct(null);
    }
  }
  function form(
    a: string,
    label: string,
    inputs: Field[] = [],
    params: Dict = {},
    defaults: Dict = {},
  ) {
    const submit = (x: FormEvent<HTMLFormElement>) => {
      x.preventDefault();
      const b: Dict = { ...params };
      for (const [k, v] of new FormData(x.currentTarget))
        if (typeof v === "string")
          b[k] = v && dtKeys.includes(k) ? new Date(v).toISOString() : v;
      void send(a, b, x.currentTarget);
    };
    return (
      <form onSubmit={submit} className={inputs.length ? "fields" : "inline"}>
        {inputs.map((f) => {
          const [raw, opts, caption] =
              typeof f === "string" ? [f, undefined, undefined] : f,
            k = raw.split(":")[0].replace("?", ""),
            req = !raw.includes("?"),
            val = defaults[k] ?? "",
            type = dtKeys.includes(k)
              ? "datetime-local"
              : ["email", "password", "currentPassword", "color"].includes(k) ||
                  raw.includes(":color")
                ? k === "currentPassword"
                  ? "password"
                  : raw.includes(":color")
                    ? "color"
                    : k
                : [
                      "github",
                      "repo",
                      "portfolio",
                      "cover",
                      "screens",
                      "material",
                      "video",
                    ].includes(k)
                  ? "url"
                  : [
                        "threshold",
                        "rating",
                        "minutes",
                        "rate",
                        "size",
                        "amount",
                        "hours",
                        "seats",
                      ].includes(k)
                    ? "number"
                    : "text";
          return (
            <label key={k}>
              {caption || fields[k] || k}
              {!req && " (isteğe bağlı)"}
              {k === "upload" ? (
                <input
                  type="file"
                  name={k}
                  accept={
                    a === "apply" || a === "updateApplication"
                      ? ".pdf"
                      : a === "post" || a === "team"
                        ? ".png,.jpg,.jpeg"
                        : ".zip,.html"
                  }
                  required={req}
                />
              ) : opts?.length || (opts && !caption) ? (
                <select name={k} defaultValue={val} required={req}>
                  {!req && <option value="">—</option>}
                  {opts.map((s) => (
                    <option key={s} value={s.split("|")[0]}>
                      {s.split("|")[1] || s}
                    </option>
                  ))}
                </select>
              ) : [
                  "description",
                  "text",
                  "feedback",
                  "bio",
                  "experience",
                  "motivation",
                  "rules",
                  "faq",
                  "instructions",
                  "memberRoles",
                ].includes(k) ? (
                <textarea name={k} defaultValue={val} required={req} />
              ) : (
                <input
                  type={type}
                  name={k}
                  defaultValue={val}
                  required={req}
                  minLength={k === "password" ? 12 : undefined}
                  autoComplete={
                    k === "password"
                      ? a === "login"
                        ? "current-password"
                        : "new-password"
                      : undefined
                  }
                />
              )}
            </label>
          );
        })}
        <button className={inputs.length ? "primary" : "small"} disabled={busy}>
          {label}
        </button>
      </form>
    );
  }
  const auth = (
    <div className="auth">
      <h2>
        {tab === "Kayıt"
          ? "Hesap oluştur"
          : tab === "Şifremi unuttum"
            ? tab
            : "Giriş yap"}
      </h2>
      {tab === "Kayıt"
        ? form("register", "Kayıt ol", ["name", "email", "password"])
        : tab === "Şifremi unuttum"
          ? form("forgot", "Bağlantı gönder", ["email"])
          : form("login", "Giriş yap", ["email", "password"])}
      <p>Parola en az 12 karakter olmalı.</p>
      <div className="row">
        {nav("Giriş")}
        {nav("Kayıt", "Kayıt ol")}
        {nav("Şifremi unuttum")}
      </div>
    </div>
  );
  function cards(items: EventInfo[]) {
    return (
      <div className="cards">
        {items.map((v) => (
          <a key={v.id} className="card" href={addr("Etkinlik", v.id)}>
            <div
              className="cover"
              style={{ backgroundImage: "url(" + art(v) + ")" }}
            >
              <span className="pill" style={{ color: v.config.color }}>
                ● {phases(v, tick)}
              </span>
            </div>
            <div className="pad">
              <h3>
                {v.title}
                <ArrowUpRight />
              </h3>
              <p>
                <CalendarDays />
                {dt(v.starts)}
              </p>
              <p>
                <UsersRound />
                {v.participants} katılımcı · {v.seats} kontenjan
              </p>
            </div>
          </a>
        ))}
      </div>
    );
  }
  const left = ev
    ? Math.max(
        0,
        Date.parse(
          open ? ev.closes : phase === "Eğitim" ? ev.starts : ev.ends,
        ) - tick,
      )
    : 0;
  const hero = ev && (
    <div
      className="hero"
      style={{
        backgroundImage:
          "linear-gradient(90deg,#0b0b20f7 0%,#100e29c9 29%,transparent 67%), url(" +
          art(ev) +
          ")",
      }}
    >
      <div className="heroBody">
        <div className="eyebrow">
          <i />
          {phase}
        </div>
        <h1>
          {ev.title}
          <b>.</b>
        </h1>
        <p>{cfg.description}</p>
        <div className="row meta">
          <span>
            <CalendarDays />
            {dt(ev.starts)} – {dt(ev.ends)}
          </span>
          <span>
            <MapPin />
            {cfg.place}
          </span>
        </div>
        <div className="row">
          <a
            className="primary"
            href={addr(me ? "Panelim" : open ? "Başvur" : "Program", e)}
          >
            {me ? "Panelime git" : open ? "Hemen başvur" : "Programı gör"}
            <ArrowRight />
          </a>
          {tab === "Ana sayfa" && (
            <a className="outline" href={addr("Etkinlik", e)}>
              Etkinliği incele
            </a>
          )}
        </div>
      </div>
      {left > 0 && (
        <div className="timer">
          <Clock3 />
          {[86400, 3600, 60, 1].map((n, i) => (
            <span key={n}>
              {String(
                Math.floor(left / 1000 / n) %
                  (i === 0 ? 10000 : i === 1 ? 24 : 60),
              ).padStart(2, "0")}
              <small>{["Gün", "Saat", "Dk", "Sn"][i]}</small>
            </span>
          ))}
        </div>
      )}
    </div>
  );
  const stats = (
    <div className="stats">
      {[
        ["Başvuru", ev?.applicants],
        ["Katılımcı", ev?.participants],
        ["Takım", ev?.teams],
        ["Yayımlanan oyun", ev?.games],
      ].map(([l, v]) => (
        <div key={l}>
          {l}
          <strong>{v || 0}</strong>
        </div>
      ))}
    </div>
  );
  const summary = (
    <>
      <h2>Etkinlik takvimi</h2>
      {(["opens", "closes", "starts", "ends", "results"] as const).map((k) => (
        <div className="line" key={k}>
          {fields[k]}
          <strong>{dt(ev[k], true)}</strong>
        </div>
      ))}
      {cfg.theme && <h3>Yarışma teması · {cfg.theme}</h3>}
      <div className="row">
        {nav("Program")}
        {nav("Oyunlar", "Oyun vitrini")}
        {nav("Duvar")}
      </div>
      {cfg.contact && <p>İletişim: {cfg.contact}</p>}
      {cfg.rules && (
        <article>
          <h3>Yarışma kuralları</h3>
          <p>{cfg.rules}</p>
        </article>
      )}
      {cfg.faq && (
        <article>
          <h3>Sıkça Sorulan Sorular</h3>
          {String(cfg.faq)
            .split("\n")
            .filter(Boolean)
            .map((line, idx) => (
              <p key={idx}>{line}</p>
            ))}
        </article>
      )}
      <h3>Sponsorlar</h3>
      {list("sponsor").map((x) => (
        <div className="row" key={x.id}>
          {x.body.logo && (
            <Image
              unoptimized
              width={40}
              height={40}
              src={"/api/file?id=" + x.body.logo}
              alt={x.body.text}
            />
          )}
          <p>
            {x.body.url ? (
              <a href={x.body.url}>{x.body.text}</a>
            ) : (
              x.body.text
            )}{" "}
            {x.body.category ? `(${x.body.category})` : ""}
          </p>
        </div>
      ))}
      <h3>Organizatörler, Eğitmenler ve Jüri</h3>
      <p>
        {(d.roles || []).map((r) => `${r.name} (${r.role})`).join(" · ") ||
          "Henüz atanmış rol yok."}
      </p>
    </>
  );
  const fee = (d.payments || []).reduce((n, p) => n + Number(p.amount), 0);
  const dynamic = (s: string): Field[] =>
    String(s || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .map((v, i) => {
        const [labelPart, , reqPart] = v.split("|").map((p) => p.trim());
        const optional =
          labelPart.endsWith("?") ||
          reqPart?.toLowerCase() === "optional" ||
          reqPart?.toLowerCase() === "opsiyonel";
        const cleanLabel = labelPart.replace(/\?$/, "").trim();
        return [optional ? "q" + i + "?" : "q" + i, [], cleanLabel];
      });
  const creativeFields = (s: string): Field[] =>
    String(s || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .map((v, i) => {
        const [labelPart, typePart] = v.split("|").map((p) => p.trim());
        const isColor =
          typePart === "color" || /renk|color/i.test(labelPart);
        return [isColor ? `q${i}:color` : `q${i}`, [], labelPart];
      });
  const catalog = d.catalog || {
    "Mühendislik Fakültesi": ["Bilgisayar Mühendisliği"],
    "Güzel Sanatlar Fakültesi": ["Grafik Sanatlar"],
  };
  const facultyOpts = Object.keys(catalog);
  const deptOpts = Array.from(new Set(Object.values(catalog).flat()));
  const applyFields = (isUpdate: boolean): Field[] => [
    "fullName",
    "student",
    "phone",
    ["faculty", facultyOpts],
    ["department", deptOpts],
    ["grade", ["Hazırlık", "1", "2", "3", "4", "Yüksek Lisans"]],
    "gpa",
    ["category", ["Programcı", "Tasarımcı"]],
    "github?",
    "portfolio?",
    "experience?",
    "technologies?",
    "motivation?",
    [
      isUpdate ? "upload?" : "upload",
      [],
      isUpdate ? "Yeni Transkript PDF (en fazla 10 MB)" : "Transkript PDF (en fazla 10 MB)",
    ],
    ...dynamic(cfg.questions),
  ];
  const sel: Field = ["uid", personOpts];
  const evFields: Field[] = [
    "title",
    "year?",
    ["status", ["Taslak", "Yayında", "Arşiv"]],
    "seats",
    "programmerSeats?",
    "designerSeats?",
    "teamSize?",
    "programmersPerTeam?",
    "designersPerTeam?",
    "place",
    "contact?",
    "description",
    "rules?",
    "faq?",
    "theme",
    "color",
    "secondaryColor?",
    ["fontFamily?", ["Manrope", "Space Grotesk", "System", "Serif", "Mono"]],
    ["layout?", ["classic", "compact", "showcase"]],
    "opens",
    "closes",
    "starts",
    "ends",
    "results",
    "creativeDeadline?",
    "questions",
    "criteria",
    "creative",
    "rubric",
    "threshold",
    "certificate",
  ];
  const evDefaults = ev
    ? {
        ...cfg,
        title: ev.title,
        status: ev.status,
        seats: String(ev.seats),
        opens: inputDate(ev.opens),
        closes: inputDate(ev.closes),
        starts: inputDate(ev.starts),
        ends: inputDate(ev.ends),
        results: inputDate(ev.results),
        creativeDeadline: cfg.creativeDeadline
          ? inputDate(cfg.creativeDeadline)
          : "",
      }
    : {};
  const count = (d.lessons || []).filter(
    (l) => Date.parse(l.at) <= tick,
  ).length;
  const attendance = (uid: string) =>
    count
      ? Math.round(
          (100 *
            d.attendance.filter(
              (x) =>
                x.uid === uid &&
                x.state !== "Yok" &&
                d.lessons.some(
                  (l) => l.id === x.lesson && Date.parse(l.at) <= tick,
                ),
            ).length) /
            count,
        )
      : 0;
  function page(): ReactNode {
    if (tab === "activate")
      return form("activate", "Hesabımı etkinleştir", [], { token: secret });
    if (tab === "reset")
      return form("reset", "Parolayı yenile", ["password"], { token: secret });
    if (tab === "admit")
      return (
        <div className="auth">
          <h2>Kabul hesabını etkinleştir ve parola belirle</h2>
          {form("redeemAdmission", "Parolayı belirle ve etkinleştir", ["password"], {
            token: secret,
          })}
        </div>
      );
    if (tab === "Sertifika")
      return (
        <div className="auth">
          <h2>Sertifika doğrula</h2>
          {form("verifyDoc", "Doğrula", ["id"])}
        </div>
      );
    if (tab === "Etkinlikler" || tab === "Arşiv") {
      const years = Array.from(
        new Set(
          all.map((v) => String(v.year || new Date(v.starts).getFullYear())),
        ),
      ).sort((a, b) => Number(b) - Number(a));
      return (
        <>
          <h2>{tab}</h2>
          <div className="row">
            {find}
            <label>
              Yıl
              <select
                aria-label="Yıl filtresi"
                value={yearFilter}
                onChange={(evSel) => setYearFilter(evSel.target.value)}
              >
                <option value="">Tüm yıllar</option>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {cards(
            all.filter(
              (v) =>
                (tab === "Etkinlikler" || v.status === "Arşiv") &&
                (!yearFilter ||
                  String(v.year || new Date(v.starts).getFullYear()) ===
                    yearFilter) &&
                matches(v),
            ),
          )}
        </>
      );
    }
    if (["Giriş", "Kayıt", "Şifremi unuttum"].includes(tab)) return auth;
    if (!ev)
      return u.admin ? (
        form("create", "İlk etkinliği oluştur", evFields)
      ) : (
        <p>Henüz yayımlanmış etkinlik yok.</p>
      );
    if (tab === "Ana sayfa")
      return (
        <>
          {hero}
          <div className="line heading">
            <h2>Etkinlikler</h2>
            <a href={addr("Etkinlikler")}>
              Tümünü gör <ArrowRight />
            </a>
          </div>
          {cards(all.slice(0, 3))}
        </>
      );
    if (tab === "Etkinlik")
      return (
        <>
          {hero}
          {stats}
          {summary}
          <h2>Takımlar</h2>
          {teams.map((t) => (
            <div className="line" key={t.id}>
              {t.name}
              <p>{t.profile}</p>
            </div>
          ))}
        </>
      );
    if (tab === "Program")
      return (
        <>
          {!d.lessons.length && <p>Henüz eğitim yok.</p>}
          {org &&
            active &&
            section(
              "Yeni eğitim",
              form("lesson", "Ekle", [
                "title",
                "at",
                "minutes",
                "location?",
                "description?",
                ["teacher", teacher("Eğitmen")],
                ["helper?", teacher("Yardımcı")],
                "material?",
              ]),
            )}
          {org && !!d.attendanceReport?.length && (
            <article>
              <h3>Devam durumu ve eşik takibi (%{cfg.threshold})</h3>
              {d.attendanceReport.map((ar) => (
                <div className="line" key={ar.uid}>
                  {ar.name} · {ar.attended}/{ar.total} (%{ar.rate}) ·{" "}
                  <strong>{ar.meetsThreshold ? "Uygun" : "Eşik altında"}</strong>
                </div>
              ))}
            </article>
          )}
          {qr && (
            <div className="box">
              <Image
                unoptimized
                src={qr.qr}
                width={240}
                height={240}
                alt="İki dakikalık yoklama"
              />
              <a href={qr.link}>Yoklama bağlantısı · 2 dakika</a>
            </div>
          )}
          {d.lessons.map((l) => (
            <article key={l.id}>
              <p>
                {dt(l.at, true)} · {l.minutes} dk
              </p>
              <h3>{l.title}</h3>
              {(l.location || l.description) && (
                <p>
                  {[l.location, l.description].filter(Boolean).join(" · ")}
                </p>
              )}
              <p>
                {Array.isArray(l.staff_list) && l.staff_list.length
                  ? (
                      l.staff_list as Array<{ name: string; role: string }>
                    )
                      .map((s) => `${s.name} (${s.role})`)
                      .join(" · ")
                  : [l.teacher_name, l.helper_name].filter(Boolean).join(" · ")}
              </p>
              {l.material && <a href={l.material}>Materyali aç</a>}
              {entries
                .filter((x) => x.kind === "material" && x.body.lesson === l.id)
                .map((m) => (
                  <p key={m.id}>
                    [{m.body.materialType}] {m.body.title}{" "}
                    {m.body.url && <a href={m.body.url}>Bağlantı</a>}{" "}
                    {m.body.file && (
                      <a href={"/api/file?id=" + m.body.file}>Dosya</a>
                    )}{" "}
                    {m.body.text}
                  </p>
                ))}
              {member && (
                <p>
                  Yoklama ·{" "}
                  {d.attendance.find((x) => x.lesson === l.id && x.uid === u.id)
                    ?.state || "Kayıt yok"}
                </p>
              )}
              {active &&
                (org ||
                  (l.teacher === u.id && ev.roles.includes("Eğitmen")) ||
                  (l.helper === u.id && ev.roles.includes("Yardımcı"))) &&
                section(
                  "Yoklama ve eğitmen işlemleri",
                  <>
                    {form("qr", "QR oluştur", [], { lesson: l.id })}
                    {form(
                      "attend",
                      "Yoklama kaydet",
                      [sel, ["state", ["Katıldı", "Geç", "Yok", "Mazeretli"]]],
                      { lesson: l.id },
                    )}
                    {d.attendance
                      .filter((x) => x.lesson === l.id)
                      .map((x) => (
                        <p key={x.uid}>
                          {people.find((p) => p.uid === x.uid)?.name} ·{" "}
                          {x.state}
                        </p>
                      ))}
                    {form("answer", "Yanıt yaz", ["text"], { lesson: l.id })}
                    {form(
                      "material",
                      "Materyal paylaş",
                      [
                        "title",
                        [
                          "materialType",
                          [
                            "Not",
                            "Sunum",
                            "PDF",
                            "Kaynak Kodu",
                            "Video",
                            "Bağlantı",
                          ],
                        ],
                        "material?",
                        "text?",
                      ],
                      { lesson: l.id },
                    )}
                    {org &&
                      form(
                        "assignLessonStaff",
                        "Ek eğitmen/yardımcı ata",
                        [
                          [
                            "uid",
                            [...teacher("Eğitmen"), ...teacher("Yardımcı")],
                          ],
                          ["role", ["Eğitmen", "Yardımcı"]],
                        ],
                        { lesson: l.id },
                      )}
                    {org &&
                      form("reschedule", "Tarihi değiştir", ["at"], {
                        lesson: l.id,
                      })}
                  </>,
                )}
              {member &&
                active &&
                section(
                  "Soru, mazeret ve değerlendirme",
                  <>
                    {form("question", "Soru sor", ["text"], { lesson: l.id })}
                    {form("excuse", "Mazeret bildir", ["text"], {
                      lesson: l.id,
                    })}
                    {form("rating", "Değerlendir", ["rating", "text"], {
                      lesson: l.id,
                    })}
                  </>,
                )}
              {entries
                .filter((x) => x.body.lesson === l.title)
                .map((x) => (
                  <p key={x.id}>
                    {x.name} · {x.body.text} {x.body.rating}
                  </p>
                ))}
            </article>
          ))}
        </>
      );
    if (tab === "Oyunlar" || tab === "Teslimler" || tab === "Jüri") {
      const visible = games.filter(
        (x) =>
          matches(x) &&
          (!game || x.id === game) &&
          (tab === "Oyunlar" ? x.public : tab === "Jüri" ? x.final : true),
      );
      return (
        <>
          {find}
          {tab === "Teslimler" &&
            team &&
            phase === "Yarışma sürüyor" &&
            section(
              "Yeni sürüm",
              form("submit", "Teslim et", [
                "title",
                "text",
                "genre?",
                "tech",
                "engine",
                "repo",
                "downloadUrl?",
                "instructions?",
                "memberRoles?",
                "cover?",
                "screens?",
                "video?",
                ["upload?", [], "Oyun paketi ZIP veya tek HTML"],
              ]),
            )}
          {tab === "Jüri" && !!d.juryProgress?.length && (
            <article>
              <h3>Jüri değerlendirme ilerlemesi</h3>
              {d.juryProgress.map((jp) => (
                <div className="line" key={jp.uid}>
                  {jp.name} · Onaylı: {jp.approved}/{jp.expected} · Taslak:{" "}
                  {jp.drafts} · Eksik: {Math.max(0, jp.expected - jp.approved)}
                </div>
              ))}
            </article>
          )}
          {!visible.length && (
            <p>Bu etkinlikte henüz görüntülenecek oyun yok.</p>
          )}
          {list("award").map((x) => (
            <h3 key={x.id}>
              <Trophy /> {x.body.text} ·{" "}
              {teams.find((t) => t.id === x.team)?.name}
            </h3>
          ))}
          {visible.map((x) => (
            <article key={x.id}>
              <p>
                <Gamepad2 />
                {x.name} {x.info.genre ? "· " + x.info.genre : ""} ·{" "}
                {x.info.engine} · {x.info.tech} · v{x.version}{" "}
                {x.final ? " • Final" : ""}
              </p>
              <h3>
                {x.info.title} {x.score && <b>{x.score} puan</b>}
              </h3>
              <p>{x.info.text}</p>
              {x.info.instructions && (
                <p>Oynanış talimatları: {x.info.instructions}</p>
              )}
              {x.info.memberRoles && (
                <p>Ekip ve görevler: {x.info.memberRoles}</p>
              )}
              {game && x.public && x.playable && (
                <iframe
                  className="player"
                  title={x.info.title}
                  sandbox="allow-scripts"
                  referrerPolicy="no-referrer"
                  src={d.player + "/" + x.id}
                />
              )}
              <div className="row">
                {x.public && (
                  <a href={addr("Oyunlar", e, x.id)}>
                    {x.playable ? "Oyunu aç" : "Oyun sayfası"}
                  </a>
                )}
                {["repo", "screens", "video", "cover"].map(
                  (k) =>
                    x.info[k] && (
                      <a key={k} href={x.info[k]}>
                        {fields[k]}
                      </a>
                    ),
                )}
                {x.asset && !x.playable && (
                  <a href={"/api/file?id=" + x.asset}>
                    <Download />
                    İndir
                  </a>
                )}
              </div>
              <p>
                {x.votes} oy {org && " · " + x.done + " jüri onayı"}{" "}
                {x.feedback}
              </p>
              {active &&
                x.public &&
                logged &&
                !x.voted &&
                tick < Date.parse(ev.results) &&
                form("vote", "Favorim", [], { id: x.id })}
              {active &&
                org &&
                !x.public &&
                form(
                  x.final ? "publish" : "final",
                  x.final ? "Yayımla" : "Kesinleştir",
                  [],
                  { id: x.id },
                )}
              {active && d.judge && x.final && !x.approved && (
                <>
                  <p>{cfg.rubric}</p>
                  {form(
                    "judge",
                    "Kaydet",
                    ["marks", "feedback", ["approved", ["Taslak", "Onay"]]],
                    { id: x.id },
                    { marks: safe(x.mymarks), feedback: x.myfeedback || "" },
                  )}
                </>
              )}
            </article>
          ))}
        </>
      );
    }
    if (tab === "Duvar") {
      const posts = list("post");
      const albums = Array.from(
        new Set(posts.map((p) => p.body.album).filter(Boolean)),
      );
      const filteredPosts = posts.filter(
        (p) =>
          matches(p) &&
          (!albumFilter || p.body.album === albumFilter) &&
          (!dateFilter ||
            new Date(p.created).toISOString().startsWith(dateFilter)),
      );
      if (liveWall) {
        return (
          <div className="liveWall" role="region" aria-label="Canlı paylaşım duvarı">
            <div className="line">
              <h2>{ev.title} · Canlı Paylaşım Duvarı</h2>
              <button
                type="button"
                className="outline"
                onClick={() => setLiveWall(false)}
              >
                Büyük ekrandan çık
              </button>
            </div>
            <div className="liveGrid">
              {filteredPosts.map((p) => (
                <article key={p.id}>
                  <h3>{p.name}</h3>
                  <p>
                    {p.body.album} · {dt(p.created, true)}
                  </p>
                  <div>{p.body.text}</div>
                  {p.body.file && (
                    <Image
                      className="photo"
                      unoptimized
                      width={560}
                      height={340}
                      src={"/api/file?id=" + p.body.file}
                      alt={p.body.text}
                    />
                  )}
                </article>
              ))}
            </div>
          </div>
        );
      }
      return (
        <>
          {active &&
            (member || org) &&
            section(
              "Yeni paylaşım",
              form("post", "Paylaş", [
                "text",
                ["upload?", [], "Fotoğraf"],
                "video?",
                "album?",
                "tags?",
                ["taggedTeam?", teamOpts, "Etiketli takım"],
                ["taggedUser?", personOpts, "Etiketli kişi"],
                ["visibility", ["Katılımcılar", "Herkes"]],
              ]),
            )}
          <div className="row">
            {find}
            <label>
              Albüm
              <select
                aria-label="Albüm filtresi"
                value={albumFilter}
                onChange={(evSel) => setAlbumFilter(evSel.target.value)}
              >
                <option value="">Tüm albümler</option>
                {albums.map((alb) => (
                  <option key={alb} value={alb}>
                    {alb}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Tarih
              <input
                type="date"
                aria-label="Tarih filtresi"
                value={dateFilter}
                onChange={(evDate) => setDateFilter(evDate.target.value)}
              />
            </label>
            <button
              type="button"
              className="small"
              onClick={() => setLiveWall(true)}
            >
              Büyük ekran modu
            </button>
          </div>
          {!filteredPosts.length && <p>Henüz paylaşım yok.</p>}
          {filteredPosts.map((p) => (
            <article key={p.id}>
              <h3>{p.name}</h3>
              <p>
                {p.body.album} · {dt(p.created, true)}
              </p>
              <div>{p.body.text}</div>
              {p.body.file && (
                <Image
                  className="photo"
                  unoptimized
                  width={560}
                  height={340}
                  src={"/api/file?id=" + p.body.file}
                  alt={p.body.text}
                />
              )}
              {p.body.video && <a href={p.body.video}>Video</a>}
              <p>
                {[
                  p.body.tags,
                  p.body.taggedTeam
                    ? "Takım: " +
                      (teams.find((t) => t.id === p.body.taggedTeam)?.name ||
                        "")
                    : "",
                  p.body.taggedUser
                    ? "Kişi: " +
                      (people.find((u2) => u2.uid === p.body.taggedUser)
                        ?.name || "")
                    : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}{" "}
                · {list("like").filter((x) => x.parent === p.id).length} beğeni
              </p>
              {list("comment")
                .filter((x) => x.parent === p.id)
                .map((x) => (
                  <p key={x.id}>
                    {x.name} · {x.body.text}
                    {org && form("hide", "Gizle", [], { id: x.id })}
                  </p>
                ))}
              {active && logged && (
                <>
                  {form("like", "Beğen", [], { id: p.id })}
                  {org && form("hide", "Gizle", [], { id: p.id })}
                  {section(
                    "Yorum veya şikâyet",
                    <>
                      {form("comment", "Yorum yaz", ["text"], { id: p.id })}
                      {form("report", "Bildir", ["text"], { id: p.id })}
                    </>,
                  )}
                </>
              )}
            </article>
          ))}
        </>
      );
    }
    if (!logged) return auth;
    if (tab === "scan")
      return form("scan", "Yoklamayı onayla", [], {
        lesson: secret.split(".")[0],
        code: secret.split(".")[1],
      });
    if (tab === "Başvur")
      return open && !me ? (
        <>
          <h3>{ev.title} başvuru formu</h3>
          <p>
            {u.email} · Yalnızca BAÜN (@ogr.balikesir.edu.tr /
            @balikesir.edu.tr) e-posta adresi ile başvuru alınır. OBS
            entegrasyonu yoktur; öğrencilik durumu transkript PDF belgesi
            üzerinden organizatör tarafından manuel doğrulanır.
          </p>
          {form(
            "apply",
            "Başvuruyu gönder",
            applyFields(false),
            {},
            { fullName: u.name },
          )}
        </>
      ) : (
        <p>Başvuru durumu · {me?.state || phase}</p>
      );
    if (tab === "Panelim")
      return (
        <>
          <h2>Merhaba, {u.name.split(" ")[0]}</h2>
          <p>
            {(d.effectiveRoles && d.effectiveRoles.length
              ? d.effectiveRoles
              : [...ev.roles, u.admin ? "Sistem yöneticisi" : "", me?.state || ""]
            )
              .filter(Boolean)
              .join(" · ")}
          </p>
          {stats}
          {me ? (
            <article>
              <h3>{me.state}</h3>
              <p>{me.reason}</p>
              {me.state === "İncelemede" &&
                open &&
                section(
                  "Başvurumu güncelle",
                  form(
                    "updateApplication",
                    "Başvuruyu güncelle",
                    applyFields(true),
                    {},
                    {
                      fullName: me.info?.fullName || u.name,
                      student: me.info?.student || "",
                      phone: me.info?.phone || "",
                      faculty: me.info?.faculty || "",
                      department: me.info?.department || "",
                      grade: me.info?.grade || "",
                      gpa: safe(me.info?.gpa),
                      category: me.info?.category || "",
                      github: me.info?.github || "",
                      portfolio: me.info?.portfolio || "",
                      experience: me.info?.experience || "",
                      technologies: me.info?.technologies || "",
                      motivation: me.info?.motivation || "",
                      ...Object.fromEntries(
                        (Array.isArray(me.info?.answers)
                          ? me.info.answers
                          : []
                        ).map((ans: string, idx: number) => ["q" + idx, ans]),
                      ),
                    },
                  ),
                )}
              {me.state === "Davet" && (
                <>
                  <p>{dt(me.deadline, true)} tarihine kadar yanıtla.</p>
                  <div className="row">
                    {form("accept", "Katılımı onayla")}
                    {form("decline", "Daveti reddet", ["reason?"])}
                  </div>
                </>
              )}
              {member && (
                <>
                  <p>Devam oranı %{attendance(u.id)}</p>
                  {nav("Takım", team?.name || "Takımım")}
                  {active &&
                    section(
                      "Etkinlikten / takımdan ayrıl",
                      form("withdraw", "Ayrıl", ["reason?"]),
                    )}
                </>
              )}
            </article>
          ) : (
            open && nav("Başvur", "Başvuru yap")
          )}
          {summary}
        </>
      );
    if (tab === "Profil")
      return (
        <>
          <p>{u.email}</p>
          {form("profile", "Güncelle", ["name", "bio?"], {}, u)}
          {section(
            "Parola değiştir",
            form("password", "Parolayı güncelle", [
              "currentPassword",
              "password",
            ]),
          )}
          <div className="row">
            {form("logoutAll", "Tüm oturumları kapat")}
            {!u.admin && form("disable", "Hesabımı pasifleştir")}
          </div>
        </>
      );
    if (tab === "Bildirimler")
      return (
        <>
          {form("seen", "Tümünü okundu işaretle")}
          {!d.inbox.length && <p>Henüz bildirim yok.</p>}
          {d.inbox.map((x) => (
            <div className="line" key={x.id}>
              {x.seen ? "✓" : "●"} {x.body}
              <small>{dt(x.due, true)}</small>
            </div>
          ))}
          {org && !!d.mailQueue?.length && (
            <article>
              <h3>E-posta gönderim durumu</h3>
              {d.mailQueue.map((m) => (
                <div className="line" key={m.id}>
                  <span>
                    {m.email} · {m.sent ? "Gönderildi" : "Bekliyor"} (deneme:{" "}
                    {m.tries}) {m.last_error ? "· Hata: " + m.last_error : ""}
                  </span>
                  {!m.sent &&
                    form("retryMail", "Tekrar dene", [], { id: m.id })}
                </div>
              ))}
            </article>
          )}
        </>
      );
    if (tab === "Takım")
      return (
        <>
          {member &&
            active &&
            section(
              "Yaratıcı girdilerim",
              form(
                "creative",
                "Kaydet / Güncelle",
                creativeFields(cfg.creative),
                {},
                (() => {
                  const mine = list("creative").find((x) => x.uid === u.id);
                  const ans = Array.isArray(mine?.body?.answers)
                    ? mine.body.answers
                    : [];
                  return Object.fromEntries(
                    creativeFields(cfg.creative).map((f, idx) => {
                      const rawKey = typeof f === "string" ? f : f[0];
                      const cleanKey = rawKey.split(":")[0];
                      const isColor = rawKey.includes(":color");
                      return [
                        cleanKey,
                        String(ans[idx] || (isColor ? "#68e3ff" : "")),
                      ];
                    }),
                  );
                })(),
              ),
            )}
          {org &&
            active &&
            section(
              "Dağılımı yönet",
              <>
                {form(
                  "preview",
                  "Ön izle",
                  ["size", "teamCount?", "minProgrammers?", "minDesigners?"],
                  {},
                  { size: String(cfg.teamSize || "3") },
                )}
                {!!preview.length &&
                  form(
                    "allocate",
                    "Dağılımı uygula",
                    [
                      "prefix",
                      ...preview.map(
                        (p): Field => [
                          p.uid,
                          [],
                          p.name + " (" + (p.category || p.skill || "—") + ")",
                        ],
                      ),
                    ],
                    { size },
                    {
                      prefix: "Takım",
                      ...Object.fromEntries(
                        preview.map((p) => [p.uid, p.team]),
                      ),
                    },
                  )}
                {form(
                  "reallocate",
                  "Takımları yeniden oluştur",
                  [
                    "size",
                    "prefix?",
                    "minProgrammers?",
                    "minDesigners?",
                    "reason?",
                  ],
                  {},
                  { size: String(cfg.teamSize || "3"), prefix: "Takım" },
                )}
                {form("move", "Taşı", [sel, ["team", teamOpts], "reason?"])}
              </>,
            )}
          {org && !!d.missingCreative?.length && (
            <article>
              <h3>Eksik yaratıcı girdiler ({d.missingCreative.length})</h3>
              <p>{d.missingCreative.map((x) => x.name).join(" · ")}</p>
            </article>
          )}
          {teams
            .filter((t) => org || t.id === team?.id)
            .map((t) => (
              <article key={t.id}>
                <div className="row">
                  {t.logo && (
                    <Image
                      unoptimized
                      width={48}
                      height={48}
                      src={"/api/file?id=" + t.logo}
                      alt={t.name}
                    />
                  )}
                  <h3>{t.name}</h3>
                </div>
                <p>
                  {people
                    .filter((p) => p.team === t.id)
                    .map((p) => p.name)
                    .join(" · ")}
                </p>
                <p>{t.profile}</p>
                {t.repo && <a href={t.repo}>GitHub</a>}
                {team?.id === t.id &&
                  active &&
                  section(
                    "Takım işlemleri",
                    <>
                      {form(
                        "team",
                        "Güncelle",
                        [
                          ["name", [], "Takım adı"],
                          "text",
                          "repo?",
                          ["upload?", [], "Takım logosu (PNG/JPEG)"],
                        ],
                        {},
                        { name: t.name, text: t.profile, repo: t.repo },
                      )}
                      {form("task", "Görev ekle", ["text"])}
                      {form("log", "Devlog ekle", ["text"])}
                      {form("mentor", "Mentor iste", ["text"])}
                      {form("withdraw", "Takımdan ayrıl", ["reason?"])}
                    </>,
                  )}
                <div className="board">
                  {["Yapılacak", "Sürüyor", "Bitti"].map((s, i) => (
                    <div key={s}>
                      <strong>{s}</strong>
                      {list("task")
                        .filter((x) => x.team === t.id && x.body.state === s)
                        .map((x) => (
                          <div className="task" key={x.id}>
                            {x.body.text}
                            {team?.id === t.id &&
                              active &&
                              form(
                                "progress",
                                i === 2 ? "Yeniden aç" : "İlerle →",
                                [],
                                {
                                  id: x.id,
                                  state: ["Sürüyor", "Bitti", "Yapılacak"][i],
                                },
                              )}
                          </div>
                        ))}
                    </div>
                  ))}
                </div>
                {entries
                  .filter(
                    (x) =>
                      x.team === t.id &&
                      ["log", "mentor", "support"].includes(x.kind),
                  )
                  .map((x) => (
                    <p key={x.id}>
                      {x.kind === "log" ? "Devlog" : "Mentor"} · {x.body.text}
                    </p>
                  ))}
              </article>
            ))}
          {(org || ev.roles.includes("Mentor")) &&
            list("mentor").map((x) => (
              <article key={x.id}>
                <p>
                  {x.name} · {x.body.text}
                </p>
                {form("support", "Mentor yanıtı gönder", ["text"], {
                  id: x.id,
                })}
              </article>
            ))}
          {!team && !org && !ev.roles.includes("Mentor") && (
            <p>Takım ataması bekleniyor.</p>
          )}
          {list("creative").map((x) => (
            <p key={x.id}>
              {x.name} · {safe(x.body.answers)}
            </p>
          ))}
        </>
      );
    if (tab === "Belgeler")
      return (
        <>
          {org && active && (
            <div className="row">
              {form("issueEligible", "Koşulu sağlayan tüm belgeleri otomatik oluştur")}
            </div>
          )}
          {org &&
            active &&
            section(
              "Tekil belge oluştur",
              form(
                "issue",
                "Sertifika oluştur",
                [
                  [
                    "uid",
                    Array.from(
                      new Set([
                        ...personOpts,
                        ...d.roles
                          .filter((r) => r.uid)
                          .map((r) => r.uid + "|" + r.name + " (" + r.role + ")"),
                      ]),
                    ),
                  ],
                  ["role", ["Katılımcı", "Eğitmen", "Yardımcı", "Jüri", "Ödül"]],
                  "awardTitle?",
                ],
                {},
                { role: "Katılımcı" },
              ),
            )}
          {!d.certs.length && <p>Henüz belge yok.</p>}
          {d.certs.map((x) => (
            <article key={x.id}>
              {x.details.name} · {x.details.role || "Katılımcı"} ·{" "}
              {x.details.event || x.event_title}
              <p>{x.id}</p>
              {x.revoked ? (
                "İptal edildi"
              ) : (
                <>
                  <a href={"/api/pdf?id=" + x.id}>PDF indir</a>
                  {org && form("revoke", "İptal et", [], { id: x.id })}
                </>
              )}
            </article>
          ))}
        </>
      );
    if (tab === "Hakedişler" && staff)
      return (
        <>
          <h3>Toplam eğitim maliyeti {money(fee)}</h3>
          {!!d.feeSummary?.length && (
            <article>
              <h3>Kişi bazında toplam süre ve hakediş</h3>
              {d.feeSummary.map((fs) => (
                <div className="line" key={fs.uid}>
                  {fs.name} · {fs.total_minutes} dk · Toplam{" "}
                  {money(Number(fs.total_amount))} · Ödenen{" "}
                  {money(Number(fs.paid_amount))}
                </div>
              ))}
            </article>
          )}
          {!org &&
            active &&
            d.lessons.map((l) => (
              <article key={l.id}>
                {l.title} · Planlanan {l.minutes} dk
                {form(
                  "declareDuration",
                  "Gerçekleşen süreyi beyan et",
                  ["minutes", "note?"],
                  { lesson: l.id },
                  { minutes: l.minutes },
                )}
              </article>
            ))}
          {org &&
            active &&
            d.lessons.map((l) => (
              <article key={l.id}>
                {l.title} · {l.minutes} dk
                {entries
                  .filter(
                    (x) => x.kind === "duration_claim" && x.body.lesson === l.id,
                  )
                  .map((c) => (
                    <p key={c.id}>
                      Süre beyanı: {c.name} · {c.body.minutes} dk {c.body.note}
                    </p>
                  ))}
                {d.rates
                  .filter((p) => p.lesson === l.id)
                  .map((p) => (
                    <p key={p.uid}>
                      {p.name} · {p.hourly} ₺/sa
                    </p>
                  ))}
                {form(
                  "tariff",
                  "Tarife kaydet",
                  [
                    [
                      "uid",
                      d.roles
                        .filter(
                          (p) =>
                            [l.teacher, l.helper].includes(p.uid) ||
                            (Array.isArray(l.staff_list) &&
                              (l.staff_list as Array<{ uid?: string }>).some(
                                (s) => s.uid === p.uid,
                              )),
                        )
                        .map((p) => p.uid + "|" + p.name),
                    ],
                    "rate",
                  ],
                  { lesson: l.id },
                )}
                {form(
                  "pay",
                  "Süre ve tutarı onayla",
                  [
                    [
                      "uid",
                      d.roles
                        .filter(
                          (p) =>
                            [l.teacher, l.helper].includes(p.uid) ||
                            (Array.isArray(l.staff_list) &&
                              (l.staff_list as Array<{ uid?: string }>).some(
                                (s) => s.uid === p.uid,
                              )),
                        )
                        .map((p) => p.uid + "|" + p.name),
                    ],
                    "minutes",
                    "rate?",
                    "note?",
                  ],
                  { lesson: l.id },
                  { minutes: l.minutes },
                )}
              </article>
            ))}
          {!org &&
            d.rates.map((r) => (
              <p key={r.lesson}>
                {d.lessons.find((l) => l.id === r.lesson)?.title} · {r.hourly}{" "}
                ₺/sa
              </p>
            ))}
          {d.payments.map((p) => (
            <div className="line" key={p.id}>
              {p.name} · {p.minutes} dk × {p.rate} ₺/sa · {money(+p.amount)} ·{" "}
              Durum: {p.status || (p.paid ? "Ödendi" : "Onaylandı")}{" "}
              {p.note ? "· Düzeltme: " + p.note : ""}{" "}
              {p.paid_at ? "· Ödeme tarihi: " + dt(p.paid_at, true) : ""}{" "}
              {p.payment_note ? "· " + p.payment_note : ""}{" "}
              {p.paid
                ? "Ödendi"
                : org && active
                  ? form("paid", "Ödendi işaretle", ["paymentNote?"], {
                      id: p.id,
                    })
                  : "Onaylandı (ödeme bekliyor)"}
            </div>
          ))}
        </>
      );
    if (tab === "Hesaplar" && u.admin)
      return (
        <>
          {form("retention", "Süresi dolan kayıtları temizle")}
          {find}
          {d.users.filter(matches).map((x) => (
            <div className="line" key={x.id}>
              {x.name} · {x.email} {x.anonymized ? "· Anonimleştirildi" : ""}
              {x.id !== u.id && !x.anonymized && (
                <div className="row">
                  {form("access", x.disabled ? "Etkinleştir" : "Pasifleştir", [], {
                    uid: x.id,
                  })}
                  {x.disabled &&
                    form("anonymize", "Anonimleştir", [], { uid: x.id })}
                </div>
              )}
            </div>
          ))}
        </>
      );
    if (!org) return <p>Bu alan için yetki gerekiyor.</p>;
    if (tab === "Etkinlik yönetimi")
      return (
        <>
          {active &&
            section(
              "Etkinlik ve tema ayarları",
              form("edit", "Değişiklikleri kaydet", evFields, {}, evDefaults),
            )}
          {section(
            "Yeni etkinlik",
            form(
              "create",
              "Oluştur",
              evFields,
              {},
              { ...evDefaults, title: "", status: "Taslak" },
            ),
          )}
          {section(
            "Etkinliği kopyala",
            form("copy", "Taslağa kopyala", ["title"]),
          )}
          {nav("Etkinlik", "Ön izleme")}
          {active && (
            <>
              {section(
                "Rol ata",
                form("role", "Ata", ["email", ["role", roles]]),
              )}
              {section(
                "Duyuru ve hatırlatma",
                form("announce", "Planla", [
                  "text",
                  ["role", ["Tümü", "Katılıyor", "Davet", "Yedek", ...roles]],
                  "due?",
                ]),
              )}
            </>
          )}
          {d.roles.map((x) => (
            <div className="line" key={x.uid + x.role}>
              {x.name} · {x.role}
              {active &&
                x.uid !== u.id &&
                form("unassign", "Rolü kaldır", [], {
                  uid: x.uid,
                  role: x.role,
                })}
            </div>
          ))}
        </>
      );
    if (tab === "Adaylar") {
      const perPage = 20;
      const filteredList = apps.filter(matches).sort((a, b) => {
        if (appSort === "gpa")
          return Number(b.info?.gpa ?? -1) - Number(a.info?.gpa ?? -1);
        if (appSort === "score")
          return Number(b.score ?? -1) - Number(a.score ?? -1);
        if (appSort === "name")
          return String(a.name || "").localeCompare(String(b.name || ""), "tr");
        return (a.rank || 0) - (b.rank || 0);
      });
      const totalPages = Math.max(1, Math.ceil(filteredList.length / perPage));
      const curPage = Math.min(appPage, totalPages);
      const pagedApps = filteredList.slice(
        (curPage - 1) * perPage,
        curPage * perPage,
      );
      return (
        <>
          {stats}
          <div className="row tabs">
            {["İncelemede", "Davet", "Katılıyor", "Yedek", "Ret", "Programcı", "Tasarımcı"].map((s) => (
              <button
                key={s}
                onClick={() => {
                  search(filter === s ? "" : s);
                  setAppPage(1);
                }}
                className="small"
              >
                {s} ·{" "}
                {
                  apps.filter(
                    (x) => x.state === s || x.info?.category === s,
                  ).length
                }
              </button>
            ))}
            <label>
              Sırala
              <select
                aria-label="Aday sıralama"
                value={appSort}
                onChange={(evSel) => setAppSort(evSel.target.value)}
              >
                <option value="priority">Öncelik puanı</option>
                <option value="score">İnceleme puanı</option>
                <option value="gpa">GNO</option>
                <option value="name">Ad soyad</option>
              </select>
            </label>
            {form("candidatesCsv", "Adayları CSV indir")}
            {form("candidatesExcel", "Adayları Excel indir")}
          </div>
          {find}
          {pagedApps.map((x) => (
            <div key={x.uid}>
              {section(
                "#" +
                  (x.rank || "-") +
                  " (" +
                  (x.suggested_list || "—") +
                  ") " +
                  x.name +
                  " · " +
                  (x.info?.category || x.info?.skill || "—") +
                  " · " +
                  x.state +
                  " · Puan: " +
                  (x.score || "—") +
                  " / Öncelik: " +
                  (x.priority_score ?? "—"),
                <>
                  <p>
                    {x.email} · {x.info?.phone || "Telefon yok"} ·{" "}
                    {x.info.baunEmail
                      ? "BAÜN e-postası"
                      : "Kurumsal dışı / Manuel kontrol"}{" "}
                    · Durum: {x.verification_status || "Beklemede"} (
                    {x.verification_method || "manual_pending"}) · {x.rejected}{" "}
                    eski ret {x.grade_priority ? "· 2./3. sınıf öncelikli" : ""}{" "}
                    · %{attendance(x.uid)} devam
                  </p>
                  {x.verification_note && <p>Doğrulama notu: {x.verification_note}</p>}
                  <p>
                    {x.info.faculty || x.info.school} · {x.info.department} ·{" "}
                    {x.info.grade ? x.info.grade + ". sınıf" : "Sınıf yok"} ·
                    GNO: {safe(x.info.gpa) || "—"} · {x.info.student} ·{" "}
                    {x.info.category || x.info.skill}
                  </p>
                  {(x.info.experience || x.info.technologies || x.info.motivation) && (
                    <p>
                      {[x.info.experience, x.info.technologies, x.info.motivation]
                        .filter(Boolean)
                        .join(" · ")}
                    </p>
                  )}
                  <p>{safe(x.info.answers)}</p>
                  {!!x.reviews?.length && (
                    <div>
                      <strong>Organizatör değerlendirmeleri (özel):</strong>
                      {x.reviews.map((rv) => (
                        <p key={rv.uid}>
                          {rv.reviewer}: {rv.score} puan{" "}
                          {rv.note ? "· Özel not: " + rv.note : ""}
                        </p>
                      ))}
                    </div>
                  )}
                  <div className="row">
                    {x.info.github && <a href={x.info.github}>GitHub</a>}
                    {x.info.portfolio && (
                      <a href={x.info.portfolio}>Portfolyo</a>
                    )}
                    {x.transcript && (
                      <a href={"/api/file?id=" + x.transcript}>Transkript</a>
                    )}
                  </div>
                  {active && (
                    <>
                      {x.verified ? (
                        <p>Doğrulandı ({x.verification_method || "manuel"})</p>
                      ) : (
                        form(
                          "verify",
                          "Öğrencilik doğrulama kararı",
                          [["decision", ["Onay", "Red"]], "note?"],
                          { uid: x.uid },
                          { decision: "Onay" },
                        )
                      )}
                      <p>{cfg.criteria}</p>
                      {form("review", "Puanla ve özel not ekle", ["marks", "note?"], {
                        uid: x.uid,
                      })}
                      {x.state !== "Katılıyor" &&
                        form(
                          "decide",
                          "Kararı ilet",
                          [
                            ["state", ["Davet", "Ret", "Yedek"]],
                            "reason",
                            "hours?",
                          ],
                          { uid: x.uid },
                          { hours: "48" },
                        )}
                    </>
                  )}
                </>,
              )}
            </div>
          ))}
          {totalPages > 1 && (
            <div className="row">
              <button
                type="button"
                className="small"
                disabled={curPage <= 1}
                onClick={() => setAppPage(curPage - 1)}
              >
                Önceki sayfa
              </button>
              <span>
                Sayfa {curPage} / {totalPages} ({filteredList.length} kayıt)
              </span>
              <button
                type="button"
                className="small"
                disabled={curPage >= totalPages}
                onClick={() => setAppPage(curPage + 1)}
              >
                Sonraki sayfa
              </button>
            </div>
          )}
        </>
      );
    }
    if (tab === "İşlem geçmişi")
      return (
        <>
          {find}
          {d.audit.filter(matches).map((x, i) => (
            <article key={i}>
              {dt(x.at, true)} · {x.name} · {x.action}
              <p>{JSON.stringify(x.details)}</p>
            </article>
          ))}
        </>
      );
    if (tab === "Organizasyon") {
      const types: Dict = {
        income: "Gelir",
        expense: "Gider",
        equipment: "Ekipman",
        food: "İkram",
        duty: "Görev",
        sponsor: "Sponsor",
        award: "Ödül",
        report: "Şikâyet",
      };
      const sum = (k: string) =>
        list(k).reduce((n, x) => n + Number(x.body.amount), 0);
      return (
        <>
          <h3>
            Bakiye{" "}
            {money(
              sum("income") +
                list("sponsor")
                  .filter((x) => x.body.category === "Nakdi")
                  .reduce((n, x) => n + Number(x.body.amount), 0) -
                sum("expense") -
                sum("food") -
                fee,
            )}
          </h3>
          <p>Eğitim maliyeti {money(fee)}</p>
          {active &&
            Object.keys(types)
              .slice(0, -1)
              .map((k) => (
                <div key={k}>
                  {section(
                    types[k],
                    form(k, "Kaydet", [
                      "text",
                      k === "sponsor"
                        ? ["category", ["Nakdi", "Ayni"]]
                        : "category?",
                      "amount?",
                      ["team?", teamOpts],
                    ]),
                  )}
                </div>
              ))}
          {find}
          {entries
            .filter((x) => types[x.kind] && matches(x))
            .map((x) => (
              <div key={x.id} className="line">
                {types[x.kind]} · {x.body.text} {x.body.category}{" "}
                {teams.find((t) => t.id === x.team)?.name}{" "}
                {money(Number(x.body.amount || 0))}
                {active &&
                  x.kind === "report" &&
                  form("hide", "Gönderiyi gizle", [], { id: x.parent })}
              </div>
            ))}
          {ev.metrics && (
            <>
              <h3>Eğitim ve jüri</h3>
              <div className="line">
                Planlanan eğitim <strong>{ev.metrics.minutes} dakika</strong>
              </div>
              <div className="line">
                Jüri onayları{" "}
                <progress
                  value={ev.metrics.scored}
                  max={ev.metrics.expected || 1}
                />
                <strong>
                  {ev.metrics.scored} / {ev.metrics.expected}
                </strong>
              </div>
            </>
          )}
          {d.analytics && (
            <article>
              <h3>Ayrıntılı istatistik kırılımları</h3>
              <p>
                Kategori:{" "}
                {Object.entries(d.analytics.byCategory)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(" · ")}
              </p>
              <p>
                Sınıf:{" "}
                {Object.entries(d.analytics.byGrade)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(" · ")}
              </p>
              <p>
                Fakülte:{" "}
                {Object.entries(d.analytics.byFaculty)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(" · ")}
              </p>
              <p>
                Tekrar başvuru (önceki ret): {d.analytics.repeatApplicants} ·
                Ort. devam: %{d.analytics.avgAttendance} · Toplam eğitim:{" "}
                {d.analytics.trainingHours} saat
              </p>
            </article>
          )}
          {!!d.teamProgress?.length && (
            <article>
              <h3>Takım geliştirme ve teslim izleme</h3>
              {d.teamProgress.map((tp) => (
                <div className="line" key={tp.teamId}>
                  {tp.teamName} · {tp.members} üye · Görevler (Y:{tp.tasksTodo}/S:
                  {tp.tasksDoing}/B:{tp.tasksDone}) · {tp.devlogs} devlog ·{" "}
                  {tp.versions} sürüm {tp.hasFinal ? "· Final" : ""}{" "}
                  {tp.hasPublic ? "· Yayında" : ""}
                </div>
              ))}
            </article>
          )}
          <h3>Etkinlik karşılaştırması</h3>
          {all.map((v) => (
            <a
              key={v.id}
              href={addr("Organizasyon", v.id)}
              className="bar"
              style={{
                backgroundSize:
                  Math.max(
                    1,
                    (100 * v.applicants) /
                      Math.max(...all.map((x) => x.applicants), 1),
                  ) + "% 100%",
              }}
            >
              {v.title} · {v.applicants} başvuru · {v.participants} katılımcı
            </a>
          ))}
          {form("csv", "CSV")}
          {form("excel", "Excel")}
          <a download="rapor.pdf" href="/api/report">
            PDF
          </a>
        </>
      );
    }
    return <p>Sayfa bulunamadı.</p>;
  }
  const inside = !!(logged && panel.includes(tab));
  return (
    <div
      className={"site " + (light ? "light" : "")}
      style={
        {
          "--accent": cfg.color || "#bdff52",
          "--font": fontCss(cfg.fontFamily),
        } as CSSProperties
      }
    >
      <a className="skip" href="#main-content">
        İçeriğe atla
      </a>
      <header>
        <div className="wrap top">
          <a className="logo" href={addr("Ana sayfa")}>
            {cfg.logoFile ? (
              <Image
                unoptimized
                width={32}
                height={32}
                src={"/api/file?id=" + cfg.logoFile}
                alt={ev?.title || "BAUN GameJam"}
              />
            ) : (
              <svg width="32" height="30" viewBox="0 0 16 15" fill="currentColor">
                <path
                  d="M2 1h2v2H2zm10 0h2v2h-2zM4 3h8v2h2v2h2v6h-2v-3h-2v3H4v-3H2v3H0V7h2V5h2zm0 4v2h2V7zm6 0v2h2V7zM2 13h3v2H2zm9 0h3v2h-3z"
                  fillRule="evenodd"
                />
              </svg>
            )}
            BAUN GameJam
          </a>
          <nav className={mobile ? "show" : ""}>
            {["Ana sayfa", "Etkinlikler", "Oyunlar", "Arşiv", "Sertifika"].map(
              (x) => nav(x, x, x === "Ana sayfa" ? "" : e),
            )}
          </nav>
          <div className="row tools">
            <button
              aria-label="Temayı değiştir"
              onClick={() => {
                toggle(!light);
                localStorage.theme = light ? "dark" : "light";
              }}
            >
              {light ? <Moon /> : <Sun />}
            </button>
            {logged ? (
              <>
                <a aria-label="Bildirimler" href={addr("Bildirimler", e)}>
                  <Bell />
                </a>
                <a className="primary" href={addr("Panelim", e)}>
                  Panelim
                </a>
                <button
                  aria-label="Çıkış"
                  onClick={() =>
                    api("logout", {})
                      .then(() => (location.href = addr("Ana sayfa")))
                      .catch((x) => fail(x.message))
                  }
                >
                  <LogOut />
                </button>
              </>
            ) : (
              <a className="primary" href={addr("Giriş", e)}>
                Giriş yap <ArrowUpRight />
              </a>
            )}
            <button
              aria-label="Menü"
              aria-expanded={mobile}
              className="hamb"
              onClick={() => menu(!mobile)}
            >
              {mobile ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </header>
      <main id="main-content" className="wrap">
        {uploadPct !== null && (
          <div className="box" role="status" aria-live="polite">
            Dosya yükleniyor: %{uploadPct}
            <progress
              value={uploadPct}
              max={100}
              aria-label="Dosya yükleme ilerlemesi"
            />
          </div>
        )}
        {(error || msg) && (
          <div
            role="alert"
            aria-live="polite"
            className={"toast " + (error ? "bad" : "")}
          >
            <Check />
            {error || msg}
          </div>
        )}
        {inside && (
          <div className="crumb">
            <select
              aria-label="Etkinlik"
              value={e}
              onChange={(x) => navigate("Panelim", x.target.value)}
            >
              {all.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title}
                </option>
              ))}
            </select>
            <ChevronRight />
            {tab}
          </div>
        )}
        <div className={inside ? "workspace" : ""}>
          {inside && <aside>{panel.map((x) => nav(x))}</aside>}
          <section>
            {![
              "Ana sayfa",
              "Etkinlik",
              "Etkinlikler",
              "Arşiv",
              "Giriş",
              "Kayıt",
              "Sertifika",
              "Şifremi unuttum",
              "Panelim",
            ].includes(tab) && <h2>{tab}</h2>}
            {!inside && ["Oyunlar", "Duvar", "Program"].includes(tab) && (
              <div className="row tabs">
                {all.map((v) => (
                  <a
                    key={v.id}
                    className={e === v.id ? "selected" : ""}
                    href={addr(tab, v.id)}
                  >
                    {v.title}
                  </a>
                ))}
              </div>
            )}
            {page()}
          </section>
        </div>
      </main>
      <footer className="wrap">
        BAUN GameJam {d.demo && " · Sentetik demo"}
        <span>Balıkesir Üniversitesi</span>
      </footer>
    </div>
  );
}
