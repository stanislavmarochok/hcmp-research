begin;

create table public.hcmp_match_words (
  word text primary key,
  frequency integer not null,
  continuations integer not null
);
create table public.hcmp_match_bigrams (
  first_word text not null,
  next_word text not null,
  frequency integer not null,
  primary key(first_word, next_word)
);
create table public.hcmp_match_language (
  singleton boolean primary key check (singleton),
  token_count bigint not null,
  vocabulary integer not null
);
create table public.hcmp_match_postings (
  key_id uuid not null references public.hcmp_documents(id) on delete cascade,
  code text not null,
  membership double precision not null,
  reading text,
  null_code boolean not null,
  primary key(key_id, code)
);
create index hcmp_match_postings_code on public.hcmp_match_postings(code);
alter table public.hcmp_match_words enable row level security;
alter table public.hcmp_match_bigrams enable row level security;
alter table public.hcmp_match_language enable row level security;
alter table public.hcmp_match_postings enable row level security;
revoke all on public.hcmp_match_words, public.hcmp_match_bigrams, public.hcmp_match_language,
  public.hcmp_match_postings from public, anon, authenticated;

create function public.hcmp_hypotheses(node jsonb)
returns table(code text, weight double precision, ordinal bigint)
language sql immutable set search_path = ''
as $$
  with alternatives as (
    select btrim(regexp_replace(lower(v.value), '[[:space:]]+', ' ', 'g')) as code, v.n,
      case when jsonb_typeof(node->'weights'->(v.n::integer-1)) = 'number'
        then greatest(0, least(1, (node->'weights'->>(v.n::integer-1))::double precision))
        else 1.0 end as weight
    from jsonb_array_elements_text(case when coalesce(node->>'symbol','') != ''
      then jsonb_build_array(node->>'symbol') else node->'variants' end)
      with ordinality v(value,n)
  ), merged as (
    select a.code, sum(a.weight) as mass, min(a.n) as position from alternatives a where a.code != '' group by a.code
  )
  select m.code, case when sum(m.mass) over () = 0 then 1.0 / count(*) over () else m.mass / sum(m.mass) over () end,
    m.position from merged m
$$;

create function public.hcmp_index_key(key_id uuid, annotations jsonb) returns void
language sql set search_path = ''
as $$
  with boxes as (
    select a.node, a.n from jsonb_array_elements(annotations) with ordinality a(node,n)
  ), members as (
    select e.node, e.n, p.node->>'id' as parent,
      row_number() over (partition by p.node->>'id' order by
        (e.node->>(case when p.node->>'orientation' = 'vertical' then 'y' else 'x' end))::numeric,
        (e.node->>(case when p.node->>'orientation' = 'vertical' then 'x' else 'y' end))::numeric, e.n) as position
    from boxes e join boxes p on e.node->>'parent' = p.node->>'id'
    where e.node->>'type' = 'element' and p.node->>'type' = 'pair'
  ), observations as (
    select m.node, m.n, coalesce(p.node->'variants'->>0,p.node->>'symbol') as reading, false as null_code
    from members m join members p on m.parent = p.parent and p.position = 1
    where m.position > 1 and coalesce(m.node->>'tokenKind','') != 'null'
    union all
    select b.node, b.n, null, true from boxes b where b.node->>'type' = 'element' and b.node->>'tokenKind' = 'null'
      and not exists (select 1 from members m where m.n=b.n and m.position=1)
  ), evidence as (
    select o.n, o.reading, o.null_code, h.code, h.ordinal, case when o.null_code then 1.0 else h.weight end as weight
    from observations o cross join lateral public.hcmp_hypotheses(o.node) h
    where h.weight > 0
  )
  insert into public.hcmp_match_postings(key_id,code,membership,reading,null_code)
  select key_id, e.code,
    case when bool_or(e.weight >= 1) then 1.0 else 1.0 - exp(sum(ln(greatest(1.0 - e.weight,1e-300)))) end,
    (array_agg(e.reading order by e.weight desc,e.n,e.ordinal) filter (where e.reading is not null))[1],
    bool_or(e.null_code)
  from evidence e group by e.code
$$;

create function public.hcmp_refresh_matching() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.kind = new.kind and old.annotations = new.annotations then return new; end if;
    delete from public.hcmp_match_postings p where p.key_id = new.id;
  end if;
  if new.kind = 'key' then perform public.hcmp_index_key(new.id, new.annotations); end if;
  return new;
end
$$;
create trigger hcmp_refresh_matching after insert or update on public.hcmp_documents
for each row execute function public.hcmp_refresh_matching();
select public.hcmp_index_key(d.id,d.annotations) from public.hcmp_documents d where d.kind = 'key';

create function public.hcmp_rank_annotated_letter(query_annotations jsonb)
returns table(id uuid, title text, retrieval double precision, language double precision, contact text, draft text, rank bigint)
language sql stable security definer set search_path = ''
as $$
  with boxes as (
    select a.node,a.n from jsonb_array_elements(query_annotations) with ordinality a(node,n)
  ), positions as (
    select e.n, row_number() over (order by
      coalesce((l.node->>'y')::numeric,(e.node->>'y')::numeric),
      coalesce((l.node->>'x')::numeric,0), coalesce(l.n,0), (e.node->>'x')::numeric, e.n) as position,
      l.n as line, e.node,
      case e.node->>'tokenKind' when 'literal' then coalesce(e.node->'variants'->>0,e.node->>'symbol','')
        when 'space' then ' ' end as literal
    from boxes e left join boxes l on l.node->>'type' = 'line' and l.node->>'id' = e.node->>'parent'
    where e.node->>'type' = 'element'
  ), hypotheses as materialized (
    select p.n,p.position,h.code,h.weight,h.ordinal as preference
    from positions p cross join lateral public.hcmp_hypotheses(p.node) h where p.literal is null and h.weight > 0
  ), histogram as (
    select h.code,sum(h.weight) as mass from hypotheses h group by h.code
  ), query_size as (
    select count(distinct h.n)::double precision as size from hypotheses h
  ), candidates as materialized (
    select d.id,d.title,public.hcmp_can_read(d) as readable,u.email
    from public.hcmp_documents d join auth.users u on u.id = d.owner_id
    where d.kind = 'key' and (public.hcmp_can_read(d) or (d.allow_private_matching and u.email is not null))
      and exists (select 1 from public.hcmp_match_postings p where p.key_id = d.id)
  ), postings as materialized (
    select p.* from public.hcmp_match_postings p join candidates c on c.id=p.key_id
  ), frequencies as (
    select p.code,sum(p.membership) as df from postings p group by p.code
  ), background as (
    select f.code,f.df / sum(f.df) over () as q,
      ln(1.0 + (select count(*) from candidates) / greatest(1.0,f.df)) as idf
    from frequencies f
  ), ranked as (
    select p.key_id, sum((coalesce(h.mass,0) / qs.size - b.q) * b.idf * p.membership) as score
    from postings p join background b on b.code=p.code left join histogram h on h.code=p.code
    cross join query_size qs where qs.size > 0
    group by p.key_id order by score desc,p.key_id limit 5
  ), decoded_parts as (
    select r.key_id,p.position,p.line,
      p.literal is null and chosen.reading is null and not coalesce(chosen.null_code,false) as missed,
      coalesce(p.literal,chosen.reading,case when chosen.null_code then '' else ' ' end) as fragment,
      coalesce(p.literal,chosen.reading,case when chosen.null_code then '' else '[…]' end) as visible
    from ranked r cross join positions p left join lateral (
      select k.reading,k.null_code
      from hypotheses h left join postings k on k.key_id=r.key_id and k.code=h.code
      where h.n=p.n order by (k.reading is not null) desc,h.weight desc,h.preference,h.code limit 1
    ) chosen on p.literal is null
  ), segmented as (
    select d.*, d.line is distinct from lag(d.line) over (partition by d.key_id order by d.position) as new_line
    from decoded_parts d
  ), decoding as (
    select s.key_id,
      string_agg(case when s.new_line then ' ' else '' end || s.fragment,'' order by s.position) as text,
      btrim(string_agg(case when s.new_line then chr(10) else '' end || s.visible,'' order by s.position),chr(10)) as draft,
      count(*) filter(where s.missed)::double precision as missing
    from segmented s group by s.key_id
  ), words as (
    select d.key_id,(w.term)[1] as word,w.n
    from decoding d cross join lateral regexp_matches(lower(d.text), '[[:alpha:]]+(?:[''’\-][[:alpha:]]+)*','g') with ordinality w(term,n)
  ), terms as (
    select w.*,lag(w.word) over(partition by w.key_id order by w.n) as previous from words w
  ), language_scores as (
    select t.key_id,case when count(*)=1 then max(ln((coalesce(w.frequency,0)+1.0) / (l.token_count+l.vocabulary+1)))
      else avg(ln((coalesce(bg.frequency,0)+(coalesce(w.frequency,0)+1.0)/(l.token_count+l.vocabulary+1))
        /(coalesce(p.continuations,0)+1.0))) filter(where t.previous is not null) end as score
    from terms t cross join public.hcmp_match_language l left join public.hcmp_match_words w on w.word=t.word
    left join public.hcmp_match_words p on p.word=t.previous
    left join public.hcmp_match_bigrams bg on bg.first_word=t.previous and bg.next_word=t.word group by t.key_id
  ), final as (
    select c.*,r.score as retrieval,coalesce(s.score,-30.0)::double precision - 2.0*d.missing/qs.size as language,d.draft
    from ranked r join candidates c on c.id=r.key_id join decoding d on d.key_id=r.key_id
    cross join query_size qs left join language_scores s on s.key_id=r.key_id
    where exists(select 1 from public.hcmp_match_language)
  )
  select case when f.readable then f.id end,f.title,
    case when f.readable then f.retrieval end,case when f.readable then f.language end,
    case when not f.readable then f.email end,case when f.readable then f.draft end,
    row_number() over(order by f.language desc,f.id)
  from final f order by f.language desc,f.id
$$;

create function public.hcmp_rank_keys(message_id uuid)
returns table(id uuid, title text, retrieval double precision, language double precision, contact text, draft text, rank bigint)
language sql stable security definer set search_path = ''
as $$
  select r.* from public.hcmp_documents d cross join lateral public.hcmp_rank_annotated_letter(d.annotations) r
  where d.id = message_id and d.kind = 'message' and auth.uid() is not null and public.hcmp_can_read(d)
  order by r.rank
$$;

create function public.hcmp_rank_letters(candidate_id uuid)
returns table(id uuid, title text, retrieval double precision, language double precision, rank bigint)
language sql stable security definer set search_path = ''
as $$
  with eligible as materialized (
    select m.id,m.title,m.annotations from public.hcmp_documents m where m.kind='message' and public.hcmp_can_read(m)
      and auth.uid() is not null
      and exists(select 1 from public.hcmp_documents k where k.id=candidate_id and k.kind='key' and public.hcmp_can_read(k))
  )
  select m.id,m.title,r.retrieval,r.language,r.rank
  from eligible m cross join lateral public.hcmp_rank_annotated_letter(m.annotations) r
  where r.id=candidate_id
  order by r.rank,r.language desc,r.retrieval desc,m.id limit 20
$$;

revoke execute on function public.hcmp_hypotheses(jsonb), public.hcmp_index_key(uuid,jsonb),
  public.hcmp_refresh_matching(), public.hcmp_rank_annotated_letter(jsonb), public.hcmp_rank_keys(uuid),
  public.hcmp_rank_letters(uuid) from public, anon, authenticated;
grant execute on function public.hcmp_rank_keys(uuid), public.hcmp_rank_letters(uuid) to authenticated;

commit;
