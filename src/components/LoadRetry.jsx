// src/components/LoadRetry.jsx
//
// "Some of this page didn't load" with a Try again button. It sits at the top
// of the portal's page area and shows itself when any live() load on the page
// fails or takes too long, whatever the page does about it. See
// src/lib/loadFailures.js.

import React, { useSyncExternalStore } from 'react';
import { RotateCw, WifiOff } from 'lucide-react';
import AsyncButton from './AsyncButton';
import { loadFailureCount, retryFailedLoads, subscribeLoadFailures } from '../lib/loadFailures';

export default function LoadRetry() {
  const count = useSyncExternalStore(subscribeLoadFailures, loadFailureCount);
  if (!count) return null;
  return (
    <div role="alert" className="mx-4 sm:mx-6 mt-4 flex flex-wrap items-center gap-3 rounded-xl border border-red-300 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-4 py-3">
      <WifiOff size={18} className="shrink-0 text-red-600 dark:text-red-400" aria-hidden />
      <p className="flex-1 min-w-[12rem] text-sm text-slate-800 dark:text-slate-200">
        <b>Some of this page didn't load.</b> Check your connection, then try again.
      </p>
      <AsyncButton
        onClick={retryFailedLoads}
        icon={<RotateCw size={14} aria-hidden />}
        className="inline-flex items-center gap-2 rounded-md bg-[#1B6CA8] hover:bg-[#165A8D] px-4 py-2 text-sm font-bold text-white disabled:opacity-60 transition-colors"
      >
        Try again
      </AsyncButton>
    </div>
  );
}
