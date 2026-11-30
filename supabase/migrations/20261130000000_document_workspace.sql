begin;

create table public.hcmp_profiles (
  id uuid primary key references auth.users on delete cascade,
  name text not null default '' check (length(name) <= 100),
  affiliation text not null default '' check (length(affiliation) <= 150)
);

create table public.hcmp_documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users on delete cascade,
  kind text not null check (kind in ('key', 'message')),
  title text not null check (length(btrim(title)) between 1 and 200),
  archive text not null default '' check (length(archive) <= 250),
  notes text not null default '' check (length(notes) <= 5000),
  image text not null check (
    length(image) <= 4194330 and image ~ '^data:image/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$'
  ),
  annotations jsonb not null default '[]' check (jsonb_typeof(annotations) = 'array'),
  plaintext text not null default '' check (length(plaintext) <= 50000 and (kind = 'message' or plaintext = '')),
  visibility text not null default 'private' check (visibility in ('public', 'private')),
  shared_with uuid[] not null default '{}' check (cardinality(shared_with) <= 50),
  allow_private_matching boolean not null default false,
  key_codes text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create index hcmp_document_owners on public.hcmp_documents(owner_id);
create index hcmp_document_codes on public.hcmp_documents using gin(key_codes);
create index hcmp_document_date on public.hcmp_documents(updated_at desc, id desc);
alter table public.hcmp_profiles enable row level security;
alter table public.hcmp_documents enable row level security;
revoke all on public.hcmp_profiles, public.hcmp_documents from public, anon, authenticated;
grant select, insert, update on public.hcmp_profiles, public.hcmp_documents to authenticated;
create policy hcmp_own_profile on public.hcmp_profiles for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy hcmp_own_documents on public.hcmp_documents for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

create function public.hcmp_values(element jsonb) returns setof text
language sql immutable set search_path = ''
as $$
  select btrim(regexp_replace(lower(v), '[[:space:]]+', ' ', 'g'))
  from jsonb_array_elements_text(case when coalesce(element->>'symbol', '') != ''
       then jsonb_build_array(element->>'symbol') else element->'variants' end) as values_(v)
$$;

create function public.hcmp_prepare_document() returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  node jsonb;
  parent_type text;
begin
  if jsonb_array_length(new.annotations) > 1500 or length(new.annotations::text) > 1500000 then
    raise exception 'Too many annotations';
  end if;
  if (select count(distinct a->>'id') from jsonb_array_elements(new.annotations) a) != jsonb_array_length(new.annotations) then
    raise exception 'Annotation IDs must be present and unique';
  end if;
  for node in select value from jsonb_array_elements(new.annotations)
  loop
    if coalesce(node->>'id', '') !~ '^[A-Za-z0-9_-]{1,64}$' or
       not coalesce(node->>'type' = 'element' or (new.kind = 'key' and node->>'type' in ('pair','section'))
        or (new.kind = 'message' and node->>'type' = 'line'), false) or
       exists (select 1 from unnest(array['x','y','w','h']) field where jsonb_typeof(node->field) is distinct from 'number') then
      raise exception 'Invalid annotation';
    end if;
    if (node->>'x')::numeric < 0 or (node->>'y')::numeric < 0 or (node->>'w')::numeric <= 0 or (node->>'h')::numeric <= 0
        or (node->>'x')::numeric + (node->>'w')::numeric > 1.000001
        or (node->>'y')::numeric + (node->>'h')::numeric > 1.000001 then
      raise exception 'Annotation outside image';
    end if;
    if node->>'type' = 'pair' and coalesce(node->>'orientation','') not in ('vertical','horizontal') then
      raise exception 'Missing pair orientation';
    end if;
    if coalesce(node->>'parent','') != '' then
      parent_type := case when node->>'type' = 'pair' then 'section'
        when node->>'type' = 'element' and new.kind = 'key' then 'pair'
        when node->>'type' = 'element' then 'line' end;
      if parent_type is null or not exists (select 1 from jsonb_array_elements(new.annotations) a
          where a->>'id' = node->>'parent' and a->>'type' = parent_type) then
        raise exception 'Invalid annotation parent';
      end if;
    end if;
    if node->>'type' = 'element' then
      if jsonb_typeof(node->'variants') is distinct from 'array' then raise exception 'Invalid transcription'; end if;
      if jsonb_array_length(node->'variants') > 12 or length(coalesce(node->>'symbol','')) > 64
         or exists (select 1 from jsonb_array_elements(node->'variants') v
            where jsonb_typeof(v) != 'string' or length(v#>>'{}') > 200 or btrim(v#>>'{}') = '')
         or (jsonb_array_length(node->'variants') = 0) = (btrim(coalesce(node->>'symbol','')) = '') then
        raise exception 'Provide transcriptions or one symbol code per element';
      end if;
    end if;
  end loop;
  new.shared_with := array(select distinct account_id from unnest(new.shared_with) account_id where account_id is not null);
  new.key_codes := '{}';
  if new.kind = 'key' then
    new.key_codes := array(
      with boxes as (select a.node, a.n from jsonb_array_elements(new.annotations) with ordinality a(node,n)),
      ranked as (
        select e.node, row_number() over (partition by e.node->>'parent' order by
          (e.node->>(case when p.node->>'orientation' = 'vertical' then 'y' else 'x' end))::numeric,
          (e.node->>(case when p.node->>'orientation' = 'vertical' then 'x' else 'y' end))::numeric, e.n) as position
        from boxes e join boxes p on p.node->>'id' = e.node->>'parent'
        where e.node->>'type' = 'element' and p.node->>'type' = 'pair'
      )
      select distinct code from ranked cross join lateral public.hcmp_values(ranked.node) code where position > 1
    );
  end if;
  new.updated_at := clock_timestamp();
  return new;
end
$$;

create trigger hcmp_prepare_document before insert or update on public.hcmp_documents
for each row execute function public.hcmp_prepare_document();

create function public.hcmp_can_read(doc public.hcmp_documents) returns boolean
language sql stable set search_path = ''
as $$
  select doc.visibility = 'public' or coalesce(doc.owner_id = auth.uid(), false)
    or coalesce(auth.uid() = any(doc.shared_with), false)
$$;

create function public.hcmp_list_documents(before_ timestamptz default null, before_id uuid default null)
returns table(id uuid, kind text, title text, archive text, visibility text, owned boolean, updated_at timestamptz)
language sql stable security definer set search_path = ''
as $$
  select d.id, d.kind, d.title, d.archive, d.visibility, coalesce(d.owner_id = auth.uid(), false), d.updated_at
  from public.hcmp_documents d
  where public.hcmp_can_read(d) and (before_ is null or (d.updated_at, d.id) < (before_, before_id))
  order by d.updated_at desc, d.id desc limit 25
$$;

create function public.hcmp_document(doc_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', d.id, 'kind', d.kind, 'title', d.title, 'archive', d.archive,
    'notes', d.notes, 'image', d.image, 'annotations', d.annotations, 'plaintext', d.plaintext,
    'visibility', d.visibility, 'owned', coalesce(d.owner_id = auth.uid(), false), 'updated_at', d.updated_at)
    || case when d.owner_id = auth.uid() then jsonb_build_object('shared_with', d.shared_with,
      'allow_private_matching', d.allow_private_matching) else '{}' end
  from public.hcmp_documents d where d.id = doc_id and public.hcmp_can_read(d)
$$;

create function public.hcmp_find_keys(message_id uuid)
returns table(id uuid, title text, score numeric, contact text)
language sql stable security definer set search_path = ''
as $$
  with elements as materialized (
    select array(select v from public.hcmp_values(a.node) v) as codes
    from public.hcmp_documents d cross join lateral jsonb_array_elements(d.annotations) a(node)
    where d.id = message_id and d.kind = 'message' and d.owner_id = auth.uid()
      and a.node->>'type' = 'element'
  ), candidate_codes as (
    select coalesce(array_agg(distinct c), '{}') as codes from elements, unnest(elements.codes) c
  ), scored as (
    select d.id, d.title, public.hcmp_can_read(d) as readable, u.email as contact,
      100.0 * (select count(*) from elements e where d.key_codes && e.codes)
        / nullif((select count(*) from elements),0) as score
    from public.hcmp_documents d join auth.users u on u.id = d.owner_id
    cross join candidate_codes c
    where d.kind = 'key' and d.key_codes && c.codes
      and (public.hcmp_can_read(d) or (d.allow_private_matching and u.email is not null))
  )
  select case when s.readable then s.id end, s.title, case when s.readable then round(s.score,2) end,
    case when not s.readable then s.contact end
  from scored s where s.score > 90 order by s.score desc, s.title limit 20
$$;

revoke execute on function public.hcmp_values(jsonb), public.hcmp_prepare_document(),
  public.hcmp_can_read(public.hcmp_documents), public.hcmp_list_documents(timestamptz, uuid),
  public.hcmp_document(uuid), public.hcmp_find_keys(uuid) from public, anon, authenticated;
grant execute on function public.hcmp_list_documents(timestamptz, uuid), public.hcmp_document(uuid) to anon, authenticated;
grant execute on function public.hcmp_find_keys(uuid) to authenticated;

commit;
