"use client";

import { useFormStatus } from "react-dom";
import { buttonVariants } from "@/components/ui/button";

/** A form's button that says it's working while the form is on its way. */
export function SubmitButton({ children, busy, variant = "default", size, className }: { children: React.ReactNode; busy: string; variant?: "default" | "secondary"; size?: "sm" | "lg"; className?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={buttonVariants({ variant, size, className })}>
      {pending ? busy : children}
    </button>
  );
}
