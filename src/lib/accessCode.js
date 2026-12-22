// src/lib/accessCode.js
//
// After the unit's sign-up access code changes (Personnel Hub, Accounts or
// Unit Settings): a security entry in the activity log and a push to staff.

import { writeLog } from './writeLog';

export function announceCodeChange({ user, userData, role }) {
  const name = userData?.fullName || 'an admin';
  // Security-flagged log entry, visible in Admin Log under Security
  writeLog({
    type: 'account',
    action: 'access_code_changed',
    description: `⚑ Battalion signup access code was changed by ${name}.`,
    userId: user?.uid || '',
    userFullName: userData?.fullName || 'admin',
    userRole: role || '',
    category: 'security',
  });

  // Push notification to all staff (70+), non-blocking
  user?.getIdToken?.().then(idToken => {
    fetch('/api/send-push', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        idToken,
        title: '🔐 Security Alert',
        body: `Battalion access code was changed by ${name}. Update your records.`,
      }),
    }).catch(() => { /* push failure is non-fatal */ });
  }).catch(() => { /* token error is non-fatal */ });
}
