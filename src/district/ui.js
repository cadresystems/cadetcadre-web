// Shared classes for the district portal pages (same look as the school portal).
export const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/5 rounded-2xl p-5';
export const btn = 'inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[36px] rounded-md text-xs font-bold uppercase tracking-wide transition-colors disabled:opacity-50 disabled:cursor-not-allowed';
export const btnPrimary = `${btn} bg-[#1B6CA8] hover:bg-[#165A8D] text-white`;
export const btnGhost = `${btn} border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/5`;
export const btnDanger = `${btn} text-red-600 dark:text-red-400 hover:bg-red-500/10`;
export const input = 'w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-white/5 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-white placeholder-slate-400 outline-none focus:border-[#1B6CA8]/60 transition-colors';
export const label = 'text-[10px] font-black uppercase tracking-widest text-slate-500 dark:text-slate-400 block mb-1.5';
export const muted = 'text-sm text-slate-500 dark:text-slate-400';
export const fmtDate = (d) => (d ? new Date(`${String(d).slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { dateStyle: 'medium' }) : '');
