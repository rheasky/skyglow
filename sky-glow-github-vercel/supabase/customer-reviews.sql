-- Run once in the Sky Glow Supabase project's SQL editor.
create table if not exists public.customer_reviews (
 id uuid primary key,
 display_name text not null check (char_length(display_name) between 2 and 60),
 rating integer not null check (rating between 1 and 5),
 comment text not null check (char_length(comment) between 10 and 1500),
 order_reference text not null default '' check (char_length(order_reference) <= 100),
 photo_path text not null unique,
 photo_ready boolean not null default false,
 status text not null default 'pending' check (status in ('pending','approved','rejected')),
 verified_purchase boolean not null default false,
 ip_hash text not null,
 created_at timestamptz not null default now(),
 check (status <> 'approved' or photo_ready)
);
alter table public.customer_reviews enable row level security;
revoke all on public.customer_reviews from anon, authenticated;
grant all on public.customer_reviews to service_role;
create index if not exists customer_reviews_public on public.customer_reviews(status, created_at desc);
create index if not exists customer_reviews_rate on public.customer_reviews(ip_hash, created_at desc);
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('customer-reviews', 'customer-reviews', false, 4000000, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
-- No public storage policies. Pending/rejected photos are never served publicly.
create or replace function public.reserve_customer_review(submission_id uuid, submission_name text, submission_rating integer, submission_comment text, submission_reference text, submission_photo text, submission_ip text)
returns boolean language plpgsql security definer set search_path = public as $$
begin
 perform pg_advisory_xact_lock(hashtextextended(submission_ip, 0));
 if (select count(*) from public.customer_reviews where ip_hash = submission_ip and created_at > now() - interval '24 hours') >= 3 then return false; end if;
 insert into public.customer_reviews(id, display_name, rating, comment, order_reference, photo_path, ip_hash)
 values(submission_id, submission_name, submission_rating, submission_comment, submission_reference, submission_photo, submission_ip);
 return true;
end; $$;
revoke all on function public.reserve_customer_review(uuid,text,integer,text,text,text,text) from public, anon, authenticated;
grant execute on function public.reserve_customer_review(uuid,text,integer,text,text,text,text) to service_role;
