import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, anonClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Stage 8: forum posts on catalog concursos (replies, votes, moderation, minute limit, blocks), material sharing
// (only the shared material and its versions), and notifications that only their owner reads.

let a: TestUser;
let b: TestUser;
let publicExam: string;
let privateExam: string;

beforeAll(async () => {
  a = await createTestUser("forum-a");
  b = await createTestUser("forum-b");
  const pub = await adminClient().from("exams").insert({ title: "Fórum público", is_public: true }).select("id").single();
  if (pub.error) throw pub.error;
  publicExam = pub.data.id;
  const priv = await a.client.from("exams").insert({ title: "Privado" }).select("id").single();
  if (priv.error) throw priv.error;
  privateExam = priv.data.id;
});

afterAll(async () => {
  await adminClient().from("forum_posts").delete().eq("exam_id", publicExam);
  await adminClient().from("exams").delete().eq("id", publicExam);
  await deleteTestUser(a);
  await deleteTestUser(b);
});

describe("forum", () => {
  let topic: string;

  it("posts on a catalog concurso, never on a private one, never without a session", async () => {
    const t = await a.client.from("forum_posts").insert({ exam_id: publicExam, title: "Edital saiu", body: "Alguém leu?" }).select("id").single();
    expect(t.error).toBeNull();
    topic = t.data!.id;
    const priv = await a.client.from("forum_posts").insert({ exam_id: privateExam, title: "Meu", body: "x" });
    expect(priv.error).not.toBeNull();
    const noTitle = await a.client.from("forum_posts").insert({ exam_id: publicExam, body: "sem título" });
    expect(noTitle.error).not.toBeNull();
    const anon = await anonClient().from("forum_posts").select("id").eq("id", topic);
    expect(anon.data ?? []).toHaveLength(0);
  });

  it("replies notify the author, who alone reads the notice", async () => {
    const reply = await b.client.from("forum_posts").insert({ parent_id: topic, body: "Li, saiu ontem." }).select("id, exam_id").single();
    expect(reply.error).toBeNull();
    expect(reply.data!.exam_id).toBe(publicExam);
    const mine = await a.client.from("notifications").select("kind, href").eq("kind", "forum_reply");
    expect(mine.data).toHaveLength(1);
    expect(mine.data![0].href).toContain(topic);
    const peek = await b.client.from("notifications").select("id").eq("kind", "forum_reply");
    expect(peek.data).toHaveLength(0);
    const forge = await b.client.from("notifications").insert({ user_id: a.id, kind: "forum_reply", title: "falso" });
    expect(forge.error).not.toBeNull();
    const count = await b.client.from("forum_posts").select("reply_count").eq("id", topic).single();
    expect(count.data?.reply_count).toBe(1);
  });

  it("only the author edits; only an admin hides", async () => {
    const other = await b.client.from("forum_posts").update({ body: "invadido" }).eq("id", topic).select();
    expect(other.data ?? []).toHaveLength(0);
    const hide = await a.client.from("forum_posts").update({ status: "hidden" }).eq("id", topic);
    expect(hide.error).not.toBeNull();
    const edit = await a.client.from("forum_posts").update({ body: "Alguém leu o edital?" }).eq("id", topic).select("edited_at").single();
    expect(edit.data?.edited_at).not.toBeNull();

    await adminClient().from("forum_posts").update({ status: "hidden" }).eq("id", topic);
    const seen = await b.client.from("forum_posts").select("id").eq("id", topic);
    expect(seen.data).toHaveLength(0);
    await adminClient().from("forum_posts").update({ status: "visible" }).eq("id", topic);
  });

  it("votes count once, never on one's own post", async () => {
    const own = await a.client.from("forum_votes").insert({ post_id: topic });
    expect(own.error).not.toBeNull();
    expect((await b.client.from("forum_votes").insert({ post_id: topic })).error).toBeNull();
    expect((await b.client.from("forum_votes").insert({ post_id: topic })).error).not.toBeNull();
    const post = await a.client.from("forum_posts").select("useful_count").eq("id", topic).single();
    expect(post.data?.useful_count).toBe(1);
  });

  it("limits posts per minute and keeps blocked people out", async () => {
    const results = [];
    for (let i = 0; i < 5; i++) results.push(await b.client.from("forum_posts").insert({ parent_id: topic, body: `resposta ${i}` }));
    expect(results.some((r) => r.error)).toBe(true);

    await adminClient().from("forum_blocks").insert({ user_id: a.id, reason: "teste" });
    const blocked = await a.client.from("forum_posts").insert({ exam_id: publicExam, title: "Bloqueado", body: "x" });
    expect(blocked.error).not.toBeNull();
    await adminClient().from("forum_blocks").delete().eq("user_id", a.id);
  });

  it("soft delete blanks the body and keeps the thread", async () => {
    const del = await a.client.from("forum_posts").update({ deleted_at: new Date().toISOString() }).eq("id", topic).select("body, title").single();
    expect(del.data?.body).toBe("");
    const replies = await b.client.from("forum_posts").select("id").eq("parent_id", topic);
    expect(replies.data!.length).toBeGreaterThan(0);
  });
});

describe("material sharing", () => {
  it("shares only that material and its versions", async () => {
    const shared = await a.client.from("materials").insert({ kind: "markdown", title: "Compartilhado", content: "# Oi" }).select("id").single();
    const secret = await a.client.from("materials").insert({ kind: "markdown", title: "Secreto", content: "# Segredo" }).select("id").single();
    if (shared.error || secret.error) throw shared.error ?? secret.error;

    expect((await b.client.from("materials").select("id").eq("id", shared.data.id)).data).toHaveLength(0);
    const share = await a.client.from("material_shares").insert({ material_id: shared.data.id, recipient_id: b.id });
    expect(share.error).toBeNull();
    const notOwner = await b.client.from("material_shares").insert({ material_id: secret.data.id, recipient_id: b.id });
    expect(notOwner.error).not.toBeNull();

    expect((await b.client.from("materials").select("id").eq("id", shared.data.id)).data).toHaveLength(1);
    expect((await b.client.from("materials").select("id").eq("id", secret.data.id)).data).toHaveLength(0);
    const versions = await b.client.from("material_versions").select("material_id");
    expect(new Set(versions.data?.map((v) => v.material_id))).toEqual(new Set([shared.data.id]));
    const edit = await b.client.from("materials").update({ title: "meu" }).eq("id", shared.data.id).select();
    expect(edit.data ?? []).toHaveLength(0);

    const notice = await b.client.from("notifications").select("kind").eq("kind", "material_shared");
    expect(notice.data).toHaveLength(1);

    await b.client.from("material_shares").delete().eq("material_id", shared.data.id);
    expect((await b.client.from("materials").select("id").eq("id", shared.data.id)).data).toHaveLength(0);
  });
});

describe("saved radar filters", () => {
  it("are private", async () => {
    const f = await a.client.from("radar_saved_filters").insert({ name: "TI no NE", filter: { region: "nordeste" } }).select("id").single();
    expect(f.error).toBeNull();
    expect((await b.client.from("radar_saved_filters").select("id").eq("id", f.data!.id)).data).toHaveLength(0);
  });
});
