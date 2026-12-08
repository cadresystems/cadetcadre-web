// src/components/DatePicker.jsx — calendar popup date picker
import React, { useState, useEffect, useRef } from 'react';
import { ChevronLeft, ChevronRight, Calendar } from 'lucide-react';

const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const DAY_HEADS = ['S','M','T','W','T','F','S'];

const todayStr = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
};

const fmtDisplay = (str) => {
  if (!str) return '';
  const [y, m, d] = str.split('-');
  return `${MONTHS[parseInt(m,10)-1]} ${parseInt(d,10)}, ${y}`;
};

const DatePicker = ({ value, onChange, placeholder = 'Pick a date', className }) => {
  const today = new Date();
  const [open,      setOpen]      = useState(false);
  const [viewYear,  setViewYear]  = useState(value ? parseInt(value.split('-')[0], 10) : today.getFullYear());
  const [viewMonth, setViewMonth] = useState(value ? parseInt(value.split('-')[1], 10) - 1 : today.getMonth());
  const ref = useRef(null);
  const buttonRef = useRef(null);
  const gridRef = useRef(null);
  // Day to move keyboard focus to after the next render (YYYY-MM-DD).
  const [focusDate, setFocusDate] = useState(null);

  useEffect(() => {
    if (value) {
      setViewYear(parseInt(value.split('-')[0], 10));
      setViewMonth(parseInt(value.split('-')[1], 10) - 1);
    }
  }, [value]);

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  // Opening puts focus on the chosen day (or today, or the 1st).
  useEffect(() => {
    if (!open) return;
    const t = todayStr();
    const inView = (ds) => ds && ds.startsWith(`${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`);
    setFocusDate(inView(value) ? value : inView(t) ? t : `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}-01`);
    // Only when it opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!focusDate || !open) return;
    gridRef.current?.querySelector(`[data-date="${focusDate}"]`)?.focus();
  }, [focusDate, open, viewMonth, viewYear]);

  const close = () => { setOpen(false); buttonRef.current?.focus(); };

  // Arrow keys move a day / a week, PageUp/PageDown a month, Home/End the
  // week; the view follows into the next or previous month.
  const onGridKey = (e) => {
    const ds = e.target?.dataset?.date;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
    if (!ds) return;
    const [y, m, d] = ds.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
    if (step) date.setDate(date.getDate() + step);
    else if (e.key === 'PageUp') date.setMonth(date.getMonth() - 1);
    else if (e.key === 'PageDown') date.setMonth(date.getMonth() + 1);
    else if (e.key === 'Home') date.setDate(date.getDate() - date.getDay());
    else if (e.key === 'End') date.setDate(date.getDate() + (6 - date.getDay()));
    else return;
    e.preventDefault();
    setViewYear(date.getFullYear());
    setViewMonth(date.getMonth());
    setFocusDate(`${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`);
  };

  const prevMonth = () => viewMonth === 0 ? (setViewYear(y => y - 1), setViewMonth(11)) : setViewMonth(m => m - 1);
  const nextMonth = () => viewMonth === 11 ? (setViewYear(y => y + 1), setViewMonth(0)) : setViewMonth(m => m + 1);

  const firstDow    = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const cells = [...Array(firstDow).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  while (cells.length % 7 !== 0) cells.push(null);

  const selectDay = (day) => {
    onChange(`${viewYear}-${String(viewMonth + 1).padStart(2,'0')}-${String(day).padStart(2,'0')}`);
    close();
  };

  const now = todayStr();
  const base = className || 'w-full bg-slate-50 dark:bg-black/50 border border-slate-200 dark:border-white/10 p-3 rounded-xl text-sm font-bold text-slate-900 dark:text-white transition-colors';

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        ref={buttonRef}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        onKeyDown={e => { if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); } }}
        className={`${base} flex items-center gap-2 text-left ${open ? '!border-yellow-500' : ''}`}
      >
        <Calendar size={14} className="text-slate-400 flex-shrink-0" />
        <span className={value ? '' : 'text-slate-400 dark:text-slate-600 font-normal'}>
          {value ? fmtDisplay(value) : placeholder}
        </span>
      </button>

      {open && (
        <div
          role="group"
          aria-label="Choose a date"
          onKeyDown={onGridKey}
          className="absolute top-full mt-2 left-0 z-[300] bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 rounded-2xl shadow-2xl p-4 w-72">
          {/* Month navigation */}
          <div className="flex items-center justify-between mb-3">
            <button type="button" onClick={prevMonth} aria-label="Previous month" className="p-1.5 rounded-lg text-slate-400 hover:text-yellow-500 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors">
              <ChevronLeft size={14} />
            </button>
            <span className="text-sm font-black uppercase tracking-wide text-slate-900 dark:text-white">
              {MONTHS[viewMonth]} {viewYear}
            </span>
            <button type="button" onClick={nextMonth} aria-label="Next month" className="p-1.5 rounded-lg text-slate-400 hover:text-yellow-500 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors">
              <ChevronRight size={14} />
            </button>
          </div>

          {/* Day headers */}
          <div className="grid grid-cols-7 mb-1">
            {DAY_HEADS.map((d, i) => (
              <div key={i} className="text-center text-[9px] font-black uppercase tracking-widest text-slate-400 dark:text-slate-600 py-1">{d}</div>
            ))}
          </div>

          {/* Day cells */}
          <div ref={gridRef} className="grid grid-cols-7 gap-y-0.5">
            {cells.map((day, idx) => {
              const ds = day ? `${viewYear}-${String(viewMonth+1).padStart(2,'0')}-${String(day).padStart(2,'0')}` : null;
              const isSel   = ds === value;
              const isToday = ds === now;
              return (
                <button
                  key={idx}
                  type="button"
                  disabled={!day}
                  data-date={ds || undefined}
                  tabIndex={ds && ds === focusDate ? 0 : -1}
                  aria-label={day ? fmtDisplay(ds) : undefined}
                  aria-pressed={day ? isSel : undefined}
                  aria-current={isToday ? 'date' : undefined}
                  onFocus={() => ds && ds !== focusDate && setFocusDate(ds)}
                  onClick={() => day && selectDay(day)}
                  className={`h-8 w-full rounded-lg text-[11px] font-bold transition-all
                    ${!day ? 'invisible pointer-events-none' : ''}
                    ${isSel
                      ? 'bg-yellow-500 text-slate-950 font-black shadow-sm'
                      : isToday
                        ? 'bg-yellow-500/15 text-yellow-600 dark:text-yellow-500 font-black'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/8'
                    }`}
                >
                  {day}
                </button>
              );
            })}
          </div>

          {/* Today shortcut */}
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-white/5">
            <button
              type="button"
              onClick={() => { onChange(now); setOpen(false); }}
              className="w-full text-[10px] font-black uppercase tracking-widest text-yellow-600 dark:text-yellow-500 hover:text-yellow-400 dark:hover:text-yellow-400 transition-colors py-0.5"
            >
              Today
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DatePicker;
