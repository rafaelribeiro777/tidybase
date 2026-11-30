"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useId, useRef, useState } from "react";
import { ConfirmDialog } from "./confirm-dialog";
import { Loader2 } from "lucide-react";
import type { ActionResult } from "@/lib/validation";
import { useT } from "@/lib/i18n/client";
import { useToast } from "./toast";
import { buttonClass, btnVariants, btnSizes, cn } from "./ui";

type ServerAction = (prev: ActionResult | null, fd: FormData) => Promise<ActionResult>;

const FormCtx = createContext<{ errors: Record<string, string>; pending: boolean }>({ errors: {}, pending: false });

export function useFormCtx() {
  return useContext(FormCtx);
}

/** Provides field errors to Input/Select/Textarea for forms that manage submission themselves (e.g. a multi-step wizard). */
export function FormErrors({ errors, pending = false, children }: { errors: Record<string, string>; pending?: boolean; children: React.ReactNode }) {
  return <FormCtx.Provider value={{ errors, pending }}>{children}</FormCtx.Provider>;
}

export function ActionForm({
  action,
  children,
  className,
  onSuccess,
  resetOnSuccess,
  silent,
}: {
  action: ServerAction;
  children: React.ReactNode;
  className?: string;
  onSuccess?: (r: ActionResult) => void;
  resetOnSuccess?: boolean;
  silent?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const toast = useToast();
  const t = useT();
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (!state) return;
    if (state.message && !(silent && state.ok)) toast(t(state.message, state.messageVars), state.tone ?? (state.ok ? "success" : "error"));
    if (state.ok) {
      if (resetOnSuccess) ref.current?.reset();
      onSuccess?.(state);
    } else if (state.errors) {
      const first = Object.keys(state.errors)[0];
      const el = first ? ref.current?.querySelector<HTMLElement>(`[name="${CSS.escape(first)}"]`) : null;
      el?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  return (
    <FormCtx.Provider value={{ errors: state?.errors ?? {}, pending }}>
      <form
        ref={ref}
        className={className}
        noValidate
        // Submit manually (instead of action=) so React doesn't clear what the owner typed
        // when the server returns validation errors.
        onSubmit={(e) => {
          e.preventDefault();
          if (pending) return;
          const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
          const fd = new FormData(e.currentTarget, submitter);
          startTransition(() => formAction(fd));
        }}
      >
        {children}
      </form>
    </FormCtx.Provider>
  );
}

export function FieldError({ name }: { name: string }) {
  const { errors } = useFormCtx();
  const t = useT();
  if (!errors[name]) return null;
  return <p className="mt-1 text-xs text-red-600">{t(errors[name])}</p>;
}

const inputCls =
  "block w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm placeholder:text-gray-400 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20 disabled:bg-gray-50";

export function Label({ htmlFor, children, required }: { htmlFor?: string; children: React.ReactNode; required?: boolean }) {
  return (
    <label htmlFor={htmlFor} className="mb-1 block text-sm font-medium text-gray-700">
      {children}
      {required && <span className="ml-0.5 text-red-500">*</span>}
    </label>
  );
}

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & { label?: string; name: string; hint?: string; wrapperClass?: string };

export function Input({ label, name, hint, wrapperClass, className, required, ...props }: InputProps) {
  const id = useId();
  const { errors } = useFormCtx();
  return (
    <div className={wrapperClass}>
      {label && (
        <Label htmlFor={id} required={required}>
          {label}
        </Label>
      )}
      <input
        id={id}
        name={name}
        aria-invalid={!!errors[name]}
        className={cn(inputCls, errors[name] && "border-red-400", className)}
        {...props}
      />
      {hint && !errors[name] && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
      <FieldError name={name} />
    </div>
  );
}

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & {
  label?: string;
  name: string;
  options: { value: string; label: string }[];
  placeholder?: string;
  hint?: string;
  wrapperClass?: string;
};

export function Select({ label, name, options, placeholder, hint, wrapperClass, className, required, ...props }: SelectProps) {
  const id = useId();
  const { errors } = useFormCtx();
  return (
    <div className={wrapperClass}>
      {label && (
        <Label htmlFor={id} required={required}>
          {label}
        </Label>
      )}
      <select id={id} name={name} className={cn(inputCls, "pr-8", errors[name] && "border-red-400", className)} {...props}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {hint && !errors[name] && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
      <FieldError name={name} />
    </div>
  );
}

type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string; name: string; hint?: string; wrapperClass?: string };

export function Textarea({ label, name, hint, wrapperClass, className, required, rows = 3, ...props }: TextareaProps) {
  const id = useId();
  const { errors } = useFormCtx();
  return (
    <div className={wrapperClass}>
      {label && (
        <Label htmlFor={id} required={required}>
          {label}
        </Label>
      )}
      <textarea id={id} name={name} rows={rows} className={cn(inputCls, errors[name] && "border-red-400", className)} {...props} />
      {hint && !errors[name] && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
      <FieldError name={name} />
    </div>
  );
}

export function Checkbox({ label, name, defaultChecked, value, hint, ...props }: React.InputHTMLAttributes<HTMLInputElement> & { label: React.ReactNode; name: string; hint?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-sm text-gray-800">
      <input
        type="checkbox"
        name={name}
        value={value}
        defaultChecked={defaultChecked}
        className="mt-0.5 h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
        {...props}
      />
      <span>
        {label}
        {hint && <span className="block text-xs text-gray-500">{hint}</span>}
      </span>
    </label>
  );
}

export function SubmitButton({
  children,
  variant = "primary",
  size = "md",
  className,
  icon,
  name,
  value,
}: {
  children: React.ReactNode;
  variant?: keyof typeof btnVariants;
  size?: keyof typeof btnSizes;
  className?: string;
  icon?: React.ReactNode;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormCtx();
  return (
    <button type="submit" disabled={pending} className={buttonClass(variant, size, className)} name={name} value={value}>
      {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
      {children}
    </button>
  );
}

/** One-click server action (e.g. "Mark as paid") with optional confirmation. */
export function ActionButton({
  action,
  fields,
  children,
  confirm,
  variant = "secondary",
  size = "sm",
  icon,
  className,
  onSuccess,
  disabled,
  title,
}: {
  action: ServerAction;
  fields?: Record<string, string>;
  children: React.ReactNode;
  confirm?: string;
  variant?: keyof typeof btnVariants;
  size?: keyof typeof btnSizes;
  icon?: React.ReactNode;
  className?: string;
  onSuccess?: (r: ActionResult) => void;
  disabled?: boolean;
  title?: string;
}) {
  const [state, formAction, pending] = useActionState(action, null);
  const toast = useToast();
  const t = useT();
  useEffect(() => {
    if (!state) return;
    if (state.message) toast(t(state.message, state.messageVars), state.tone ?? (state.ok ? "success" : "error"));
    if (state.ok) onSuccess?.(state);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state]);
  const [asking, setAsking] = useState(false);
  const run = () => {
    setAsking(false);
    const fd = new FormData();
    for (const [k, v] of Object.entries(fields ?? {})) fd.append(k, v);
    startTransition(() => formAction(fd));
  };
  // A plain button (not a <form>), so it can sit safely inside another form —
  // e.g. a "Delete" button inside a row whose fields are saved by the surrounding form.
  return (
    <>
      <button
        type="button"
        disabled={pending || disabled}
        title={title}
        className={buttonClass(variant, size, className)}
        onClick={() => (confirm ? setAsking(true) : run())}
      >
        {pending ? <Loader2 className="h-4 w-4 animate-spin" /> : icon}
        {children}
      </button>
      {confirm && <ConfirmDialog open={asking} message={confirm} danger={variant === "danger"} onConfirm={run} onCancel={() => setAsking(false)} />}
    </>
  );
}


