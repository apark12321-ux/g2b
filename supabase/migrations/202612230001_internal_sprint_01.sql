begin;
create table if not exists public.company_profiles (
  id text primary key check(id='whomedia'), profile jsonb not null,
  revision integer not null default 1 check(revision>0),updated_at timestamptz not null default now()
);
create table if not exists public.prespecs (
  key text primary key,spec_no text not null,kind text not null,title text not null,
  org text,demand_org text,price bigint,posted_at timestamptz,changed_at timestamptz,opinion_close_at timestamptz,
  files jsonb not null default '[]',linked_bid_numbers text,raw jsonb not null default '{}',
  status text not null default 'new',memo text not null default '',updated_at timestamptz not null default now()
);
create index if not exists prespecs_updated_idx on public.prespecs(updated_at desc);
create table if not exists public.collection_state (
  id text primary key,cursor jsonb,completed_until timestamptz,lock_owner uuid,locked_until timestamptz
);
create table if not exists public.internal_login_limits (
  bucket text primary key,attempts integer not null,window_start timestamptz not null
);
alter table public.company_profiles enable row level security;
alter table public.prespecs enable row level security;
alter table public.collection_state enable row level security;
alter table public.internal_login_limits enable row level security;
revoke all on public.company_profiles,public.prespecs,public.collection_state,public.internal_login_limits from anon,authenticated;
grant all on public.company_profiles,public.prespecs,public.collection_state,public.internal_login_limits to service_role;

create or replace function public.reserve_internal_login_attempt(p_bucket text,p_limit integer)
returns boolean language plpgsql security definer set search_path=public as $$
declare n integer;
begin
  if length(p_bucket)>100 or p_limit not between 1 and 60 then return false;end if;
  delete from internal_login_limits where window_start<now()-interval '1 day';
  insert into internal_login_limits(bucket,attempts,window_start) values(p_bucket,1,now())
  on conflict(bucket) do update set
    attempts=case when internal_login_limits.window_start<now()-interval '15 minutes' then 1 else internal_login_limits.attempts+1 end,
    window_start=case when internal_login_limits.window_start<now()-interval '15 minutes' then now() else internal_login_limits.window_start end
  returning attempts into n;
  return n<=p_limit;
end;$$;
revoke all on function public.reserve_internal_login_attempt(text,integer) from public,anon,authenticated;
grant execute on function public.reserve_internal_login_attempt(text,integer) to service_role;

create or replace function public.acquire_prespec_collection(p_kind text)
returns uuid language plpgsql security definer set search_path=public as $$
declare owner_id uuid;
begin
  if p_kind not in ('servc','thng','cnstwk','frgcpt') then return null;end if;
  insert into collection_state(id,lock_owner,locked_until) values('prespec:'||p_kind,gen_random_uuid(),now()+interval '2 minutes')
  on conflict(id) do update set lock_owner=gen_random_uuid(),locked_until=now()+interval '2 minutes'
  where collection_state.locked_until is null or collection_state.locked_until<now()
  returning lock_owner into owner_id;
  return owner_id;
end;$$;
revoke all on function public.acquire_prespec_collection(text) from public,anon,authenticated;
grant execute on function public.acquire_prespec_collection(text) to service_role;

-- 기존 사용자 키워드는 보존하고 최초 1회 후미디어 키워드 보강
do $$
begin
  if not exists(select 1 from app_settings where key='whomedia_policy_v1') then
    update rules set include=array(select distinct unnest(include||array['이러닝','K-MOOC','KMOOC','MOOC','온라인 강의','온라인 교육','온라인 콘텐츠 개발','대학교 온라인 교육 콘텐츠','대학 온라인 강의','교육 콘텐츠','강의 영상','EBS','영상 제작','영상 개발'])),
      exclude=array(select distinct unnest(exclude||array['CCTV','영상감시','영상정보처리기기','게임','웹툰','행사 대행','인쇄']))
    where id=(select min(id) from rules);
    insert into app_settings(key,value) values('whomedia_policy_v1','1') on conflict(key) do nothing;
  end if;
end;$$;
commit;
