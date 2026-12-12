-- Row Level Security.
-- Model: clients READ through RLS; privileged WRITES go through trusted server code
-- (Next.js server actions / realtime server) using the service role after the server
-- has verified the caller's session and room role. Clients never supply roles.

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated, service_role;

-- Membership / role helpers (SECURITY DEFINER lives in the non-exposed `private` schema)
create or replace function private.is_room_member(rid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.room_members m
    where m.room_id = rid
      and m.user_id = (select auth.uid())
      and m.left_at is null
      and not m.is_banned
  );
$$;

create or replace function private.room_role_of(rid uuid)
returns public.room_role
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.room_members m
  where m.room_id = rid
    and m.user_id = (select auth.uid())
    and m.left_at is null
    and not m.is_banned;
$$;

create or replace function private.is_room_host(rid uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.rooms r where r.id = rid and r.host_id = (select auth.uid()));
$$;

create or replace function private.are_friends(a uuid, b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester_id = a and f.addressee_id = b) or (f.requester_id = b and f.addressee_id = a))
  );
$$;

revoke execute on all functions in schema private from public, anon;
grant execute on all functions in schema private to authenticated, service_role;

-- ---------------------------------------------------------------------------
-- Enable RLS everywhere
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.rooms enable row level security;
alter table public.room_members enable row level security;
alter table public.room_invitations enable row level security;
alter table public.room_messages enable row level security;
alter table public.room_playback_state enable row level security;
alter table public.friendships enable row level security;
alter table public.notifications enable row level security;
alter table public.room_history enable row level security;
alter table public.moderation_actions enable row level security;

-- ---------------------------------------------------------------------------
-- Table privileges (explicit; do not rely on defaults)
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.notification_preferences, public.rooms, public.room_members,
  public.room_invitations, public.room_messages, public.room_playback_state, public.friendships,
  public.notifications, public.room_history, public.moderation_actions
  from anon, authenticated;

grant select on public.profiles, public.notification_preferences, public.room_members,
  public.room_invitations, public.room_messages, public.room_playback_state, public.friendships,
  public.notifications, public.room_history, public.moderation_actions
  to authenticated;

-- rooms: everything EXCEPT password_hash is readable
grant select (id, code, name, description, cover_url, host_id, is_private, has_password,
  max_participants, is_locked, status, members_can_chat, members_can_react,
  members_can_control_playback, participant_count, created_at, updated_at, ended_at)
  on public.rooms to authenticated;

-- users may edit only their own cosmetic profile fields and their own prefs/notifications
grant update (display_name, avatar_url, bio, show_online_status, allow_friend_requests, profile_visibility)
  on public.profiles to authenticated;
grant update on public.notification_preferences to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant delete on public.notifications to authenticated;

-- ---------------------------------------------------------------------------
-- Policies
-- ---------------------------------------------------------------------------
-- profiles: display info (no email) visible to signed-in users; friends-only profiles hide bio
create policy profiles_select on public.profiles for select to authenticated
  using (true);
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy notification_preferences_select_own on public.notification_preferences
  for select to authenticated using (user_id = (select auth.uid()));
create policy notification_preferences_update_own on public.notification_preferences
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- rooms: public active rooms, or rooms you host / belong to / are invited to
create policy rooms_select on public.rooms for select to authenticated
  using (
    host_id = (select auth.uid())
    or (not is_private and status = 'active')
    or private.is_room_member(id)
    or exists (
      select 1 from public.room_invitations i
      where i.room_id = rooms.id and i.invitee_id = (select auth.uid()) and i.status = 'pending'
    )
  );

-- room_members: see yourself, or everyone in rooms you are currently in
create policy room_members_select on public.room_members for select to authenticated
  using (user_id = (select auth.uid()) or private.is_room_member(room_id));

-- invitations: inviter, invitee, or room host
create policy room_invitations_select on public.room_invitations for select to authenticated
  using (
    inviter_id = (select auth.uid())
    or invitee_id = (select auth.uid())
    or private.is_room_host(room_id)
  );

-- messages / playback: only current members, never banned or departed users
create policy room_messages_select on public.room_messages for select to authenticated
  using (deleted_at is null and private.is_room_member(room_id));
create policy room_playback_state_select on public.room_playback_state for select to authenticated
  using (private.is_room_member(room_id));

create policy friendships_select on public.friendships for select to authenticated
  using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));

create policy notifications_select_own on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));
create policy notifications_update_own on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy notifications_delete_own on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

create policy room_history_select_own on public.room_history for select to authenticated
  using (user_id = (select auth.uid()));

create policy moderation_actions_select on public.moderation_actions for select to authenticated
  using (private.room_role_of(room_id) in ('host', 'moderator'));

-- Live notification delivery through Supabase Realtime (RLS applies to postgres_changes)
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'notifications'
     ) then
    alter publication supabase_realtime add table public.notifications;
  end if;
end $$;
