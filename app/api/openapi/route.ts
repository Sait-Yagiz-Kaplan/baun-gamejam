// Public contract for the web client. Optional parameters have a trailing question mark here.
const operations: Record<string, string> = {
  register: "name email password",
  login: "email password",
  logout: "",
  logoutAll: "",
  activate: "token",
  forgot: "email",
  reset: "token password",
  redeemAdmission: "token password",
  password: "currentPassword password",
  profile: "name bio?",
  access: "uid",
  retention: "",
  anonymize: "uid",
  unassign: "e uid role",
  disable: "",
  seen: "",
  create:
    "e? title year? status seats programmerSeats? designerSeats? teamSize? programmersPerTeam? designersPerTeam? place contact? rules? faq? description theme color secondaryColor? fontFamily? layout? logoFile? coverFile? backgroundFile? opens closes starts ends results creativeDeadline? questions criteria creative rubric threshold certificate",
  copy: "e title",
  role: "e email role",
  apply:
    "e fullName? school? faculty department student phone grade gpa category skill? github? portfolio? experience? technologies? motivation? file q0",
  updateApplication:
    "e fullName? school? faculty department student phone grade gpa category skill? github? portfolio? experience? technologies? motivation? file? q0",
  verify: "e uid decision? note?",
  review: "e uid marks note?",
  decide: "e uid state reason hours?",
  admitAccount: "e email name reason? hours? category? grade?",
  accept: "e",
  decline: "e reason?",
  retryMail: "e id",
  lesson: "e title at minutes teacher teachers? helper? helpers? material? location? description?",
  assignLessonStaff: "e lesson uid role remove?",
  material: "e lesson title materialType? url? file? text?",
  declareDuration: "e lesson minutes note?",
  reschedule: "e lesson at",
  qr: "e lesson",
  scan: "e lesson code",
  attend: "e lesson uid state",
  tariff: "e lesson uid rate",
  pay: "e lesson uid minutes rate? note?",
  paid: "e id paymentNote? paidAt?",
  preview: "e size teamCount? minProgrammers? minDesigners?",
  allocate: "e size prefix? minProgrammers? minDesigners?",
  reallocate: "e size prefix? teamCount? minProgrammers? minDesigners? reason?",
  move: "e uid team reason?",
  withdraw: "e uid? reason?",
  team: "e name text repo? file?",
  task: "e text",
  log: "e text",
  mentor: "e text",
  support: "e id text",
  progress: "e id state",
  creative: "e q0",
  submit: "e title text genre? engine tech repo downloadUrl? instructions? video? cover? coverFile? screens? memberRoles? file?",
  final: "e id",
  publish: "e id",
  assignJury: "e id uid remove?",
  dutyStatus: "e id status",
  judge: "e id marks approved feedback",
  vote: "e id",
  announce: "e text role due?",
  question: "e lesson text",
  answer: "e lesson text",
  rating: "e lesson text rating",
  excuse: "e lesson text",
  post: "e text album? video? tags? visibility file?",
  like: "e id",
  report: "e id text",
  comment: "e id text",
  hide: "e id",
  issue: "e uid role? awardTitle?",
  issueEligible: "e",
  githubInspect: "e url",
  revoke: "e id",
};
operations.edit = operations.create.replace("e?", "e");
for (const k of [
  "sponsor",
  "income",
  "expense",
  "equipment",
  "food",
  "duty",
  "award",
])
  operations[k] = "e text category? amount? url? file? quantity? inventoryCode? workspace? status? assignee? team?";
const responses = {
  "200": { description: "Başarılı" },
  "400": { description: "Geçersiz veri" },
  "403": { description: "Yetki veya kaynak hatası" },
  "409": { description: "Kural ihlali" },
  "429": { description: "İstek sınırı" },
};
const header = {
  in: "header",
  name: "x-jam",
  required: true,
  schema: { type: "string", enum: ["1"] },
};
export function GET() {
  const paths: Record<string, Record<string, unknown>> = {};
  for (const [key, fields] of Object.entries(operations)) {
    const names = fields.split(" ").filter(Boolean);
    const schema = {
      type: "object",
      properties: Object.fromEntries(
        names.map((n) => [n.replace("?", ""), { type: "string" }]),
      ),
      required: names.filter((n) => !n.endsWith("?")),
    };
    paths["/api/" + key] = {
      post: {
        operationId: key,
        parameters: [header],
        responses,
        requestBody: {
          required: true,
          content: { "application/json": { schema } },
        },
      },
    };
  }
  for (const key of ["state", "verify", "pdf", "file", "report", "health"]) {
    const obj = (paths["/api/" + key] ??= {});
    obj.get = {
      operationId: "get_" + key,
      responses,
      parameters: ["report", "health"].includes(key)
        ? []
        : [
            {
              name: key === "state" ? "e" : "id",
              in: "query",
              required: key !== "state",
              schema: { type: "string", format: "uuid" },
            },
          ],
    };
  }
  paths["/api/upload"] = {
    post: {
      parameters: [
        header,
        {
          in: "query",
          name: "e",
          required: true,
          schema: { type: "string", format: "uuid" },
        },
      ],
      responses,
      requestBody: {
        required: true,
        content: Object.fromEntries(
          [
            "application/pdf",
            "image/png",
            "image/jpeg",
            "application/zip",
            "text/html",
          ].map((m) => [m, { schema: { type: "string", format: "binary" } }]),
        ),
      },
    },
  };
  return Response.json({
    openapi: "3.1.0",
    info: {
      title: "BAUN GameJam",
      version: "0.1.0",
      description:
        "Aynı kaynak, jam oturum çerezi ve değişikliklerde x-jam başlığı. Dinamik yanıtlar q0, q1… alanlarına yazılır. Takım dağılımı katılımcı UUID alanlarını içerir.",
    },
    paths,
    components: {
      securitySchemes: {
        session: { type: "apiKey", in: "cookie", name: "jam" },
      },
    },
  });
}
