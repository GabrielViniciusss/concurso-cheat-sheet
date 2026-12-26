import "server-only";
import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/session";
import { readRules, type ExamRules } from "./rules";

export type MyExam = {
  id: string; // user_exams.id: the concurso in every URL
  exam: {
    id: string;
    title: string;
    organization: string | null;
    banca: string | null;
    officialUrl: string | null;
    editalPath: string | null;
    registrationEnd: string | null;
    examDate: string | null;
    isPublic: boolean;
    canEdit: boolean;
  };
  role: { id: string; name: string; vacancies: string | null; salary: string | null; rules: ExamRules };
};

const MY_EXAM_SELECT = `
  id,
  exam:exams!user_exams_exam_id_fkey (
    id, title, organization, official_url, edital_path, registration_end, exam_date, is_public, created_by,
    banca:bancas ( name )
  ),
  role:exam_roles!user_exams_role_id_exam_id_fkey ( id, name, vacancies, salary, rules )
`;

type Row = {
  id: string;
  exam: {
    id: string;
    title: string;
    organization: string | null;
    official_url: string | null;
    edital_path: string | null;
    registration_end: string | null;
    exam_date: string | null;
    is_public: boolean;
    created_by: string | null;
    banca: { name: string } | null;
  } | null;
  role: { id: string; name: string; vacancies: string | null; salary: string | null; rules: unknown } | null;
};

function toMyExam(row: Row, userId: string, isAdmin: boolean): MyExam | null {
  if (!row.exam || !row.role) return null;
  const { exam, role } = row;
  return {
    id: row.id,
    exam: {
      id: exam.id,
      title: exam.title,
      organization: exam.organization,
      banca: exam.banca?.name ?? null,
      officialUrl: exam.official_url,
      editalPath: exam.edital_path,
      registrationEnd: exam.registration_end,
      examDate: exam.exam_date,
      isPublic: exam.is_public,
      canEdit: isAdmin || (!exam.is_public && exam.created_by === userId),
    },
    role: { id: role.id, name: role.name, vacancies: role.vacancies, salary: role.salary, rules: readRules(role.rules) },
  };
}

export const listMyExams = cache(async (): Promise<MyExam[]> => {
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("user_exams").select(MY_EXAM_SELECT).order("created_at");
  if (error) throw error;
  return ((data ?? []) as unknown as Row[])
    .map((row) => toMyExam(row, user.id, user.isAdmin))
    .filter((exam): exam is MyExam => exam !== null)
    .sort((a, b) => (a.exam.examDate ?? "9999").localeCompare(b.exam.examDate ?? "9999"));
});

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const isUuid = (value: string) => UUID.test(value);

export const getMyExam = cache(async (userExamId: string): Promise<MyExam | null> => {
  if (!isUuid(userExamId)) return null;
  const user = await requireUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("user_exams").select(MY_EXAM_SELECT).eq("id", userExamId).maybeSingle();
  if (error) throw error;
  return data ? toMyExam(data as unknown as Row, user.id, user.isAdmin) : null;
});

export type TopicWithMaterials = {
  id: string;
  discipline: string;
  text: string;
  position: number;
  materials: { id: string; title: string; sections: string | null }[];
};

export async function getTopics(roleId: string): Promise<TopicWithMaterials[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("edital_topics")
    .select("id, discipline, text, position, links:material_topics ( sections, material:materials ( id, title ) )")
    .eq("role_id", roleId)
    .is("retired_at", null)
    .order("position");
  if (error) throw error;
  return (data ?? []).map((topic) => ({
    id: topic.id,
    discipline: topic.discipline,
    text: topic.text,
    position: topic.position,
    materials: (topic.links ?? [])
      .filter((link) => link.material)
      .map((link) => ({ id: link.material!.id, title: link.material!.title, sections: link.sections })),
  }));
}
