begin;

create table public.hcmp_saved_matching (
  user_id uuid not null references auth.users on delete cascade,
  source_id uuid not null references public.hcmp_documents on delete cascade,
  annotation_digest text not null,
  saved_at timestamptz not null default clock_timestamp(),
  results jsonb not null,
  primary key (user_id, source_id)
);
alter table public.hcmp_saved_matching enable row level security;
revoke all on public.hcmp_saved_matching from public, anon, authenticated;

create function public.hcmp_matching_source(document_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('id',d.id,'kind',d.kind,'title',d.title,'eligible',
    case d.kind when 'key' then exists (select 1 from public.hcmp_match_postings p where p.key_id=d.id)
      else exists (select 1 from jsonb_array_elements(d.annotations) a(node)
        where a.node->>'type'='element' and coalesce(a.node->>'tokenKind','') not in ('literal','space')) end)
  from public.hcmp_documents d where d.id=document_id and auth.uid() is not null and public.hcmp_can_read(d)
$$;

create function public.hcmp_run_document_matching(document_id uuid) returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  source public.hcmp_documents;
  ranked jsonb;
  run_at timestamptz;
begin
  select d.* into source from public.hcmp_documents d
    where d.id=document_id and account is not null and public.hcmp_can_read(d) for share;
  if not found then return null; end if;

  if source.kind='key' then
    select coalesce(jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality),'[]') into ranked
      from public.hcmp_rank_letters(source.id) with ordinality r;
  else
    select coalesce(jsonb_agg(to_jsonb(r) - 'ordinality' order by r.ordinality),'[]') into ranked
      from public.hcmp_rank_keys(source.id) with ordinality r;
  end if;

  insert into public.hcmp_saved_matching as previous (user_id,source_id,annotation_digest,results)
    values (account,source.id,md5(source.annotations::text),ranked)
    on conflict (user_id,source_id) do update set annotation_digest=excluded.annotation_digest,
      results=excluded.results,saved_at=excluded.saved_at returning previous.saved_at into run_at;
  return jsonb_build_object('savedAt',run_at,'results',ranked,'changed',false);
end;
$$;

create function public.hcmp_saved_document_matching(document_id uuid) returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object('savedAt',s.saved_at,'changed',s.annotation_digest <> md5(d.annotations::text),'results',
    coalesce((select jsonb_agg(r.result order by r.position)
      from jsonb_array_elements(s.results) with ordinality r(result,position)
      where case when r.result->>'id' is not null then exists (
        select 1 from public.hcmp_documents candidate
        where candidate.id=(r.result->>'id')::uuid and public.hcmp_can_read(candidate))
      else exists (
        select 1 from public.hcmp_documents candidate join auth.users u on u.id=candidate.owner_id
        where candidate.kind='key' and candidate.allow_private_matching and candidate.title=r.result->>'title'
          and u.email=r.result->>'contact') end),'[]'))
  from public.hcmp_saved_matching s join public.hcmp_documents d on d.id=s.source_id
  where s.source_id=document_id and s.user_id=auth.uid() and public.hcmp_can_read(d)
$$;

revoke execute on function public.hcmp_matching_source(uuid), public.hcmp_run_document_matching(uuid),
  public.hcmp_saved_document_matching(uuid) from public, anon, authenticated;
grant execute on function public.hcmp_matching_source(uuid), public.hcmp_run_document_matching(uuid),
  public.hcmp_saved_document_matching(uuid) to authenticated;

commit;
