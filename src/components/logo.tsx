import Link from "next/link";
import { Highlighter } from "lucide-react";
import { siteConfig } from "@/config/site";
import { cn } from "@/lib/utils";

export function Logo({ href = "/", className }: { href?: string; className?: string }) {
  return (
    <Link
      href={href}
      className={cn("inline-flex items-center gap-2.5 rounded-md font-heading text-lg font-semibold", className)}
    >
      <span
        aria-hidden
        className="grid size-8 place-items-center rounded-md bg-primary text-primary-foreground shadow-sm"
      >
        <Highlighter className="size-4.5" />
      </span>
      <span className="leading-none">{siteConfig.name}</span>
    </Link>
  );
}
