"use client";

import type { ReactNode } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { SubmitButton } from "@/components/forms";
import { cn } from "@/lib/utils";

type Props = {
  action: () => Promise<void>;
  trigger: ReactNode;
  title: string;
  description: ReactNode;
  confirm: string;
  pending?: string;
  destructive?: boolean;
  className?: string;
};

/** A button that asks before running a server action (delete, discard, reset). */
export function ConfirmAction({ action, trigger, title, description, confirm, pending = "Aguarde…", destructive = true, className }: Props) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <Button variant="ghost" className={cn(destructive && "text-destructive hover:text-destructive", className)}>
          {trigger}
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <form action={action}>
            <SubmitButton variant={destructive ? "destructive" : "default"} pendingText={pending} className="w-full">
              {confirm}
            </SubmitButton>
          </form>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
