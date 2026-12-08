-- "Keep me updated" on the contact and early-access forms (cadetcadre.com
-- /contact, clubcadre.com, cadresystems.org). Unticked by default. It only
-- records consent: nothing sends marketing email yet. updates_product says
-- which product the person asked to hear about.
alter table public.contact_messages
  add column updates_opt_in  boolean not null default false,
  add column updates_product text check (updates_product in ('cadetcadre', 'clubcadre', 'cadresystems')),
  add constraint contact_messages_updates_product check (not updates_opt_in or updates_product is not null);
