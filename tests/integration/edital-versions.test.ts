import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { diffSnapshots, proposalValue, proposeAll, readingsFromEdital } from "@/lib/exams/retification";
import type { EditalJobState } from "@/lib/ai/tasks/edital-schemas";
import { createHash } from "node:crypto";
import { hashEditalOf, hashOwnEdital } from "@/lib/exams/edital-hash";
import { applyProposals, cancelDraft, createDraft, getDraft, loadSnapshot, publishDraft, writeTopics } from "@/lib/exams/retification-server";
import { adminClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

// Retificação do edital: who starts and publishes a version (whoever can edit the concurso), who reads it (readers
// of the concurso, published only), the notice to members, the PDFs of past versions, and topics that leave the
// edital without breaking other people's links. No AI here: the proposal is a pure function (unit tests).

vi.mock("server-only", () => ({}));

let a: TestUser; // creator of a private concurso
let b: TestUser; // someone else
let admin: TestUser;
let member: TestUser; // studies the public concurso
let privateExam: string;
let privateRole: string;
let publicExam: string;
let publicRole: string;
let memberUserExam: string;

const pdf = () => new Blob(["%PDF-1.4\n"], { type: "application/pdf" });
const sha = () => Array.from({ length: 64 }, () => "0123456789abcdef"[Math.floor(Math.random() * 16)]).join("");

async function upload(user: TestUser, name: string) {
  const path = `${user.id}/${crypto.randomUUID()}-${name}.pdf`;
  const { error } = await user.client.storage.from("editais").upload(path, pdf());
  if (error) throw error;
  return path;
}

beforeAll(async () => {
  [a, b, admin, member] = await Promise.all([
    createTestUser("ret-a"),
    createTestUser("ret-b"),
    createTestUser("ret-admin"),
    createTestUser("ret-m"),
  ]);
  const promoted = await adminClient().from("profiles").update({ role: "admin" }).eq("id", admin.id);
  if (promoted.error) throw promoted.error;

  const original = await upload(a, "original");
  const exam = await a.client.from("exams").insert({ title: "Retificação privada", edital_path: original, exam_date: "2027-03-15" }).select("id").single();
  if (exam.error) throw exam.error;
  privateExam = exam.data.id;
  const role = await a.client.from("exam_roles").insert({ exam_id: privateExam, name: "Analista" }).select("id").single();
  if (role.error) throw role.error;
  privateRole = role.data.id;
  await a.client.from("edital_topics").insert([
    { role_id: privateRole, discipline: "Português", text: "Crase", position: 0 },
    { role_id: privateRole, discipline: "Português", text: "Regência", position: 1 },
  ]);
  await a.client.from("user_exams").insert({ exam_id: privateExam, role_id: privateRole });

  const pub = await adminClient().from("exams").insert({ title: "Retificação pública", is_public: true, registration_end: "2027-02-10" }).select("id").single();
  if (pub.error) throw pub.error;
  publicExam = pub.data.id;
  const pubRole = await adminClient().from("exam_roles").insert({ exam_id: publicExam, name: "Agente" }).select("id").single();
  if (pubRole.error) throw pubRole.error;
  publicRole = pubRole.data.id;
  await adminClient().from("edital_topics").insert([
    { role_id: publicRole, discipline: "Informática", text: "Redes", position: 0 },
    { role_id: publicRole, discipline: "Informática", text: "Nuvem", position: 1 },
  ]);
  const joined = await member.client.from("user_exams").insert({ exam_id: publicExam, role_id: publicRole }).select("id").single();
  if (joined.error) throw joined.error;
  memberUserExam = joined.data.id;
});

afterAll(async () => {
  await adminClient().from("exams").delete().eq("id", publicExam);
  await deleteTestUser(a);
  await deleteTestUser(b);
  await deleteTestUser(admin);
  await deleteTestUser(member);
});

describe("edital versions of a private concurso", () => {
  let draftId: string;

  it("nobody else starts, reads or publishes a version", async () => {
    const forged = await b.client.from("exam_edital_versions").insert({ exam_id: privateExam, edital_path: await upload(b, "falso") });
    expect(forged.error).not.toBeNull();

    const draft = await createDraft(a.client, {
      examId: privateExam,
      editalPath: await upload(a, "retificado"),
      sha256: sha(),
      note: "Prova adiada",
      baseline: await loadSnapshot(a.client, privateExam),
    });
    expect(draft.error).toBeNull();
    draftId = draft.data!.id;

    const second = await a.client.from("exam_edital_versions").insert({ exam_id: privateExam, edital_path: await upload(a, "outro") });
    expect(second.error?.code).toBe("23505"); // one retificação at a time

    const peek = await b.client.from("exam_edital_versions").select("id").eq("exam_id", privateExam);
    expect(peek.data ?? []).toHaveLength(0);
    const steal = await publishDraft(b.client, draftId, []);
    expect(steal.error?.code).toBe("42501");
    const rewrite = await b.client.from("exam_edital_versions").update({ note: "x" }).eq("id", draftId).select("id");
    expect(rewrite.data ?? []).toHaveLength(0);
  });

  it("a draft points only at a PDF in the writer's own folder", async () => {
    const other = await upload(b, "alheio");
    const noted = await a.client.from("exam_edital_versions").update({ note: "Prova adiada uma semana" }).eq("id", draftId);
    expect(noted.error).toBeNull();
    const cancelled = await a.client.from("exam_edital_versions").delete().eq("id", draftId).select("id");
    expect(cancelled.data).toHaveLength(1);
    const wrongFolder = await a.client.from("exam_edital_versions").insert({ exam_id: privateExam, edital_path: other });
    expect(wrongFolder.error?.code).toBe("42501");

    const again = await createDraft(a.client, {
      examId: privateExam,
      editalPath: await upload(a, "retificado2"),
      sha256: sha(),
      note: null,
      baseline: await loadSnapshot(a.client, privateExam),
    });
    expect(again.error).toBeNull();
    draftId = again.data!.id;
  });

  it("publishing bumps edital_version, keeps the original PDF as version 1 and stores what changed", async () => {
    const before = await loadSnapshot(a.client, privateExam);
    await a.client.from("exams").update({ exam_date: "2027-03-22" }).eq("id", privateExam);
    const changes = diffSnapshots(before, await loadSnapshot(a.client, privateExam));
    expect(changes).toEqual([{ kind: "date", field: "examDate", before: "2027-03-15", after: "2027-03-22" }]);

    const { data: original } = await a.client.from("exams").select("edital_path").eq("id", privateExam).single();
    const published = await publishDraft(a.client, draftId, changes);
    expect(published.error).toBeNull();
    expect(published.data).toBe(2);

    const exam = await a.client.from("exams").select("edital_version, edital_path").eq("id", privateExam).single();
    const versions = await a.client.from("exam_edital_versions").select("version, status, edital_path, changes").eq("exam_id", privateExam).order("version");
    expect(exam.data?.edital_version).toBe(2);
    expect(versions.data?.map((v) => [v.version, v.status])).toEqual([
      [1, "published"],
      [2, "published"],
    ]);
    expect(versions.data?.[0].edital_path).toBe(original?.edital_path);
    expect(exam.data?.edital_path).toBe(versions.data?.[1].edital_path);
    expect(versions.data?.[1].changes).toEqual(changes);

    // Whoever published the version is not told about their own change.
    const mine = await a.client.from("notifications").select("href").eq("kind", "edital_update");
    expect(mine.data ?? []).toHaveLength(0);
    const peek = await b.client.from("exam_edital_versions").select("id").eq("exam_id", privateExam);
    expect(peek.data ?? []).toHaveLength(0);
    const deleted = await a.client.from("exam_edital_versions").delete().eq("exam_id", privateExam).select("id");
    expect(deleted.data ?? []).toHaveLength(0); // history is not deleted, only drafts
  });

  it("an AI reading of every cargo writes only the lines ticked, cargo by cargo (and nothing for someone else)", async () => {
    const tecnico = await a.client.from("exam_roles").insert({ exam_id: privateExam, name: "Técnico", vacancies: "10" }).select("id").single();
    expect(tecnico.error).toBeNull();
    await a.client.from("edital_topics").insert({ role_id: tecnico.data!.id, discipline: "Português", text: "Crase", position: 0 });
    const rules = { blocks: [{ name: "Gerais", questions: 40, weight: 1, format: "multiple_choice" as const, penalty: 0, minScore: null }], minTotal: null, durationMinutes: null, discursive: null, notes: "", page: 1 };
    const cargo = (name: string, vacancies: string) => ({ name, vacancies, salary: null, page: 1, contentPages: [], rulesPages: [] });
    const none = { value: null, page: null };
    // A finished reading of the new PDF, as the AI task leaves it: Analista (the person's) and Técnico by name.
    const state: EditalJobState = {
      path: `${a.id}/x.pdf`,
      sha: sha(),
      pages: 2,
      phase: "done",
      general: { title: none, organization: none, banca: none, registrationEnd: none, examDate: { value: "2027-04-01", page: 1 }, locations: none, phases: [], roles: [cargo("Analista", "5"), cargo("TÉCNICO", "12")] },
      roleIndex: 0,
      role: { rules, disciplines: [{ name: "Português", page: 1, topics: ["Crase", "Regência"] }] },
      wanted: ["tecnico"],
      extra: { tecnico: { rules, disciplines: [{ name: "Português", page: 1, topics: ["Crase", "Pontuação"] }] } },
    };
    const current = await loadSnapshot(a.client, privateExam);
    const read = readingsFromEdital(state, current, privateRole)!;
    expect(read.readings.map((r) => r.roleId)).toEqual([privateRole, tecnico.data!.id]);
    const proposals = proposeAll(current, read.readings);
    const line = (roleId: string, kind: string) => proposals.find((p) => p.roleId === roleId)!.proposal.changes.find((c) => c.change.kind === kind)!.id;
    // Ticked: the date, Técnico's vacancies and its new topic. Not ticked: Analista's vacancies.
    const values = [
      proposalValue(privateRole, "date:examDate"),
      proposalValue(tecnico.data!.id, line(tecnico.data!.id, "role_field")),
      proposalValue(tecnico.data!.id, line(tecnico.data!.id, "topic_added")),
    ];

    await applyProposals(b.client, privateExam, current, proposals, values); // RLS: updates match nothing, inserts refused
    expect(await loadSnapshot(a.client, privateExam)).toEqual(current);

    expect((await applyProposals(a.client, privateExam, current, proposals, values)).error).toBeNull();
    const after = await loadSnapshot(a.client, privateExam);
    expect(after.examDate).toBe("2027-04-01");
    const [analista, tec] = [after.roles.find((r) => r.id === privateRole)!, after.roles.find((r) => r.id === tecnico.data!.id)!];
    expect(analista.vacancies).toBe(current.roles.find((r) => r.id === privateRole)!.vacancies);
    expect(analista.topics).toEqual(current.roles.find((r) => r.id === privateRole)!.topics);
    expect(tec.vacancies).toBe("12");
    expect(tec.topics.map((t) => t.text)).toEqual(["Crase", "Pontuação"]);
    expect(tec.rules.blocks).toEqual(current.roles.find((r) => r.id === tecnico.data!.id)!.rules.blocks);
  });
});

describe("edital versions of a public concurso", () => {
  let path: string;

  it("only an admin starts one; a member does not see the draft", async () => {
    const byMember = await member.client.from("exam_edital_versions").insert({ exam_id: publicExam, edital_path: await upload(member, "membro") });
    expect(byMember.error).not.toBeNull();

    path = await upload(admin, "publico");
    const draft = await createDraft(admin.client, {
      examId: publicExam,
      editalPath: path,
      sha256: sha(),
      note: "Inscrições prorrogadas",
      baseline: await loadSnapshot(admin.client, publicExam),
    });
    expect(draft.error).toBeNull();
    const hidden = await member.client.from("exam_edital_versions").select("id").eq("exam_id", publicExam);
    expect(hidden.data ?? []).toHaveLength(0);
    const file = await member.client.storage.from("editais").download(path);
    expect(file.error).not.toBeNull(); // the draft's PDF is not the member's yet

    await admin.client.from("exams").update({ registration_end: "2027-02-20" }).eq("id", publicExam);
    const published = await publishDraft(admin.client, draft.data!.id, [
      { kind: "date", field: "registrationEnd", before: "2027-02-10", after: "2027-02-20" },
    ]);
    expect(published.error).toBeNull();
  });

  it("the member reads the versions and their PDF, and gets the edital_update notice that lands on them", async () => {
    const versions = await member.client.from("exam_edital_versions").select("version, note, changes").eq("exam_id", publicExam).order("version");
    expect(versions.data?.map((v) => v.version)).toEqual([1, 2]);
    expect(versions.data?.[1].note).toBe("Inscrições prorrogadas");
    const file = await member.client.storage.from("editais").download(path);
    expect(file.error).toBeNull();

    const notices = await member.client.from("notifications").select("kind, href").eq("kind", "edital_update");
    expect(notices.data).toEqual([{ kind: "edital_update", href: `/concursos/${memberUserExam}/edital/versoes#versao-2` }]);
    const outsider = await b.client.from("notifications").select("id").eq("kind", "edital_update");
    expect(outsider.data ?? []).toHaveLength(0);
  });

  it("a topic leaving the edital keeps the member's links: retired, not deleted, and revived if it comes back", async () => {
    const topics = await admin.client.from("edital_topics").select("id, text").eq("role_id", publicRole).order("position");
    const redes = topics.data!.find((t) => t.text === "Redes")!.id;
    const nuvem = topics.data!.find((t) => t.text === "Nuvem")!.id;
    const material = await member.client.from("materials").insert({ kind: "note", title: "Redes", content: "x" }).select("id").single();
    expect(material.error).toBeNull();
    const link = await member.client.from("material_topics").insert({ material_id: material.data!.id, topic_id: redes });
    expect(link.error).toBeNull();

    const blocked = await member.client.rpc("remove_edital_topics", { topic_ids: [redes, nuvem] });
    expect(blocked.error).toBeNull();
    expect((await adminClient().from("edital_topics").select("id").in("id", [redes, nuvem])).data).toHaveLength(2);

    const removed = await writeTopics(admin.client, publicRole, { insert: [], update: [], remove: [redes, nuvem] });
    expect(removed.error).toBeNull();
    const left = await adminClient().from("edital_topics").select("id, retired_at").in("id", [redes, nuvem]);
    expect(left.data?.map((t) => [t.id, t.retired_at !== null])).toEqual([[redes, true]]);
    const kept = await member.client.from("material_topics").select("topic_id").eq("material_id", material.data!.id);
    expect(kept.data).toEqual([{ topic_id: redes }]);
    expect((await loadSnapshot(member.client, publicExam)).roles[0].topics).toEqual([]);

    const back = await writeTopics(admin.client, publicRole, { insert: [{ discipline: "Informática", text: "Redes", position: 0 }], update: [], remove: [] });
    expect(back.error).toBeNull();
    const snapshot = await loadSnapshot(member.client, publicExam);
    expect(snapshot.roles[0].topics).toEqual([{ id: redes, discipline: "Informática", text: "Redes" }]);
  });

  it("cancelling with edits already made: refused, then undone; or concluded anyway, which tells the members", async () => {
    const rules = { blocks: [{ name: "Específicos", questions: 70, weight: 1, format: "true_false", penalty: 1, minScore: null }] };
    const set = await admin.client.from("exam_roles").update({ rules }).eq("id", publicRole);
    expect(set.error).toBeNull();
    const before = await loadSnapshot(admin.client, publicExam);
    const redes = before.roles[0].topics[0].id;

    const draft = await createDraft(admin.client, { examId: publicExam, editalPath: await upload(admin, "meia"), sha256: sha(), note: null, baseline: before });
    expect(draft.error).toBeNull();
    const draftRow = { id: draft.data!.id, baseline: before };
    // Half of a retificação: one more question in the block, a topic out (it has a member's link: retired), one in.
    const changedRules = { blocks: [{ ...rules.blocks[0], questions: 80 }] };
    expect((await admin.client.from("exam_roles").update({ rules: changedRules }).eq("id", publicRole)).error).toBeNull();
    const written = await writeTopics(admin.client, publicRole, { insert: [{ discipline: "Informática", text: "LGPD", position: 0 }], update: [], remove: [redes] });
    expect(written.error).toBeNull();

    expect(await cancelDraft(admin.client, publicExam, draftRow, false)).toBe("changed");
    expect((await getDraft(admin.client, publicExam))?.id).toBe(draftRow.id);

    expect(await cancelDraft(admin.client, publicExam, draftRow, true)).toBe("undone");
    expect(await loadSnapshot(member.client, publicExam)).toEqual(before);
    expect(await getDraft(admin.client, publicExam)).toBeNull();
    expect((await member.client.from("material_topics").select("topic_id").eq("topic_id", redes)).data).toHaveLength(1);

    const again = await createDraft(admin.client, { examId: publicExam, editalPath: await upload(admin, "inteira"), sha256: sha(), note: null, baseline: before });
    expect(again.error).toBeNull();
    expect((await admin.client.from("exam_roles").update({ rules: changedRules }).eq("id", publicRole)).error).toBeNull();
    const changes = diffSnapshots(before, await loadSnapshot(admin.client, publicExam));
    expect(changes).toHaveLength(1);
    const published = await publishDraft(admin.client, again.data!.id, changes);
    expect(published.error).toBeNull();
    expect(published.data).toBe(3);
    const notices = await member.client.from("notifications").select("href").eq("kind", "edital_update").order("created_at");
    expect(notices.data?.map((n) => n.href)).toContain(`/concursos/${memberUserExam}/edital/versoes#versao-3`);
  });

  it("a retired topic is deleted once its last link goes (material, then schedule block)", async () => {
    const added = await writeTopics(admin.client, publicRole, { insert: [{ discipline: "Informática", text: "Segurança", position: 9 }], update: [], remove: [] });
    expect(added.error).toBeNull();
    const topic = (await admin.client.from("edital_topics").select("id").eq("role_id", publicRole).eq("text", "Segurança").single()).data!.id;

    const material = await member.client.from("materials").insert({ kind: "note", title: "Segurança", content: "x" }).select("id").single();
    expect(material.error).toBeNull();
    expect((await member.client.from("material_topics").insert({ material_id: material.data!.id, topic_id: topic })).error).toBeNull();
    const schedule = await member.client.from("schedules").insert({ user_exam_id: memberUserExam }).select("id").single();
    expect(schedule.error).toBeNull();
    const session = await member.client.from("schedule_sessions").insert({ schedule_id: schedule.data!.id, date: "2027-01-10" }).select("id").single();
    expect(session.error).toBeNull();
    const block = await member.client.from("schedule_blocks").insert({ session_id: session.data!.id, discipline: "Informática", title: "Segurança" }).select("id").single();
    expect(block.error).toBeNull();
    expect((await member.client.from("schedule_block_topics").insert({ block_id: block.data!.id, topic_id: topic })).error).toBeNull();

    expect((await writeTopics(admin.client, publicRole, { insert: [], update: [], remove: [topic] })).error).toBeNull();
    const retired = async () => (await adminClient().from("edital_topics").select("retired_at").eq("id", topic).maybeSingle()).data;
    expect((await retired())?.retired_at).not.toBeNull();

    expect((await member.client.from("materials").delete().eq("id", material.data!.id)).error).toBeNull();
    expect((await retired())?.retired_at).not.toBeNull(); // the schedule block still links to it

    expect((await member.client.from("schedule_blocks").delete().eq("id", block.data!.id)).error).toBeNull();
    expect(await retired()).toBeNull();

    // An active topic losing its links stays; only the daily sweep's function (server only) takes any leftover.
    const redes = (await admin.client.from("edital_topics").select("id").eq("role_id", publicRole).eq("text", "Redes").single()).data!.id;
    const links = await member.client.from("material_topics").select("material_id").eq("topic_id", redes);
    for (const row of links.data ?? []) await member.client.from("materials").delete().eq("id", row.material_id);
    expect((await adminClient().from("edital_topics").select("retired_at").eq("id", redes).single()).data?.retired_at).toBeNull();
    expect((await member.client.rpc("delete_unlinked_retired_topics", {})).error).not.toBeNull();
    expect((await adminClient().rpc("delete_unlinked_retired_topics", {})).error).toBeNull();
  });
});

describe("edital hash", () => {
  it("only the server writes it, from the bytes of a PDF in the caller's own folder", async () => {
    const forged = await a.client
      .from("exam_edital_versions")
      .insert({ exam_id: privateExam, edital_path: await upload(a, "forjado"), edital_sha256: "b".repeat(64) })
      .select("id");
    expect(forged.error?.code).toBe("42501");

    const path = await upload(a, "hash");
    const expected = createHash("sha256").update("%PDF-1.4\n").digest("hex");
    expect(await hashOwnEdital(b.id, path)).toBeNull(); // someone else's file
    expect(await hashEditalOf(a.id, privateExam, path)).toBe(expected);
    const exam = await adminClient().from("exams").select("edital_sha256").eq("id", privateExam).single();
    expect(exam.data?.edital_sha256).toBe(expected);

    // A draft gets the hash its caller computed (startRetification hashes the bytes first).
    const draft = await createDraft(a.client, { examId: privateExam, editalPath: path, sha256: expected, note: null, baseline: await loadSnapshot(a.client, privateExam) });
    expect(draft.error).toBeNull();
    const row = await adminClient().from("exam_edital_versions").select("edital_sha256").eq("id", draft.data!.id).single();
    expect(row.data?.edital_sha256).toBe(expected);
    await a.client.from("exam_edital_versions").delete().eq("id", draft.data!.id);
  });
});
