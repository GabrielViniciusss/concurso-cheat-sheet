// Groups private concursos that are probably the same one (decision 0013): same edital file (SHA-256) or same
// normalized title + organization. The normalized key comes from the database (public.exam_match_key), so this file
// only joins rows that share either value. Unit-tested in duplicates.test.ts.

export type PrivateExamRow = {
  id: string;
  title: string;
  organization: string | null;
  banca: string | null;
  editalSha256: string | null;
  hasEdital: boolean;
  roles: number;
  members: number;
  createdBy: string | null;
  createdAt: string;
  matchKey: string;
  pendingRequestId: string | null;
  catalog: { id: string; title: string; sameEdital: boolean } | null;
  notifiedAt: string | null;
};

export type DuplicateReason = "edital" | "title";

export type ExamGroup = {
  exams: PrivateExamRow[];
  /** Why the group's rows were joined; empty for a single concurso. */
  reasons: DuplicateReason[];
  /** A catalog concurso that matches any row of the group. */
  catalog: { id: string; title: string; sameEdital: boolean } | null;
};

/** Raw row of public.admin_private_exams() (columns that can be null come typed as non-null). */
export type AdminPrivateExamRecord = {
  id: string;
  title: string;
  organization: string | null;
  banca: string | null;
  edital_sha256: string | null;
  has_edital: boolean;
  roles: number;
  members: number;
  created_by: string | null;
  created_at: string;
  match_key: string;
  pending_request_id: string | null;
  catalog_id: string | null;
  catalog_title: string | null;
  catalog_same_edital: boolean | null;
  notified_at: string | null;
};

export function toPrivateExamRow(record: AdminPrivateExamRecord): PrivateExamRow {
  return {
    id: record.id,
    title: record.title,
    organization: record.organization,
    banca: record.banca,
    editalSha256: record.edital_sha256,
    hasEdital: record.has_edital,
    roles: record.roles,
    members: record.members,
    createdBy: record.created_by,
    createdAt: record.created_at,
    matchKey: record.match_key,
    pendingRequestId: record.pending_request_id,
    catalog: record.catalog_id ? { id: record.catalog_id, title: record.catalog_title ?? "", sameEdital: !!record.catalog_same_edital } : null,
    notifiedAt: record.notified_at,
  };
}

/**
 * Connected groups: two rows with the same edital or the same key end up together, and so do rows linked through a
 * third one. Groups with more than one concurso or with a catalog match come first (newest first), then the rest.
 */
export function groupPrivateExams(rows: PrivateExamRow[]): ExamGroup[] {
  const parent = rows.map((_, index) => index);
  const find = (i: number): number => {
    while (parent[i] !== i) {
      parent[i] = parent[parent[i]];
      i = parent[i];
    }
    return i;
  };
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };

  const firstBy = new Map<string, number>();
  rows.forEach((row, index) => {
    for (const key of [row.editalSha256 ? `sha:${row.editalSha256}` : null, `key:${row.matchKey}`]) {
      if (!key) continue;
      const seen = firstBy.get(key);
      if (seen === undefined) firstBy.set(key, index);
      else union(seen, index);
    }
  });

  const byRoot = new Map<number, PrivateExamRow[]>();
  rows.forEach((row, index) => {
    const root = find(index);
    byRoot.set(root, [...(byRoot.get(root) ?? []), row]);
  });

  const groups: ExamGroup[] = [...byRoot.values()].map((exams) => {
    const sorted = [...exams].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const reasons: DuplicateReason[] = [];
    if (sorted.length > 1) {
      if (hasRepeated(sorted.map((exam) => exam.editalSha256))) reasons.push("edital");
      if (hasRepeated(sorted.map((exam) => exam.matchKey))) reasons.push("title");
    }
    const catalog = sorted.find((exam) => exam.catalog?.sameEdital)?.catalog ?? sorted.find((exam) => exam.catalog)?.catalog ?? null;
    return { exams: sorted, reasons, catalog };
  });

  return groups.sort(
    (a, b) => Number(isProbableDuplicate(b)) - Number(isProbableDuplicate(a)) || b.exams[0].createdAt.localeCompare(a.exams[0].createdAt),
  );
}

/** A group worth the admin's attention: copies of the same concurso, or a copy of a catalog one. */
export function isProbableDuplicate(group: ExamGroup): boolean {
  return group.exams.length > 1 || group.catalog !== null;
}

function hasRepeated(values: (string | null)[]): boolean {
  const seen = new Set<string>();
  for (const value of values) {
    if (!value) continue;
    if (seen.has(value)) return true;
    seen.add(value);
  }
  return false;
}
