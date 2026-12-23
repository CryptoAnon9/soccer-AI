"use client";
import { useFormStatus } from "react-dom";
import { Loader2 } from "lucide-react";

/**
 * A form's submit button that shows it's working: it greys out with a spinner while the form is
 * sending, so a slow connection never looks like a dead button (and a second tap can't double-post).
 */
export default function Submit({ className = "btn", children, pendingText, ...rest }: { className?: string; children: React.ReactNode; pendingText?: string } & Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">) {
  const { pending } = useFormStatus();
  return (
    <button {...rest} className={`${className} disabled:opacity-60`} disabled={pending || rest.disabled} aria-busy={pending}>
      {pending ? <><Loader2 size={16} className="animate-spin" aria-hidden /> {pendingText ?? children}</> : children}
    </button>
  );
}
