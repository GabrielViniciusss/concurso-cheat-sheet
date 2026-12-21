"use client";

import { useEffect } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";

const NOTICES: Record<string, string> = {
  "senha-alterada": "Senha alterada.",
  "conta-excluida": "Sua conta e seus dados foram excluídos.",
};

// One-off messages passed through ?aviso=… after a redirect.
export function Notice() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const key = searchParams.get("aviso");

  useEffect(() => {
    if (key && NOTICES[key]) {
      toast.success(NOTICES[key]);
      router.replace(pathname, { scroll: false });
    }
  }, [key, pathname, router]);

  return null;
}
