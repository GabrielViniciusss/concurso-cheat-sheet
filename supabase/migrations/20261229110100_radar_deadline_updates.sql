-- Radar: a retificação, prorrogação or reabertura of registrations published in the Diário Oficial now updates the
-- deadline of the item already listed (decision 0018), keeping what changed; and an edital whose schedule is only in
-- an annex (not in the text INlabs ships) says so, with the registration site when the text gives one.
-- Only the server writes radar_items (grants of 20261226100000 unchanged): the new columns need no new grant.

alter table public.radar_items
  add column deadline_changes jsonb not null default '[]'::jsonb
    check (jsonb_typeof(deadline_changes) = 'array' and jsonb_array_length(deadline_changes) <= 20),
  add column deadline_in_annex boolean not null default false,
  add column registration_url text check (registration_url is null or (registration_url ~* '^https?://' and char_length(registration_url) <= 2000));

comment on column public.radar_items.deadline_changes is
  'Registration deadline changes read from later acts: [{actId, kind, publishedOn, opensBefore, opensAfter, closesBefore, closesAfter, url}]';
comment on column public.radar_items.deadline_in_annex is
  'The notice points to a schedule (annex) for the registration period that is not in the text the source ships';
comment on column public.radar_items.registration_url is
  'Registration site named in the notice, when there is one';
