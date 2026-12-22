-- Working manifests and frozen revisions share immutable, content-addressed file chunks.
create table public.hcmp_datasets (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null default auth.uid() references auth.users,
 state jsonb not null check (jsonb_typeof(state->'pages') = 'array' and state ? 'title'),
 assets text[] not null default '{}',
 visibility text not null default 'private' check (visibility in ('private','shared','public')),
 readers uuid[] not null default '{}',
 revision integer not null default 1
);
create table public.hcmp_dataset_versions (
 dataset_id uuid not null references public.hcmp_datasets on delete cascade,
 revision integer not null, published boolean not null default false,
 state jsonb not null, assets text[] not null,
 created_at timestamptz not null default now(), primary key(dataset_id,revision)
);
alter table public.hcmp_datasets enable row level security;
alter table public.hcmp_dataset_versions enable row level security;
revoke all on public.hcmp_datasets, public.hcmp_dataset_versions from public, anon, authenticated;
grant select on public.hcmp_datasets, public.hcmp_dataset_versions to authenticated,anon;
grant insert (id, state,assets),update (state,assets,visibility,readers),delete on public.hcmp_datasets to authenticated;
create policy manage_dataset on public.hcmp_datasets for all to authenticated
using (owner_id=auth.uid()) with check(owner_id=auth.uid());
-- A public visitor sees only published snapshots, never the active working manifest or reader list.
create function public.hcmp_dataset_access(target uuid, frozen boolean) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.hcmp_datasets d where d.id=target and
 (d.owner_id=auth.uid() or (d.visibility='shared' and auth.uid()=any(d.readers)) or (d.visibility='public' and frozen)))
$$;
create policy read_dataset_version on public.hcmp_dataset_versions for select
using(public.hcmp_dataset_access(dataset_id,published) and (published or exists(select 1 from public.hcmp_datasets d where d.id=dataset_id)));
create function public.hcmp_dataset_revision() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if tg_op='UPDATE' then new.revision:=old.revision+1; end if;
 if exists(select from unnest(new.assets) p where split_part(p,'/',1)<>new.owner_id::text) then raise exception 'Invalid asset owner'; end if;
 return new;
end $$;
create trigger dataset_revision before insert or update on public.hcmp_datasets for each row execute function public.hcmp_dataset_revision();
create function public.hcmp_dataset_snapshot() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.hcmp_dataset_versions(dataset_id,revision,published,state,assets)
 values(new.id,new.revision,false,new.state,new.assets);
 return new;
end $$;
create trigger dataset_snapshot after insert or update on public.hcmp_datasets for each row execute function public.hcmp_dataset_snapshot();
create function public.hcmp_publish_dataset(target uuid, expected integer) returns void language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.hcmp_datasets where id=target and owner_id=auth.uid() and revision=expected for update;
 if not found then raise exception 'Dataset changed or unavailable'; end if;
 update public.hcmp_dataset_versions set published=true where dataset_id=target and revision=expected;
end $$;
revoke all on function public.hcmp_publish_dataset(uuid,integer) from public;
grant execute on function public.hcmp_publish_dataset(uuid,integer) to authenticated;
insert into storage.buckets(id,name,public,file_size_limit) values('hcmp-archive','hcmp-archive',false,8388608)
on conflict(id) do nothing;
create policy archive_insert on storage.objects for insert to authenticated with check
(bucket_id='hcmp-archive' and split_part(name,'/',1)=auth.uid()::text);
create policy archive_read on storage.objects for select using
(bucket_id='hcmp-archive' and (split_part(name,'/',1)=auth.uid()::text or exists
 (select 1 from public.hcmp_dataset_versions v where v.published and storage.objects.name=any(v.assets))));
