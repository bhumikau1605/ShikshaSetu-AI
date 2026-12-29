import * as React from "react";
import { cn } from "@/lib/utils";

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
}

export function Textarea({
  className,
  label,
  error,
  id,
  ...props
}: TextareaProps) {
  return (
    <div className="space-y-1">
      {label && (
        <label
          htmlFor={id}
          className="text-sm font-medium text-ink-soft"
        >
          {label}
        </label>
      )}
      <textarea
        id={id}
        className={cn(
          "flex w-full min-h-[80px] rounded-md border border-border bg-paper px-3 py-2 text-sm shadow-sm transition-colors placeholder:text-slate-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cobalt focus-visible:ring-offset-0 disabled:cursor-not-allowed disabled:opacity-50",
          error && "border-red-600 focus-visible:ring-red-600",
          className
        )}
        {...props}
      />
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  );
}

export default Textarea;
