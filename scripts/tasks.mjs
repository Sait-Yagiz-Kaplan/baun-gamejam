export async function schedule(c) {
  await c.query("begin");
  try {
    const { rows } = await c.query(
      `select id,title from events where status='Yayında' and exists(select from applications where e=id and state='Davet' and deadline<=now()) for update skip locked`,
    );
    for (const ev of rows) {
      const expired = await c.query(
        "update applications set state='Süresi doldu' where e=$1 and state='Davet' and deadline<=now() returning uid",
        [ev.id],
      );
      for (const x of expired.rows) {
        await c.query("insert into messages(e,uid,body) values($1,$2,$3)", [
          ev.id,
          x.uid,
          ev.title + " · Davet süreniz doldu.",
        ]);
        const {
          rows: [next],
        } = await c.query(
          `update applications set state='Davet',deadline=now()+interval '48 hours' where e=$1 and uid=(
 select a.uid from applications a join users u on a.uid=u.id where a.e=$1 and state='Yedek' and verified and not disabled and active
 order by (select avg(score) from reviews r where r.e=a.e and r.applicant=a.uid) desc nulls last,created,a.uid limit 1
 ) returning uid`,
          [ev.id],
        );
        if (next)
          await c.query("insert into messages(e,uid,body) values($1,$2,$3)", [
            ev.id,
            next.uid,
            ev.title + " · Yedek daveti. Katılımını 48 saat içinde onayla.",
          ]);
        await c.query(
          "insert into audit(e,action,details) values($1,'expiry',$2)",
          [ev.id, { expired: x.uid, invited: next?.uid }],
        );
      }
    }
    await c.query(`insert into messages(uid,e,body,reminder)
 select a.uid,l.e,v.title||' · '||l.title||' eğitimi bir saat içinde başlayacak.',l.id from lessons l join events v on v.id=l.e join applications a on l.e=a.e
 where a.state='Katılıyor' and v.status='Yayında' and l.at>now() and l.at<=now()+interval '1 hour' on conflict do nothing`);
    await c.query("commit");
  } catch (error) {
    await c.query("rollback");
    throw error;
  }
}
