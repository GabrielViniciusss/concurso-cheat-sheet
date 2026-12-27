import { BadgeCheck, CopyCheck, Bell, CalendarCheck, CalendarClock, FilePen, FileStack, MessagesSquare, Radar, Send, Share2, Sparkles, type LucideIcon } from "lucide-react";
import type { NotificationKind } from "@/lib/notifications/daily";

const ICONS: Record<NotificationKind, LucideIcon> = {
  forum_reply: MessagesSquare,
  registration_deadline: CalendarClock,
  exam_date: CalendarCheck,
  edital_update: FilePen,
  new_prior_exam: FileStack,
  radar_match: Radar,
  catalog_decision: BadgeCheck,
  material_shared: Share2,
  catalog_duplicate: CopyCheck,
  inedita_review: Sparkles,
  question_proposal: Send,
};

export function NoticeKindIcon({ kind, className }: { kind: NotificationKind | null; className?: string }) {
  const Icon = kind ? ICONS[kind] : Bell;
  return <Icon className={className} aria-hidden />;
}
