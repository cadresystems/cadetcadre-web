import React from 'react';
import { Check, X } from 'lucide-react';
import { passwordRules } from './validate';

export function FieldError({ id, msg }) {
  if (!msg) return null;
  return <small id={id} className="cc-hint cc-hint--bad" role="alert">{msg}</small>;
}

// Live list under the password: each rule shows an X until it is met.
export function PasswordChecklist({ password, confirm, showMatch }) {
  const rules = passwordRules(password);
  if (showMatch) rules.push({ key: 'match', label: 'Passwords match', ok: !!confirm && confirm === password });
  return (
    <ul className="cc-pwrules" aria-live="polite">
      {rules.map(r => (
        <li key={r.key} className={r.ok ? 'ok' : ''}>
          {r.ok ? <Check size={14} aria-hidden /> : <X size={14} aria-hidden />}
          <span>{r.label}</span>
          <span className="sr-only">{r.ok ? ' (done)' : ' (needed)'}</span>
        </li>
      ))}
    </ul>
  );
}
