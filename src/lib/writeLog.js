// src/lib/writeLog.js
//
// Writes a structured entry to the `admin_log` table (was the adminLog
// Firestore collection). Non-blocking and non-throwing: failures are
// swallowed with a console warning so a logging hiccup never interrupts the
// user's primary action.
//
// Entry schema:
//   type        'manual' | 'auth' | 'uniform' | 'form' | 'roster' | 'account'
//   action      verb string: 'login', 'approve', 'decline', 'issue', 'create',
//               'update', 'delete', 'graduate', 'role-change', …
//   description Human-readable sentence logged in the activity feed.
//   userId      Ignored: the database records the signed-in account (auth.uid()).
//   userFullName Display name of the actor.
//   userRole    (optional) role string of the actor.
//   targetId    (optional) ID of the affected record.
//   targetName  (optional) Display name of the affected entity (cadet name, etc).
//   category    (optional) Manual-log category tag.
//   notes       (optional) Extra freetext (manual log body).
//   timestamp   Set by the database.

import { supabase } from './supabase';

/**
 * @param {{
 *   type:        'manual'|'auth'|'uniform'|'form'|'roster'|'account',
 *   action:      string,
 *   description: string,
 *   userId?:     string,
 *   userFullName:string,
 *   userRole?:   string,
 *   targetId?:   string|null,
 *   targetName?: string|null,
 *   category?:   string|null,
 *   notes?:      string|null,
 * } | string} params  A plain string is logged as a manual note.
 */
export async function writeLog(params) {
  const p = typeof params === 'string' ? { type: 'manual', action: 'note', description: params } : (params || {});
  const {
    type,
    action,
    description,
    userFullName   = '',
    userRole       = '',
    targetId       = null,
    targetName     = null,
    category       = null,
    notes          = null,
  } = p;
  try {
    const { error } = await supabase.from('admin_log').insert({
      type,
      action,
      description,
      user_full_name: userFullName,
      user_role:      userRole,
      target_id:      targetId == null || targetId === '' ? null : String(targetId),
      target_name:    targetName,
      category,
      notes,
    });
    if (error) throw error;
  } catch (err) {
    console.warn('[writeLog] Failed to write log entry:', err);
  }
}
