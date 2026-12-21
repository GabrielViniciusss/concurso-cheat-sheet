"use client";

import { useState, type ComponentProps, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { CircleAlert, CircleCheck, Eye, EyeOff, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { FormState } from "@/lib/auth/schemas";
import { cn } from "@/lib/utils";

export function SubmitButton({ children, pendingText, ...props }: ComponentProps<typeof Button> & { pendingText?: string }) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" disabled={pending || props.disabled} aria-busy={pending} {...props}>
      {pending && <Loader2 className="animate-spin" aria-hidden />}
      {pending ? (pendingText ?? "Enviando…") : children}
    </Button>
  );
}

type FieldProps = ComponentProps<typeof Input> & {
  label: string;
  name: string;
  errors?: string[];
  hint?: ReactNode;
};

// Password fields get a show/hide toggle automatically.
export function Field({ label, name, errors, hint, className, type, ...props }: FieldProps) {
  const [revealed, setRevealed] = useState(false);
  const id = props.id ?? `field-${name}`;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = errors?.length ? `${id}-error` : undefined;
  const isPassword = type === "password";
  const input = (
    <Input
      id={id}
      name={name}
      type={isPassword && revealed ? "text" : type}
      aria-invalid={errors?.length ? true : undefined}
      aria-describedby={[hintId, errorId].filter(Boolean).join(" ") || undefined}
      className={isPassword ? "pr-11" : undefined}
      {...props}
    />
  );
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {isPassword ? (
        <div className="relative">
          {input}
          <button
            type="button"
            onClick={() => setRevealed((v) => !v)}
            aria-label={revealed ? "Ocultar senha" : "Mostrar senha"}
            aria-pressed={revealed}
            aria-controls={id}
            className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-lg text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2"
          >
            {revealed ? <EyeOff className="size-4.5" aria-hidden /> : <Eye className="size-4.5" aria-hidden />}
          </button>
        </div>
      ) : (
        input
      )}
      {hint && (
        <p id={hintId} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {errors?.length ? (
        <p id={errorId} className="text-sm text-destructive">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}

type ShellProps = { id: string; label: string; errors?: string[]; hint?: ReactNode; className?: string; children: ReactNode };

function FieldShell({ id, label, errors, hint, className, children }: ShellProps) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted-foreground">
          {hint}
        </p>
      )}
      {errors?.length ? (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {errors[0]}
        </p>
      ) : null}
    </div>
  );
}

function describedBy(id: string, hint: unknown, errors?: string[]) {
  return [hint ? `${id}-hint` : null, errors?.length ? `${id}-error` : null].filter(Boolean).join(" ") || undefined;
}

type TextareaFieldProps = ComponentProps<typeof Textarea> & { label: string; name: string; errors?: string[]; hint?: ReactNode };

export function TextareaField({ label, name, errors, hint, className, ...props }: TextareaFieldProps) {
  const id = props.id ?? `field-${name}`;
  return (
    <FieldShell id={id} label={label} errors={errors} hint={hint} className={className}>
      <Textarea
        id={id}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={describedBy(id, hint, errors)}
        {...props}
      />
    </FieldShell>
  );
}

type SelectFieldProps = ComponentProps<"select"> & { label: string; name: string; errors?: string[]; hint?: ReactNode };

export function SelectField({ label, name, errors, hint, className, children, ...props }: SelectFieldProps) {
  const id = props.id ?? `field-${name}`;
  return (
    <FieldShell id={id} label={label} errors={errors} hint={hint} className={className}>
      <NativeSelect
        id={id}
        name={name}
        aria-invalid={errors?.length ? true : undefined}
        aria-describedby={describedBy(id, hint, errors)}
        {...props}
      >
        {children}
      </NativeSelect>
    </FieldShell>
  );
}

export function FormMessage({ state }: { state: FormState }) {
  if (state.error) {
    return (
      <Alert variant="destructive" role="alert">
        <CircleAlert />
        <AlertDescription>{state.error}</AlertDescription>
      </Alert>
    );
  }
  if (state.success) {
    return (
      <Alert role="status" className="border-success/40 text-foreground">
        <CircleCheck className="text-success" />
        <AlertDescription className="text-foreground">{state.success}</AlertDescription>
      </Alert>
    );
  }
  return null;
}
