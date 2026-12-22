import "server-only";
import { todayIn } from "@/lib/dates";
import { catalogItem, type CatalogExam } from "../catalog-map";
import { BRASILIA, type RadarSource } from "../source";

/**
 * The site's own catalog: public concursos (`exams.is_public`) still taking registrations, or without that date but
 * with the exam still ahead. Always on. The list is complete, so concursos that left it leave the Radar too.
 */
export const catalogSource: RadarSource = {
  id: "catalog",
  complete: true,
  enabled: () => true,
  async fetch(now, admin) {
    const today = todayIn(BRASILIA, now);
    const { data, error } = await admin
      .from("exams")
      .select(
        "id, title, organization, official_url, registration_end, exam_date, banca:bancas ( name ), roles:exam_roles!exam_roles_exam_id_fkey ( name, vacancies, salary, position )",
      )
      .eq("is_public", true)
      .or(`registration_end.gte.${today},and(registration_end.is.null,exam_date.gt.${today})`)
      .limit(5000);
    if (error) throw new Error(`catalog: ${error.message}`);
    return (data as unknown as CatalogExam[]).map(catalogItem);
  },
};
