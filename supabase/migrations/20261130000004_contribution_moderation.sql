begin;

create table public.hcmp_image_reviews (
  owner_id uuid not null references auth.users(id) on delete cascade,
  digest text not null check (digest ~ '^[0-9a-f]{64}$'),
  approved boolean not null,
  reviewed_at timestamptz not null default now(),
  primary key(owner_id,digest)
);
alter table public.hcmp_image_reviews enable row level security;
revoke all on public.hcmp_image_reviews from public, anon, authenticated;
grant select,insert,update on public.hcmp_image_reviews to service_role;

create table public.hcmp_moderators (id uuid primary key references auth.users(id) on delete cascade);
alter table public.hcmp_moderators enable row level security;
revoke all on public.hcmp_moderators from public, anon, authenticated;

create function public.hcmp_prohibited_words(input text)
returns boolean language sql immutable set search_path = ''
as $$
  select exists (
    select from regexp_split_to_table(lower(normalize(input, NFKC)), '[^[:alpha:]]+') token
    where token ~ '^(fuck(s|ed|er|ers|ing)?|motherfucker(s)?|shit(s|ty|ting)?|cunt(s)?|kurva|kurvy|kokot(a|i|om)?|piča|píča|piče|jebat|jebať|jebe|jebo|hovno|hovná|бля(дь|ть)?|сука|пизд[а-яё]*|хуй|хуя|хуем|хуёв[а-яё]*|ебать|ёбан[а-яё]*|ебан[а-яё]*)$'
  )
$$;

create function public.hcmp_image_approved(account uuid, image text)
returns boolean language sql stable set search_path = ''
as $$
  select exists (select 1 from public.hcmp_image_reviews r where r.owner_id = account and r.approved
    and r.digest = encode(sha256(convert_to(image,'UTF8')),'hex'))
$$;

create function public.hcmp_check_document_content() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or (new.title,new.archive,new.notes,new.plaintext,new.annotations,new.visibility,new.shared_with)
      is distinct from (old.title,old.archive,old.notes,old.plaintext,old.annotations,old.visibility,old.shared_with) then
    if public.hcmp_prohibited_words(concat_ws(' ',new.title,new.archive,new.notes,new.plaintext))
      or exists (select 1 from jsonb_array_elements(new.annotations) a(node)
        cross join lateral jsonb_array_elements_text(coalesce(a.node->'variants','[]')) v
        where public.hcmp_prohibited_words(v))
      or exists (select 1 from jsonb_array_elements(new.annotations) a(node)
        where public.hcmp_prohibited_words(concat_ws(' ',a.node->>'caption',a.node->>'symbol'))) then
      raise exception 'HCMP_PROHIBITED_TEXT';
    end if;
  end if;
  return new;
end
$$;

create function public.hcmp_check_symbol_content() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if public.hcmp_prohibited_words(concat_ws(' ',new.title,new.description)) then
    raise exception 'HCMP_PROHIBITED_TEXT';
  end if;
  return new;
end
$$;

create trigger hcmp_review_document before insert or update on public.hcmp_documents
for each row execute function public.hcmp_check_document_content();
create trigger hcmp_review_symbol before insert on public.hcmp_symbols
for each row execute function public.hcmp_check_symbol_content();

create or replace function public.hcmp_can_read(doc public.hcmp_documents) returns boolean
language sql stable set search_path = ''
as $$
  select coalesce(doc.owner_id = auth.uid(), false)
    or ((doc.visibility = 'public' or coalesce(auth.uid() = any(doc.shared_with), false))
        and public.hcmp_image_approved(doc.owner_id,doc.image))
$$;

create function public.hcmp_review_state(account uuid, image text)
returns text language sql stable set search_path = ''
as $$
  select coalesce((select case when r.approved then 'approved' else 'rejected' end
    from public.hcmp_image_reviews r where r.owner_id=account
      and r.digest=encode(sha256(convert_to(image,'UTF8')),'hex')), 'pending')
$$;

create or replace function public.hcmp_document(doc_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', d.id, 'kind', d.kind, 'title', d.title, 'archive', d.archive,
    'notes', d.notes, 'image', d.image, 'annotations', d.annotations, 'plaintext', d.plaintext,
    'visibility', d.visibility, 'owned', coalesce(d.owner_id = auth.uid(), false), 'updated_at', d.updated_at)
    || case when d.owner_id = auth.uid() then jsonb_build_object('shared_with', d.shared_with,
      'allow_private_matching', d.allow_private_matching, 'image_review', public.hcmp_review_state(d.owner_id,d.image)) else '{}' end
  from public.hcmp_documents d where d.id = doc_id and public.hcmp_can_read(d)
$$;

create function public.hcmp_symbol_is_visible(account uuid, thumbnail text, samples jsonb)
returns boolean language sql stable security definer set search_path = ''
as $$
  select coalesce(account = auth.uid(), false) or (
    public.hcmp_image_approved(account,thumbnail)
    and not exists(select 1 from jsonb_array_elements_text(samples) s where not public.hcmp_image_approved(account,s))
  )
$$;
drop policy hcmp_read_symbols on public.hcmp_symbols;
create policy hcmp_read_symbols on public.hcmp_symbols for select to anon,authenticated
  using (public.hcmp_symbol_is_visible(owner_id,preview,samples));

create function public.hcmp_symbol_review_status(item uuid)
returns text language sql stable security definer set search_path = ''
as $$
  select case when bool_or(t.status='rejected') then 'rejected'
    when bool_or(t.status='pending') then 'pending' else 'approved' end
  from public.hcmp_symbols s cross join lateral (
    select public.hcmp_review_state(s.owner_id,image) as status
    from jsonb_array_elements_text(s.samples || jsonb_build_array(s.preview)) image
  ) t where s.id=item and s.owner_id=auth.uid()
  having count(*) > 0
$$;

create function public.hcmp_is_moderator()
returns boolean language sql stable security definer set search_path = ''
as $$ select exists (select 1 from public.hcmp_moderators m where m.id = auth.uid()) $$;

create function public.hcmp_image_review_queue()
returns table(source text,id uuid,title text,images jsonb)
language sql stable security definer set search_path = ''
as $$
  select d.source,d.id,d.title,d.images from (
    select 'document' as source,k.id,k.title,jsonb_build_array(k.image) as images
    from public.hcmp_documents k where (k.visibility='public' or cardinality(k.shared_with)>0)
      and public.hcmp_review_state(k.owner_id,k.image)='pending'
    union all
    select 'symbol',s.id,s.title,s.samples || jsonb_build_array(s.preview)
    from public.hcmp_symbols s where exists (
      select 1 from jsonb_array_elements_text(s.samples || jsonb_build_array(s.preview)) data
      where public.hcmp_review_state(s.owner_id,data)='pending'
    )
  ) d where public.hcmp_is_moderator() limit 3
$$;

create function public.hcmp_set_image_review(source text, item uuid, shown_digests text[], accept boolean)
returns void language plpgsql security definer set search_path = ''
as $$
declare
  item_owner uuid;
  image_set jsonb;
  current_digests text[];
begin
  if not public.hcmp_is_moderator() then raise exception 'Not a moderator' using errcode='42501'; end if;
  if source='document' then
    select d.owner_id,jsonb_build_array(d.image) into item_owner,image_set from public.hcmp_documents d
    where d.id=item and (d.visibility='public' or cardinality(d.shared_with)>0) for update;
  elsif source='symbol' then
    select s.owner_id,s.samples || jsonb_build_array(s.preview) into item_owner,image_set from public.hcmp_symbols s
    where s.id=item for update;
  end if;
  select array_agg(encode(sha256(convert_to(data,'UTF8')),'hex') order by n)
    into current_digests from jsonb_array_elements_text(image_set) with ordinality a(data,n);
  if item_owner is null or current_digests is distinct from shown_digests then raise exception 'The upload changed during review'; end if;
  insert into public.hcmp_image_reviews(owner_id,digest,approved)
    select item_owner,value,accept from unnest(current_digests) value group by value
    on conflict(owner_id,digest) do update set approved=excluded.approved,reviewed_at=now();
end
$$;

revoke execute on function public.hcmp_prohibited_words(text), public.hcmp_image_approved(uuid,text),
  public.hcmp_review_state(uuid,text), public.hcmp_symbol_is_visible(uuid,text,jsonb), public.hcmp_symbol_review_status(uuid), public.hcmp_is_moderator(),
  public.hcmp_image_review_queue(), public.hcmp_set_image_review(text,uuid,text[],boolean),
  public.hcmp_check_document_content(), public.hcmp_check_symbol_content() from public, anon, authenticated;
grant execute on function public.hcmp_symbol_is_visible(uuid,text,jsonb) to anon,authenticated;
grant execute on function public.hcmp_symbol_review_status(uuid) to anon,authenticated;
grant execute on function public.hcmp_is_moderator(), public.hcmp_image_review_queue(),
  public.hcmp_set_image_review(text,uuid,text[],boolean) to authenticated;

commit;
