// src/components/AsyncButton.jsx
//
// A button for anything that talks to the server. The moment it is pressed it
// disables itself and shows a small spinner in place of its icon, so a second
// tap can't send the action twice and the user can see something is
// happening, without a full-page loader. The button keeps its width while
// busy, so nothing next to it shifts.
//
//   <AsyncButton className={btn} onClick={async () => save()} icon={<Save size={14} />}>
//     Save
//   </AsyncButton>
//
// onClick may return a promise; the button stays busy until it settles.
// Pass `busy` to drive the state from outside instead.

import React, { useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';

export default function AsyncButton({
  onClick, busy: busyProp, disabled, icon = null, children, className = '', spinnerSize = 14, type = 'button', ...rest
}) {
  const [busyLocal, setBusyLocal] = useState(false);
  const running = useRef(false);
  const busy = busyProp ?? busyLocal;

  const handle = async (e) => {
    if (running.current || busy) return;
    running.current = true;
    setBusyLocal(true);
    try { await onClick?.(e); }
    finally { running.current = false; setBusyLocal(false); }
  };

  return (
    <button
      type={type}
      {...rest}
      onClick={handle}
      disabled={disabled || busy}
      aria-busy={busy || undefined}
      className={className}
    >
      {icon ? (
        <>
          {busy ? <Loader2 size={spinnerSize} className="animate-spin shrink-0" aria-hidden /> : icon}
          {children}
        </>
      ) : (
        // No icon to swap: the spinner sits over the faded label, so the
        // button's size doesn't change.
        <span className="relative inline-flex items-center justify-center">
          <span className={busy ? 'opacity-20' : undefined}>{children}</span>
          {busy && <Loader2 size={spinnerSize} className="absolute animate-spin" aria-hidden />}
        </span>
      )}
    </button>
  );
}
