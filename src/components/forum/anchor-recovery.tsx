"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";

const POST_HASH = /^#p-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

/**
 * A link to a post (`#p-<id>`, as reply notices send) whose discussion is not on the loaded pages: asks the server
 * for it with `?post=<id>`, which adds that discussion to the list.
 */
export function ForumAnchorRecovery() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  useEffect(() => {
    const match = POST_HASH.exec(window.location.hash);
    if (!match || params.get("post") === match[1]) return;
    if (document.querySelector(`main [id="p-${match[1]}"]`)) return;
    const next = new URLSearchParams(params);
    next.set("post", match[1]);
    router.replace(`${pathname}?${next}#p-${match[1]}`, { scroll: false });
  }, [params, pathname, router]);
  return null;
}
