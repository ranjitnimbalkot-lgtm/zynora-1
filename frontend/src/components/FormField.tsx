import type { InputHTMLAttributes, ReactNode, TextareaHTMLAttributes } from 'react';

type BaseProps = {
  label: string;
  error?: string;
  hint?: string;
  name: string;
  multiline?: boolean;
  rows?: number;
};

export function FormField({ label, error, hint, name, multiline = false, rows = 4, ...rest }:
  BaseProps & InputHTMLAttributes<HTMLInputElement> & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = `field-${name}`;
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <div className="form-field">
      <label htmlFor={id}>{label}</label>
      {multiline ? (
        <textarea id={id} name={name} rows={rows} aria-invalid={!!error} aria-describedby={describedBy} {...rest} />
      ) : (
        <input id={id} name={name} aria-invalid={!!error} aria-describedby={describedBy} {...rest} />
      )}
      {hint && !error && <small id={`${id}-hint`} className="form-field__hint">{hint}</small>}
      {error && <small id={`${id}-error`} className="form-field__error" role="alert">{error}</small>}
    </div>
  );
}

export function ErrorText({ children }: { children?: ReactNode }) {
  return children ? <p className="form-error" role="alert">{children}</p> : null;
}
