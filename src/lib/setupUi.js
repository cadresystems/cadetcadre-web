// src/lib/setupUi.js
//
// Class names and the organizations list shared by the setup wizard
// (src/pages/SchoolSetup.jsx), Unit Settings (src/pages/UnitSettings.jsx) and
// their sections (src/components/SetupPanels.jsx).

import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import { live } from './db';

export const DISPLAY = { fontFamily: "'Rajdhani', 'Barlow Semi Condensed', system-ui, sans-serif" };
export const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl';
export const input = 'w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-white focus:ring-2 focus:ring-[#1B6CA8] outline-none';
export const label = 'block text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1';
export const btn = 'inline-flex items-center justify-center gap-1.5 text-sm font-bold px-4 py-2.5 rounded-md transition-colors disabled:opacity-50';
export const primary = `${btn} bg-[#1B6CA8] hover:bg-[#175d91] text-white`;
export const ghost = `${btn} text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5`;

// Organizations at the school (JROTC program and clubs, archived too).
// schoolId: the school a CadetCadre admin is setting up (they can read every
// school's), else the user's own.
export function useOrganizations(schoolId) {
  const [rows, setRows] = useState(null);
  useEffect(() => live(
    () => {
      let q = supabase.from('organizations').select('*');
      if (schoolId) q = q.eq('school_id', schoolId);
      return q.order('template', { ascending: false }).order('name');
    },
    ['organizations'],
    (data) => setRows(data || []),
    () => setRows([]),
  ), [schoolId]);
  return rows;
}
