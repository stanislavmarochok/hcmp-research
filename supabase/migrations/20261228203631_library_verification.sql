begin;

-- Add or remove reviewers in the SQL editor using their Auth user UUID.
-- insert into public.hcmp_verifiers (id) values ('<user-uuid>');
-- delete from public.hcmp_verifiers where id = '<user-uuid>';
create table public.hcmp_verifiers (
  id uuid primary key references auth.users on delete cascade
);
create table public.hcmp_verifications (
  item text not null,
  stage text not null,
  reviewer uuid references auth.users on delete set null,
  checked_at timestamptz not null default now(),
  primary key (item, stage)
);
alter table public.hcmp_verifiers enable row level security;
alter table public.hcmp_verifications enable row level security;
revoke all on public.hcmp_verifiers, public.hcmp_verifications from public, anon, authenticated;

create function public.hcmp_can_verify() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(auth.uid() = 'bd8cbb04-f247-4c3b-befd-315075d079f2', false)
    or exists (select from public.hcmp_verifiers where id = auth.uid())
$$;

-- Published catalog slugs carry a content revision. Uploaded UUIDs must pass
-- the same visibility checks as the original library records.
create function public.hcmp_review_visible(target text) returns boolean
language plpgsql stable set search_path = '' as $$
declare
  kind text := split_part(target, ':', 1);
  ident text := split_part(target, ':', 2);
begin
  if target ~ '^(key|message|symbol):[a-zA-Z0-9_-]{1,160}:[a-f0-9]{64}$' then return true; end if;
  if target is null or target !~ '^(key|message|symbol):[a-f0-9-]{36}$'
     or ident !~ '^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$' then return false; end if;
  if kind = 'symbol' then
    return exists (select from public.hcmp_symbols s where s.id = ident::uuid
      and public.hcmp_symbol_is_visible(s.owner_id, s.preview, s.samples));
  end if;
  return exists (select from public.hcmp_documents d where d.id = ident::uuid
    and d.kind = split_part(target, ':', 1) and public.hcmp_can_read(d));
end
$$;

-- One request per grid page. Do not expose reviewer identities.
create function public.hcmp_verification_status(targets text[]) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if cardinality(targets) > 250 then raise exception 'Too many items'; end if;
  return jsonb_build_object('canVerify', public.hcmp_can_verify(), 'items', coalesce((
    select jsonb_object_agg(item, checks) from (
      select item, jsonb_agg(stage order by stage) as checks
      from public.hcmp_verifications where item = any(targets)
      group by item having public.hcmp_review_visible(item)
    ) reviewed
  ), '{}'::jsonb));
end
$$;

create function public.hcmp_set_verification(target text, step text, checked boolean, expected timestamptz default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  kind text := split_part(target, ':', 1);
begin
  if not public.hcmp_can_verify() or not public.hcmp_review_visible(target) then
    raise exception 'Verification unavailable' using errcode = '42501';
  end if;
  if checked is null or step is null or not (
    (kind = 'symbol' and step in ('samples','geometry')) or
    (kind in ('key','message') and step in ('elements','classification','transcription','identification')) or
    (kind = 'key' and step in ('pairs','sections'))
  ) then raise exception 'Invalid verification stage'; end if;
  if kind <> 'symbol' and split_part(target, ':', 3) = '' then
    perform 1 from public.hcmp_documents d where d.id = split_part(target, ':', 2)::uuid
      and d.updated_at = expected and public.hcmp_can_read(d) for share;
    if not found then raise exception 'Document changed. Reload before reviewing.'; end if;
  end if;
  if checked then
    insert into public.hcmp_verifications(item, stage, reviewer) values (target, step, auth.uid())
      on conflict (item, stage) do nothing;
  else
    delete from public.hcmp_verifications where item = target and stage = step;
  end if;
  return public.hcmp_verification_status(array[target]);
end
$$;

-- A review covers the saved scan and annotations. Metadata edits keep it.
create function public.hcmp_reset_verification() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'hcmp_symbols' then
    delete from public.hcmp_verifications where item = 'symbol:' || old.id;
  elsif tg_op = 'DELETE' or (old.kind,old.image,old.annotations,old.plaintext)
          is distinct from (new.kind,new.image,new.annotations,new.plaintext) then
    delete from public.hcmp_verifications where item = old.kind || ':' || old.id;
  end if;
  return null;
end
$$;
create trigger hcmp_reset_document_verification after delete or update of kind,image,annotations,plaintext
on public.hcmp_documents for each row execute function public.hcmp_reset_verification();
create trigger hcmp_reset_symbol_verification after delete or update of samples,preview
on public.hcmp_symbols for each row execute function public.hcmp_reset_verification();

revoke all on function public.hcmp_can_verify(), public.hcmp_review_visible(text),
  public.hcmp_reset_verification(), public.hcmp_verification_status(text[]),
  public.hcmp_set_verification(text,text,boolean,timestamptz) from public, anon, authenticated;
grant execute on function public.hcmp_verification_status(text[]) to anon, authenticated;
grant execute on function public.hcmp_set_verification(text,text,boolean,timestamptz) to authenticated;
commit;
