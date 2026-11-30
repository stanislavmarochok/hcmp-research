begin;

-- Only the server function can retrieve the current upload for an authenticated owner.
create function public.hcmp_image_screening_input(account_id uuid, source text, item uuid, image_index integer)
returns table(image text, digest text, image_count integer, status text)
language sql stable security definer set search_path = ''
as $$
  with owned_images as (
    select jsonb_build_array(d.image) as images
    from public.hcmp_documents d where source='document' and d.id=item and d.owner_id=account_id
    union all
    select s.samples || jsonb_build_array(s.preview)
    from public.hcmp_symbols s where source='symbol' and s.id=item and s.owner_id=account_id
  ), selected as (
    select o.images->>image_index as value, jsonb_array_length(o.images) as count
    from owned_images o where image_index >= 0 and image_index < jsonb_array_length(o.images)
  )
  select s.value, encode(sha256(convert_to(s.value,'UTF8')),'hex'), s.count,
    public.hcmp_review_state(account_id,s.value)
  from selected s
$$;

revoke execute on function public.hcmp_image_screening_input(uuid,text,uuid,integer)
  from public, anon, authenticated;
grant execute on function public.hcmp_image_screening_input(uuid,text,uuid,integer) to service_role;

commit;
