-- WatchTogether core schema
-- Tables: profiles, notification_preferences, rooms, room_members, room_invitations,
--         room_messages, room_playback_state, friendships, notifications, room_history,
--         moderation_actions

create extension if not exists pgcrypto with schema extensions;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.room_role as enum ('host', 'moderator', 'member');
create type public.room_status as enum ('active', 'ended');
create type public.friendship_status as enum ('pending', 'accepted');
create type public.invitation_status as enum ('pending', 'accepted', 'declined', 'revoked');
create type public.video_source_kind as enum ('none', 'youtube', 'direct', 'upload');
create type public.notification_kind as enum (
  'friend_request', 'friend_accepted', 'room_invitation', 'friend_joined_room',
  'room_update', 'account'
);
create type public.moderation_action_kind as enum (
  'remove_member', 'mute_member', 'unmute_member', 'delete_message',
  'promote_moderator', 'demote_moderator', 'lock_room', 'unlock_room',
  'transfer_ownership', 'end_room', 'change_video', 'update_settings'
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  display_name text not null,
  avatar_url text,
  bio text not null default '',
  show_online_status boolean not null default true,
  allow_friend_requests boolean not null default true,
  profile_visibility text not null default 'public',
  last_seen_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format check (username ~ '^[a-z0-9_]{3,20}$'),
  constraint profiles_display_name_len check (char_length(display_name) between 1 and 50),
  constraint profiles_bio_len check (char_length(bio) <= 280),
  constraint profiles_avatar_https check (avatar_url is null or avatar_url ~ '^https://'),
  constraint profiles_visibility check (profile_visibility in ('public', 'friends'))
);
create unique index profiles_username_key on public.profiles (lower(username));
create trigger profiles_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();

create table public.notification_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  friend_requests boolean not null default true,
  room_invitations boolean not null default true,
  friend_activity boolean not null default true,
  room_updates boolean not null default true,
  account_events boolean not null default true,
  updated_at timestamptz not null default now()
);
create trigger notification_preferences_updated_at before update on public.notification_preferences
  for each row execute function public.set_updated_at();

-- Create profile + preferences for every new auth user.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base text;
  candidate text;
  tries int := 0;
  avatar text;
begin
  base := lower(regexp_replace(
    coalesce(nullif(new.raw_user_meta_data ->> 'username', ''), split_part(coalesce(new.email, ''), '@', 1), 'user'),
    '[^a-zA-Z0-9_]', '', 'g'));
  if char_length(base) < 3 then
    base := base || 'user';
  end if;
  base := left(base, 14);
  candidate := base;
  while exists (select 1 from public.profiles p where lower(p.username) = candidate) and tries < 10 loop
    tries := tries + 1;
    candidate := base || (floor(random() * 9000) + 1000)::int::text;
  end loop;
  if exists (select 1 from public.profiles p where lower(p.username) = candidate) then
    candidate := left(base, 10) || substr(replace(new.id::text, '-', ''), 1, 8);
  end if;

  avatar := new.raw_user_meta_data ->> 'avatar_url';
  if avatar is null or avatar !~ '^https://' then
    avatar := null;
  end if;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    candidate,
    left(coalesce(nullif(new.raw_user_meta_data ->> 'display_name', ''),
                  nullif(new.raw_user_meta_data ->> 'full_name', ''),
                  candidate), 50),
    avatar
  );
  insert into public.notification_preferences (user_id) values (new.id);
  return new;
end;
$$;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- rooms
-- ---------------------------------------------------------------------------
create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null,
  name text not null,
  description text not null default '',
  cover_url text,
  host_id uuid not null references public.profiles (id) on delete cascade,
  is_private boolean not null default false,
  password_hash text,
  has_password boolean generated always as (password_hash is not null) stored,
  max_participants integer not null default 10,
  is_locked boolean not null default false,
  status public.room_status not null default 'active',
  -- room permissions
  members_can_chat boolean not null default true,
  members_can_react boolean not null default true,
  members_can_control_playback boolean not null default false,
  participant_count integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  ended_at timestamptz,
  constraint rooms_code_format check (code ~ '^[A-Z0-9]{6,12}$'),
  constraint rooms_name_len check (char_length(name) between 1 and 80),
  constraint rooms_description_len check (char_length(description) <= 500),
  constraint rooms_max_participants check (max_participants between 2 and 50),
  constraint rooms_cover_https check (cover_url is null or cover_url ~ '^https://')
);
create unique index rooms_code_key on public.rooms (code);
create index rooms_host_idx on public.rooms (host_id);
create index rooms_public_active_idx on public.rooms (created_at desc)
  where status = 'active' and not is_private;
create trigger rooms_updated_at before update on public.rooms
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- room_members
-- ---------------------------------------------------------------------------
create table public.room_members (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role public.room_role not null default 'member',
  is_muted boolean not null default false,
  is_banned boolean not null default false,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  constraint room_members_unique unique (room_id, user_id)
);
create index room_members_user_idx on public.room_members (user_id) where left_at is null;
create index room_members_room_active_idx on public.room_members (room_id) where left_at is null;
-- exactly one host per room
create unique index room_members_single_host on public.room_members (room_id) where role = 'host';

-- ---------------------------------------------------------------------------
-- room_invitations
-- ---------------------------------------------------------------------------
create table public.room_invitations (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  invitee_id uuid not null references public.profiles (id) on delete cascade,
  status public.invitation_status not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint room_invitations_not_self check (inviter_id <> invitee_id)
);
create unique index room_invitations_pending_key
  on public.room_invitations (room_id, invitee_id) where status = 'pending';
create index room_invitations_invitee_idx on public.room_invitations (invitee_id, status);
create index room_invitations_room_idx on public.room_invitations (room_id);
create index room_invitations_inviter_idx on public.room_invitations (inviter_id);

-- ---------------------------------------------------------------------------
-- room_messages
-- ---------------------------------------------------------------------------
create table public.room_messages (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid references public.profiles (id) on delete set null,
  constraint room_messages_content_len check (char_length(content) between 1 and 1000)
);
create index room_messages_room_created_idx on public.room_messages (room_id, created_at desc);
create index room_messages_user_idx on public.room_messages (user_id);
create index room_messages_deleted_by_idx on public.room_messages (deleted_by);

-- ---------------------------------------------------------------------------
-- room_playback_state (authoritative copy lives in the realtime server; this is the durable snapshot)
-- ---------------------------------------------------------------------------
create table public.room_playback_state (
  room_id uuid primary key references public.rooms (id) on delete cascade,
  video_source public.video_source_kind not null default 'none',
  video_url text,
  video_id text,
  video_title text,
  is_playing boolean not null default false,
  position_seconds double precision not null default 0,
  playback_rate double precision not null default 1,
  version bigint not null default 0,
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now(),
  constraint room_playback_position check (position_seconds >= 0),
  constraint room_playback_rate check (playback_rate between 0.25 and 4)
);
create index room_playback_state_updated_by_idx on public.room_playback_state (updated_by);

-- ---------------------------------------------------------------------------
-- friendships
-- ---------------------------------------------------------------------------
create table public.friendships (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status public.friendship_status not null default 'pending',
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  constraint friendships_not_self check (requester_id <> addressee_id)
);
-- one relationship per unordered pair
create unique index friendships_pair_key on public.friendships (
  least(requester_id, addressee_id), greatest(requester_id, addressee_id)
);
create index friendships_addressee_idx on public.friendships (addressee_id, status);
create index friendships_requester_idx on public.friendships (requester_id, status);

-- ---------------------------------------------------------------------------
-- notifications
-- ---------------------------------------------------------------------------
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.notification_kind not null,
  title text not null,
  body text not null default '',
  data jsonb not null default '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_created_idx on public.notifications (user_id, created_at desc);
create index notifications_unread_idx on public.notifications (user_id) where read_at is null;

-- ---------------------------------------------------------------------------
-- room_history
-- ---------------------------------------------------------------------------
create table public.room_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  room_id uuid references public.rooms (id) on delete set null,
  room_name text not null,
  room_code text,
  last_video_title text,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  constraint room_history_unique unique (user_id, room_id)
);
create index room_history_user_idx on public.room_history (user_id, joined_at desc);
create index room_history_room_idx on public.room_history (room_id);

-- ---------------------------------------------------------------------------
-- moderation_actions
-- ---------------------------------------------------------------------------
create table public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references public.rooms (id) on delete cascade,
  actor_id uuid references public.profiles (id) on delete set null,
  target_id uuid references public.profiles (id) on delete set null,
  action public.moderation_action_kind not null,
  reason text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index moderation_actions_room_idx on public.moderation_actions (room_id, created_at desc);
create index moderation_actions_actor_idx on public.moderation_actions (actor_id);
create index moderation_actions_target_idx on public.moderation_actions (target_id);
