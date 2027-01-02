import { digest } from "../packages/domain/index.mjs";

export async function processNextMail(c, transport, mailFrom = "BAUN GameJam <jam@example.test>") {
  await c.query("begin");
  try {
    const { rows } = await c.query(
      "select m.*,email from messages m join users u on uid=u.id where not sent and not disabled and due<=now() and retry<=now() and tries<6 order by due limit 1 for update of m skip locked",
    );
    const m = rows[0];
    if (!m) {
      await c.query("commit");
      return { processed: false };
    }
    // A queued link can expire or be redeemed before the worker retries it.
    if (m.private) {
      const link = /\/#(activate|reset|admit)=([a-f0-9]{64})$/.exec(m.body);
      const valid = link && (await c.query(
        "select 1 from tickets where uid=$1 and kind=$2 and hash=$3 and expires>now()",
        [m.uid, link[1], digest(link[2])],
      )).rowCount;
      if (!valid) {
        await c.query(
          "update messages set retry='infinity',last_error='Geçersiz veya süresi dolmuş bağlantı' where id=$1",
          [m.id],
        );
        await c.query("commit");
        return { processed: true, sent: false, held: true, id: m.id };
      }
    }
    try {
      await transport.sendMail({
        from: mailFrom,
        to: m.email,
        subject: "BAUN GameJam • " + (m.private ? "Hesap işlemi" : "Bildirim"),
        text: "Merhaba,\n\n" + m.body + "\n\nBAUN GameJam",
      });
      await c.query(
        "update messages set sent=true,last_error='',body=case when private then '' else body end where id=$1",
        [m.id],
      );
      await c.query("commit");
      return { processed: true, sent: true, id: m.id };
    } catch (err) {
      const errMsg = String(err?.message || "SMTP error").slice(0, 300);
      await c.query(
        "update messages set tries=tries+1,last_error=$2,retry=now()+power(2,tries)*interval '1 minute' where id=$1",
        [m.id, errMsg],
      );
      await c.query("commit");
      return { processed: true, sent: false, id: m.id, error: errMsg };
    }
  } catch (err) {
    await c.query("rollback");
    throw err;
  }
}
