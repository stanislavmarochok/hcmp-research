-- The existing hcmp_own_documents FOR ALL policy restricts this to auth.uid().
grant delete on public.hcmp_documents to authenticated;

-- Keep the contributor UUID private, including on public symbols.
create function public.hcmp_my_symbols()
returns table(id uuid, code text, title text, description text, preview text, number bigint)
language sql stable security definer set search_path = '' as $$
  select s.id, s.code, s.title, s.description, s.preview, s.number
  from public.hcmp_symbols s where s.owner_id = (select auth.uid())
$$;
revoke all on function public.hcmp_my_symbols() from public, anon;
grant execute on function public.hcmp_my_symbols() to authenticated;

-- Catalog revisions use the existing owner-controlled JSONB archive.
-- Validate new component lists before the existing snapshot trigger runs.
create or replace function public.hcmp_valid_components(manifest jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  model jsonb;
  part jsonb;
  pt jsonb;
  kind text;
  required_points int;
begin
  if manifest->>'format' is distinct from 'hcmp-review-1' then return true; end if;
  if jsonb_typeof(manifest->'symbols') is distinct from 'object' then return false; end if;
  for model in select value from jsonb_each(manifest->'symbols') loop
    -- Historical revisions store unversioned shape arrays.
    if not (model ? 'version') then continue; end if;
    if model->>'version' is distinct from '2' or jsonb_typeof(model->'parts') is distinct from 'array'
       or jsonb_array_length(model->'parts') not between 1 and 40 then return false; end if;
    for part in select value from jsonb_array_elements(model->'parts') loop
      kind := part->>'type';
      required_points := case kind
        when 'LINE' then 2 when 'DOT' then 1 when 'ARC' then 3 when 'CURVE' then 4
        when 'RING' then 2 when 'LOOP' then 2 when 'LETTER' then 2 when 'DIGIT' then 2 end;
      if required_points is null or jsonb_typeof(part->'points') is distinct from 'array'
         or jsonb_array_length(part->'points') not between required_points
            and (case when kind='CURVE' then 16 else required_points end) then return false; end if;
      if kind in ('LETTER','DIGIT') then
        if jsonb_typeof(part->'value') is distinct from 'string' or char_length(part->>'value') <> 1
           or (kind='LETTER' and (part->>'value') !~ '^[[:alpha:]]$')
           or (kind='DIGIT' and (part->>'value') !~ '^[0-9]$') then return false; end if;
      elsif part ? 'value' then return false;
      end if;
      for pt in select value from jsonb_array_elements(part->'points') loop
        if jsonb_typeof(pt) is distinct from 'array' or jsonb_array_length(pt) <> 2
           or jsonb_typeof(pt->0) <> 'number' or jsonb_typeof(pt->1) <> 'number'
           or abs((pt->>0)::numeric)>1000 or abs((pt->>1)::numeric)>1000 then return false; end if;
      end loop;
      if kind in ('RING','LOOP','LETTER','DIGIT') and
         ((part#>>'{points,1,0}')::numeric<=0 or (part#>>'{points,1,1}')::numeric<=0)
        then return false; end if;
    end loop;
  end loop;
  return true;
end $$;
