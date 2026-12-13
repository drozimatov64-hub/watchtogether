-- Admin action log. Written only by the server with the service role; no policies = no client access.
create table if not exists public.admin_audit_log (
  id bigint generated always as identity primary key,
  admin_email text not null,
  action text not null,
  target text not null,
  detail text,
  created_at timestamptz not null default now()
);
alter table public.admin_audit_log enable row level security;
revoke all on public.admin_audit_log from anon, authenticated;
grant all on public.admin_audit_log to service_role;
create index if not exists admin_audit_log_created_idx on public.admin_audit_log (created_at desc);
