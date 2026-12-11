-- PacketLab 학교 구글 계정 로그인 (Supabase SQL Editor에 그대로 붙여 넣어 실행)
-- 1) @bssm.hs.kr 이외의 계정은 가입 자체를 막는 훅 함수
-- 2) 학생 프로필 테이블 + 가입 때 자동 생성
-- 실행 뒤 대시보드 Authentication > Hooks 에서 "Before User Created"를
--   Postgres 함수 public.hook_school_email_only 로 켜야 1)이 동작한다.

-- 1) 가입 제한 ------------------------------------------------------------
create or replace function public.hook_school_email_only(event jsonb)
returns jsonb
language plpgsql
as $$
declare
  email text := lower(coalesce(event->'user'->>'email', ''));
begin
  if email not like '%@bssm.hs.kr' then
    return jsonb_build_object('error', jsonb_build_object(
      'message', '@bssm.hs.kr 학교 계정으로만 가입할 수 있어요.',
      'http_code', 403));
  end if;
  return '{}'::jsonb;
end;
$$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.hook_school_email_only to supabase_auth_admin;
revoke execute on function public.hook_school_email_only from authenticated, anon, public;

-- 2) 프로필 ---------------------------------------------------------------
create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text not null,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- 학생은 자기 프로필만 읽을 수 있다 (쓰기는 아래 트리거만)
drop policy if exists "profiles: read own" on public.profiles;
create policy "profiles: read own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name, avatar_url)
  values (
    new.id,
    new.email,
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    new.raw_user_meta_data->>'avatar_url'
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
