"use client";

import { useActionState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { IDLE, type ActionState } from "@/lib/action-state";

export function SubmitButton({
  label,
  className = "btn",
  confirm,
}: {
  label: string;
  className?: string;
  confirm?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button
      className={className}
      type="submit"
      disabled={pending}
      onClick={(event) => {
        if (confirm && !window.confirm(confirm)) event.preventDefault();
      }}
    >
      {pending ? "Working…" : label}
    </button>
  );
}

export function ActionForm({
  action,
  children,
  submitLabel,
  submitClassName,
  confirmSubmit,
  footer,
  className = "stack",
  inline = false,
}: {
  action: (state: ActionState, formData: FormData) => Promise<ActionState>;
  children: ReactNode;
  submitLabel: string;
  submitClassName?: string;
  confirmSubmit?: string;
  footer?: ReactNode;
  className?: string;
  inline?: boolean;
}) {
  const [state, formAction] = useActionState(action, IDLE);
  const fieldErrors = state.ok ? {} : state.fieldErrors;

  return (
    <form action={formAction} className={inline ? undefined : className}>
      {children}
      {!state.ok && state.error ? (
        <div className="form-error" role="alert">
          {state.error}
          {Object.keys(fieldErrors).length > 0 ? (
            <ul>
              {Object.entries(fieldErrors).map(([field, message]) => (
                <li key={field}>
                  <strong>{field}:</strong> {message}
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
      <div className={inline ? "row" : "form-actions"} style={inline ? { marginTop: 0 } : undefined}>
        <SubmitButton
          label={submitLabel}
          className={submitClassName}
          confirm={confirmSubmit}
        />
        {footer}
      </div>
    </form>
  );
}
