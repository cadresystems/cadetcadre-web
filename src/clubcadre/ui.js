// Shared class names for ClubCadre pages (Club Green accent).
export const card = 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-xl';
export const input = 'w-full bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-md px-3 py-2 text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:ring-2 focus:ring-emerald-500 focus:border-transparent outline-none';
export const btn = 'inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-md transition-colors disabled:opacity-50';
export const btnPrimary = `${btn} bg-emerald-500 hover:bg-emerald-400 text-slate-950`;
export const sectionTitle = 'text-xs font-black uppercase tracking-wider text-slate-500';
export const JOIN_LABEL = { open: 'Anyone can join', request: 'Join by request', invite: 'Invite only' };

export const fmtDate = (iso) => new Date(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
export const fmtWhen = (iso, allDay) => {
  const d = new Date(iso);
  const day = d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return allDay ? `${day} · All day` : `${day} · ${d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}`;
};
// Same look without full width, for fields sharing a row.
export const inputInline = input.replace('w-full ', '');
