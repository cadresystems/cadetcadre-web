// POST /api/admin-update-account
//
// Account actions that need the Supabase secret key: changing someone's login
// email, password-reset emails, suspending, removing two-step verification,
// deleting, and staff edits/approvals. Ported from the PBHS Vercel function
// (Firebase Identity Toolkit + Firestore REST) to Supabase Auth admin + the
// profiles table.
//
// Body: { type, targetUid, ...type-specific fields }. Acting on your own
// account is always allowed; acting on someone else's needs the role
// permission for that action (permissionForAction / canManageAccount), the
// same school, and a target below your own level (unless the target is still
// pending approval). See docs/SCHOOL_SETUP.md.

import { requireUser, hasPerm } from '../lib/auth.js';
import { adminClient } from '../lib/supabase.js';
import { appUrl, json, readJson } from '../lib/http.js';
import { checkRateLimit } from '../lib/rateLimit.js';
import { sendEmail } from '../lib/email.js';
import { erasePerson, replayErasures } from '../lib/erase.js';

// Mirrors src/constants.js ROLE_HIERARCHY and the public.roles table.
const ROLE_HIERARCHY = {
  district_army_instructor: 105, senior_army_instructor: 100, army_instructor: 95,
  battalion_commander: 90, battalion_xo: 85, battalion_csm: 85, sergeant_major: 80,
  s1_adjutant: 70, s2_intelligence: 70, s3_operations: 70, s4_logistics: 70,
  s5_public_affairs: 70, s6_technology: 70, s7_special_projects: 70,
  company_commander: 55, company_xo: 50, company_1sg: 45, company_master_sergeant: 45,
  company_s1_assistant: 35, company_s2_assistant: 35, company_s3_assistant: 35,
  company_s4_assistant: 35, company_s5_assistant: 35, company_s6_assistant: 35, company_s7_assistant: 35,
  platoon_leader: 25, platoon_sergeant: 20,
  squad_leader: 15, squad_leader_assistant: 12,
  squad_member: 5, cadet: 1,
};

// Which role permission each account action needs (organization_roles).
// update-user-fields also needs Assign roles to change the role and Approve
// new members when it approves a pending account (saving approves).
export function permissionsForAction(type, { roleChange = false, targetApproved = true } = {}) {
  switch (type) {
    case 'suspend-account':
      return ['remove_members'];
    case 'delete-account':
      // Denying a sign-up deletes it: that's part of approving members.
      return targetApproved === false ? ['approve_members'] : ['remove_members'];
    case 'create-account':
    case 'welcome-notification':
      return ['approve_members'];
    case 'update-user-fields':
      return ['edit_members',
        ...(roleChange ? ['assign_roles'] : []),
        ...(targetApproved === false ? ['approve_members'] : [])];
    case 'reset-password':
    case 'reset-mfa':
    case 'update-email':
      return ['edit_members'];
    default:
      return [];
  }
}

const PERM_LABELS = {
  remove_members: 'Remove or suspend members',
  approve_members: 'Approve new members',
  edit_members: 'Edit member records',
  assign_roles: 'Assign roles and ranks',
};

// Same rank rule as PBHS: a pending (unapproved) target waives it, since
// staff are vetting an application, not overriding an active senior account.
export function canManageAccount({ perms, level }, targetRole, targetApproved, needed) {
  const missing = (needed || []).filter((k) => !hasPerm(perms, k));
  if (missing.length) {
    return { allowed: false, reason: `Your role needs the "${PERM_LABELS[missing[0]] || missing[0]}" permission for this.` };
  }
  if (targetApproved !== false && (ROLE_HIERARCHY[targetRole] || 0) >= (level || 0)) {
    return { allowed: false, reason: 'You can only manage accounts for personnel below your own rank.' };
  }
  return { allowed: true };
}

// update-user-fields: form field -> profiles column. Anything else the form
// sends that is safe to store goes in profiles.extra (EXTRA_FIELDS).
const COLUMN_FIELDS = {
  fullName: 'full_name', company: 'company', platoon: 'platoon', squad: 'squad', rank: 'rank',
  position: 'position', letLevel: 'let_level', secondaryCompany: 'secondary_company', role: 'role',
};
const EXTRA_FIELDS = ['gender', 'status'];

const FOREVER = '876000h'; // ~100 years: Supabase's way to disable a login

const p = (text) => `<p style="margin:0 0 16px; font-size:14px; line-height:1.6; color:#475569;">${text}</p>`;
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Actions that hand over or shut off someone's login.
const TAKEOVER_ACTIONS = new Set(['update-email', 'reset-mfa', 'suspend-account', 'delete-account']);

// Does this account hold access beyond its school role (CadetCadre admin,
// district or brigade staff, school admin)? Their JROTC role says nothing
// about that: a CadetCadre admin can be a cadet at their own school. The rank
// rule alone would let that school's staff take the whole account over.
export async function hasOutsideAccess(admin, userId) {
  const found = await Promise.all(['platform_admins', 'network_members', 'district_members', 'school_admins'].map(async (table) => {
    const { data, error } = await admin.from(table).select('user_id').eq('user_id', userId).limit(1);
    if (error) throw new Error(error.message);
    return (data || []).length > 0;
  }));
  return found.some(Boolean);
}

export default async function adminUpdateAccount(request, env) {
  if (request.method !== 'POST') return json({ error: 'Method not allowed' }, 405, { Allow: 'POST' });

  try {
    const { user, profile: caller } = await requireUser(request, env, { withPermissions: true, allowNoProfile: true });
    const body = await readJson(request);
    const { type = 'update-email', targetUid, newEmail, suspend } = body || {};
    if (!targetUid) return json({ error: 'targetUid is required' }, 400);
    if (type === 'update-email' && !newEmail) return json({ error: 'newEmail is required' }, 400);
    if (type === 'suspend-account' && typeof suspend !== 'boolean') {
      return json({ error: 'suspend (true/false) is required' }, 400);
    }

    const general = await checkRateLimit(env, `account:${user.id}`, 30, 60);
    if (!general.allowed) return json({ error: 'Too many requests. Slow down and try again shortly.' }, 429);
    if (type === 'reset-password') {
      const reset = await checkRateLimit(env, `reset-password:${user.id}`, 3, 300);
      if (!reset.allowed) return json({ error: 'Too many reset requests. Try again in a few minutes.' }, 429);
    }

    const admin = adminClient(env);
    const isSelf = targetUid === user.id;

    const { data: platformRow } = await admin.from('platform_admins').select('user_id').eq('user_id', user.id).maybeSingle();
    const isPlatformAdmin = !!platformRow;
    // CadetCadre admins may have no school profile. They can act on other
    // people's accounts and repeat erasures, nothing on "their own".
    if (!caller && !(isPlatformAdmin && (!isSelf || type === 'replay-erasures'))) return json({ error: 'User not found' }, 403);

    let target = caller;
    if (!isSelf) {
      const { data, error } = await admin.from('profiles').select('*').eq('user_id', targetUid).maybeSingle();
      if (error) throw error;
      if (!data) return json({ error: 'Account not found' }, 404);
      target = data;
      if (!isPlatformAdmin) {
        if (!caller || caller.school_id !== target.school_id || !caller.approved || caller.suspended) {
          return json({ error: 'You can only manage accounts in your own unit.' }, 403);
        }
        const roleChange = type === 'update-user-fields' && !!body.updateFields?.role && body.updateFields.role !== target.role;
        const needed = permissionsForAction(type, { roleChange, targetApproved: target.approved });
        const decision = canManageAccount(caller, target.role, target.approved, needed);
        if (!decision.allowed) return json({ error: decision.reason }, 403);
        if (TAKEOVER_ACTIONS.has(type) && await hasOutsideAccess(admin, targetUid)) {
          return json({ error: 'This person also has a district, school admin or CadetCadre role, so only a CadetCadre admin can change their login. Contact CadetCadre support.' }, 403);
        }
      }
    } else if (type === 'update-email') {
      // Your own address has to be proven: Supabase emails a link to the old
      // and the new one (src/pages/MyProfile.jsx). Setting it here would mark
      // any address as confirmed, including one that belongs to someone else.
      return json({ error: 'Change your own email from My Profile. We send a link to confirm the new address.' }, 400);
    }
    const schoolId = target?.school_id || caller?.school_id || null;
    const mail = (to, subject, html) => sendEmail(env, { to, subject, html, schoolId });
    const portalUrl = `${appUrl(env, request)}/admin`;

    // ── Flows that no longer need the server ─────────────────────────────────
    // Supabase confirms the email before the first sign-in, and the sign-up
    // trigger creates the profile, so these PBHS steps are now no-ops.
    if (type === 'complete-signup' || type === 'send-verify-email' || type === 'force-verify-email') {
      return json({ success: true });
    }

    if (type === 'notify-uniform-issued') {
      if (!isPlatformAdmin && !(hasPerm(caller?.perms, 'manage_supply') && (caller?.level || 0) >= 70)) {
        return json({ error: 'Your role needs the "Manage uniforms and supply requests" permission for this.' }, 403);
      }
      const { toEmail, cadetName, item, detail } = body;
      if (!toEmail || !cadetName || !item) return json({ error: 'toEmail, cadetName, and item are required' }, 400);
      // Only to an account at this school, so this can't mail strangers.
      const { data: member, error: mErr } = await admin.from('profiles').select('user_id')
        .eq('school_id', schoolId).eq('approved', true)
        .ilike('email', String(toEmail).trim().replace(/[\\%_]/g, '\\$&')).limit(1);
      if (mErr) throw new Error(mErr.message);
      if (!member?.length) return json({ error: 'That email does not belong to an account at your school.' }, 403);
      await mail(toEmail, 'Uniform Request Fulfilled',
        p(`Your request to issue <strong>${esc(item)}${detail ? ` (${esc(detail)})` : ''}</strong> to <strong>${esc(cadetName)}</strong> has been marked as issued by S-4.`)
        + p(`Questions about this issuance? Contact your battalion's S-4.`));
      return json({ success: true });
    }

    if (type === 'welcome-notification') {
      if (!target.email) throw new Error('Could not resolve that account\'s email address');
      await admin.from('profiles')
        .update({ extra: { ...(target.extra || {}), onboardingComplete: false } })
        .eq('user_id', targetUid);
      // The approval already went through; a failed email must not show the
      // instructor an error for it.
      try {
        await mail(target.email, 'Your CadetCadre account is approved',
          p('Your unit\'s CadetCadre account has been approved and your rank and position have been assigned.')
          + p(`Sign in at <a href="${portalUrl}">${portalUrl}</a> and you'll be walked through a quick setup: accepting the terms and securing your account with an authenticator app.`));
      } catch (e) {
        console.error('welcome email failed', e);
        return json({ success: true, emailed: false });
      }
      return json({ success: true });
    }

    if (type === 'mfa-enrolled') {
      try {
        await mail(user.email, 'Two-Step Verification Enabled',
          p('Two-step verification is now active on your CadetCadre account. Every sign-in now needs your password <em>and</em> a code: texted to your phone or shown in your authenticator app.')
          + p('If you didn\'t do this yourself, contact your battalion\'s S1 immediately.'));
      } catch (e) { console.error('mfa-enrolled email failed', e); }
      return json({ success: true });
    }

    if (type === 'reset-password') {
      const targetEmail = isSelf ? user.email : target.email;
      if (!targetEmail) throw new Error('Could not resolve that account\'s email address');
      const redirectTo = `${appUrl(env, request)}/admin/set-password`;
      const { data, error } = await admin.auth.admin.generateLink({
        type: 'recovery', email: targetEmail, options: { redirectTo },
      });
      if (error) throw error;
      await mail(targetEmail, 'Reset Your Password',
        p('Click the link below to set a new password for your Command Portal account. It works once and expires soon.')
        + p(`<a href="${data.properties.action_link}">Reset password</a>`)
        + p('If you didn\'t ask for this, you can ignore this email. Your password stays the same.'));
      return json({ success: true, email: targetEmail });
    }

    if (type === 'suspend-account') {
      const { error } = await admin.auth.admin.updateUserById(targetUid, { ban_duration: suspend ? FOREVER : 'none' });
      if (error) throw error;
      const { error: pErr } = await admin.from('profiles').update({ suspended: suspend }).eq('user_id', targetUid);
      if (pErr) throw new Error('Sign-in was changed, but updating the profile failed');
      return json({ success: true, suspended: suspend });
    }

    if (type === 'update-user-fields') {
      const updateFields = body.updateFields || {};
      const callerLevel = isPlatformAdmin ? 1000 : (caller?.level || 0);
      const newRole = updateFields.role;
      if (newRole && newRole !== target.role) {
        if (!ROLE_HIERARCHY[newRole]) return json({ error: 'Invalid role.' }, 400);
        if (ROLE_HIERARCHY[newRole] >= callerLevel) {
          return json({ error: 'Cannot assign a role at or above your own permission level.' }, 403);
        }
      }
      if (isSelf && !isPlatformAdmin) {
        // Self-edits go through the client and the profiles_guard trigger.
        return json({ error: 'Use My Profile to edit your own account.' }, 403);
      }
      const row = {};
      for (const [field, col] of Object.entries(COLUMN_FIELDS)) {
        if (!(field in updateFields)) continue;
        const v = updateFields[field];
        row[col] = v === null || v === undefined || v === '' ? null : String(v);
      }
      if (row.role === null) delete row.role; // role is required
      const extra = { ...(target.extra || {}) };
      for (const field of EXTRA_FIELDS) {
        if (field in updateFields) extra[field] = updateFields[field] || null;
      }
      row.extra = extra;
      row.approved = true; // staff saving someone else's account approves it
      if (target.approved === false && target.linked_user_id === user.id) {
        return json({ error: 'You cannot approve an account linked to yourself.' }, 403);
      }
      const { error } = await admin.from('profiles').update(row).eq('user_id', targetUid);
      if (error) throw error;
      return json({ success: true });
    }

    // Staff add a new account (replaces PBHS's manual /users docs). Creates the
    // login, sends Supabase's invite email so the cadet sets a password, and
    // makes an approved profile in the caller's school.
    if (type === 'create-account') {
      if (!isSelf) return json({ error: 'targetUid must be your own id for create-account' }, 400);
      if (!isPlatformAdmin && !(caller?.approved && hasPerm(caller.perms, 'approve_members'))) {
        return json({ error: 'Your role needs the "Approve new members" permission to add accounts.' }, 403);
      }
      const f = body.profile || {};
      const email = String(f.email || '').trim().toLowerCase();
      if (!email) return json({ error: 'An email address is required to create a login.' }, 400);
      const role = f.role || 'cadet';
      if (!ROLE_HIERARCHY[role]) return json({ error: 'Invalid role.' }, 400);
      if (!isPlatformAdmin && ROLE_HIERARCHY[role] >= (caller.level || 0)) {
        return json({ error: 'Cannot assign a role at or above your own permission level.' }, 403);
      }
      const redirectTo = `${appUrl(env, request)}/admin/set-password`;
      const { data: invited, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo });
      if (error) throw error;
      const newId = invited.user.id;
      const str = (v) => (v === undefined || v === null || v === '' ? null : String(v));
      const { error: pErr } = await admin.from('profiles').insert({
        user_id: newId,
        school_id: caller.school_id,
        email,
        full_name: String(f.fullName || '').trim().toUpperCase(),
        role,
        approved: true,
        company: str(f.company),
        secondary_company: str(f.secondaryCompany),
        platoon: str(f.platoon),
        squad: str(f.squad),
        rank: str(f.rank),
        position: str(f.position),
        let_level: str(f.letLevel),
        extra: { gender: f.gender || null, status: f.status || 'Active', createdBy: user.id, onboardingComplete: false },
      });
      if (pErr) {
        await admin.auth.admin.deleteUser(newId).catch(() => {});
        throw pErr;
      }
      return json({ success: true, uid: newId });
    }

    if (type === 'reset-mfa') {
      const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: targetUid });
      if (error) throw error;
      for (const factor of data.factors || []) {
        const { error: dErr } = await admin.auth.admin.mfa.deleteFactor({ userId: targetUid, id: factor.id });
        if (dErr) throw dErr;
      }
      return json({ success: true });
    }

    if (type === 'delete-account') {
      // The school's own records (roster, attendance, awards...) stay unless
      // eraseRecords is set. Nobody may wipe the school's records about
      // themselves; for others the permission check above already passed.
      const records = body.eraseRecords === true;
      if (records && isSelf && !isPlatformAdmin) {
        return json({ error: 'Ask your instructors to delete your school records.' }, 403);
      }
      const { data: open } = await admin.from('deletion_requests').select('id')
        .eq('user_id', targetUid).is('completed_at', null).maybeSingle();
      const targetEmail = isSelf ? user.email : target.email;
      const result = await erasePerson(env, { userId: targetUid, records, by: user.id });
      // Tell the person it's done, if they are the one who asked.
      let emailed = false;
      if (open && targetEmail) {
        try {
          await mail(targetEmail, 'Your account has been deleted',
            p('You asked us to delete your CadetCadre account. It is done: your login, profile, contact details, photo and private files are gone.')
            + p(records ? 'Your school\'s records about you were deleted too.'
              : 'Your school keeps its own records, such as attendance and awards, without your login. To have those removed, ask your school.')
            + p('Backup copies are overwritten on their normal schedule. This is the last email you\'ll get about this account.'));
          emailed = true;
        } catch (e) { console.error('deletion email failed', e); }
      }
      return json({ success: true, nameShared: result.nameShared, filesPending: result.filesPending, emailed });
    }

    // CadetCadre admins, after restoring a database backup: erase again
    // everyone who was deleted since that backup.
    if (type === 'replay-erasures') {
      if (!isPlatformAdmin) return json({ error: 'Only CadetCadre admins can do this.' }, 403);
      return json({ success: true, ...(await replayErasures(env, user.id)) });
    }

    if (type === 'update-email') {
      const oldEmail = isSelf ? user.email : target.email;
      const email = String(newEmail).trim().toLowerCase();
      const { error } = await admin.auth.admin.updateUserById(targetUid, { email, email_confirm: true });
      if (error) throw error;
      const { error: pErr } = await admin.from('profiles').update({ email }).eq('user_id', targetUid);
      if (pErr) throw new Error('Login email updated, but updating the profile failed');
      try {
        await mail(email, 'Login Email Updated',
          p(`Your Command Portal account now signs in with <strong>${esc(email)}</strong>.`)
          + p('If you didn\'t expect this, contact your battalion\'s S1 immediately.'));
        if (oldEmail && oldEmail !== email) {
          await mail(oldEmail, 'Login Email Changed',
            p(`The Command Portal account that used <strong>${esc(oldEmail)}</strong> now signs in with <strong>${esc(email)}</strong>. This inbox will no longer get account emails.`)
            + p('If you didn\'t make or expect this change, contact your battalion\'s S1 immediately.'));
        }
      } catch (e) { console.error('email-change notification failed', e); }
      return json({ success: true, oldEmail, newEmail: email });
    }

    return json({ error: `Unknown type: ${type}` }, 400);
  } catch (err) {
    if (err instanceof Response) return err;
    console.error('admin-update-account failed:', err);
    return json({ error: err.message || 'Unexpected server error' }, 500);
  }
}
