-- A new JROTC program gets no District Army Instructor role.
begin;
do $$
declare s uuid; o uuid;
begin
  insert into public.schools (name, slug) values ('DAI Test HS', 'dai-test-hs') returning id into s;
  -- A new school gets its JROTC program on insert.
  select id into o from public.organizations where school_id = s and template = 'jrotc';
  if o is null then
    insert into public.organizations (school_id, template, name, slug) values (s, 'jrotc', 'JROTC', 'jrotc') returning id into o;
  end if;
  if exists (select 1 from public.organization_roles where organization_id = o and role = 'district_army_instructor') then
    raise exception 'DAI role was seeded for a school';
  end if;
  if not exists (select 1 from public.organization_roles where organization_id = o and role = 'senior_army_instructor') then
    raise exception 'SAI role missing';
  end if;
end $$;
rollback;
