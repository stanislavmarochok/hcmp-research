-- Tags saved by an owner follow the same visibility and moderation rules as the document.
alter table public.hcmp_documents add column tags text[] not null default '{}';

create or replace function public.hcmp_check_document_content() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'INSERT' or new.tags is distinct from old.tags then
    if coalesce(array_ndims(new.tags),1) <> 1 or exists (
      select 1 from unnest(new.tags) as t(label)
      where label is null or char_length(label) not between 1 and 64 or label !~ '[^[:space:]]'
    ) then
      raise exception 'HCMP_INVALID_TAG';
    end if;
    new.tags := array(select distinct lower(btrim(regexp_replace(label, '[[:space:]]+', ' ', 'g'))) as tag
                      from unnest(new.tags) as t(label) order by tag);
    if public.hcmp_prohibited_words(array_to_string(new.tags,' ')) then
      raise exception 'HCMP_PROHIBITED_TEXT';
    end if;
  end if;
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

create or replace function public.hcmp_document(doc_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id', d.id, 'kind', d.kind, 'title', d.title, 'archive', d.archive,
    'tags', d.tags, 'notes', d.notes, 'image', d.image, 'annotations', d.annotations, 'plaintext', d.plaintext,
    'visibility', d.visibility, 'owned', coalesce(d.owner_id = auth.uid(), false), 'updated_at', d.updated_at)
    || case when d.owner_id = auth.uid() then jsonb_build_object('shared_with', d.shared_with,
      'allow_private_matching', d.allow_private_matching, 'image_review', public.hcmp_review_state(d.owner_id,d.image)) else '{}' end
  from public.hcmp_documents d where d.id = doc_id and public.hcmp_can_read(d)
$$;

-- Keep the original list RPC available for older clients. Fetch only metadata.
create schema if not exists hcmp_private;
grant usage on schema hcmp_private to anon, authenticated;
create function hcmp_private.list_tagged_documents(before_ timestamptz, before_id uuid)
returns table(id uuid, kind text, title text, archive text, visibility text, owned boolean,
              updated_at timestamptz, tags text[])
language sql stable security definer set search_path = ''
as $$
  select d.id, d.kind, d.title, d.archive, d.visibility, coalesce(d.owner_id = auth.uid(), false),
         d.updated_at, d.tags
  from public.hcmp_documents d
  where public.hcmp_can_read(d)
    and (before_ is null or (d.updated_at, d.id) < (before_, before_id))
  order by d.updated_at desc, d.id desc limit 25
$$;
revoke all on function hcmp_private.list_tagged_documents(timestamptz,uuid) from public;
grant execute on function hcmp_private.list_tagged_documents(timestamptz,uuid) to anon, authenticated;

create function public.hcmp_list_documents_tagged(before_ timestamptz default null, before_id uuid default null)
returns table(id uuid, kind text, title text, archive text, visibility text, owned boolean,
              updated_at timestamptz, tags text[])
language sql stable security invoker set search_path = ''
as $$
  select * from hcmp_private.list_tagged_documents(before_, before_id)
$$;
revoke all on function public.hcmp_list_documents_tagged(timestamptz,uuid) from public;
grant execute on function public.hcmp_list_documents_tagged(timestamptz,uuid) to anon, authenticated;
