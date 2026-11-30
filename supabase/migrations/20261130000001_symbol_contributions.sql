begin;

create table public.hcmp_symbols (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  number bigint generated always as identity unique,
  code text generated always as ('HCMP-U' || number::text) stored,
  title text not null check (length(btrim(title)) between 1 and 120),
  description text not null default '' check (length(description) <= 1500),
  samples jsonb not null check (jsonb_typeof(samples) = 'array'),
  preview text not null check (
    length(preview) <= 65536 and preview ~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$'
  )
);

create function public.hcmp_validate_symbol() returns trigger
language plpgsql set search_path = ''
as $$
begin
  if jsonb_array_length(new.samples) not between 1 and 4 or exists (
    select 1 from jsonb_array_elements(new.samples) item
    where jsonb_typeof(item) != 'string' or length(item #>> '{}') > 1398140
      or (item #>> '{}') !~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$'
  ) then
    raise exception 'Invalid handwritten samples';
  end if;
  return new;
end
$$;

create trigger hcmp_validate_symbol before insert on public.hcmp_symbols
for each row execute function public.hcmp_validate_symbol();

revoke all on public.hcmp_symbols from public, anon, authenticated;
alter table public.hcmp_symbols enable row level security;
grant select (id, number, code, title, description, samples, preview) on public.hcmp_symbols to anon, authenticated;
grant insert (title, description, samples, preview) on public.hcmp_symbols to authenticated;
create policy hcmp_read_symbols on public.hcmp_symbols for select to anon, authenticated using (true);
create policy hcmp_add_symbols on public.hcmp_symbols for insert to authenticated with check (owner_id = (select auth.uid()));
revoke execute on function public.hcmp_validate_symbol() from public, anon, authenticated;

commit;
