// The database's answer when an account that can see other people's
// information hasn't set up two-step verification yet: every request is
// refused with this message until it has
// (supabase/migrations/20261221030000_two_step_for_data_access.sql).
// useAuth turns it into twoStepLocked, and App shows only the setup page.
export const TWO_STEP_SETUP_REQUIRED = 'Two-step verification setup required';

export const isTwoStepSetupError = (error) =>
  !!error && (error.message || '').includes(TWO_STEP_SETUP_REQUIRED);
