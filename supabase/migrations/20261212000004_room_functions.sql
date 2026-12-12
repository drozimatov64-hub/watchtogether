-- Atomic room operations. Executable ONLY by the service role (called from trusted server code).

create or replace function public.join_room_member(p_room uuid, p_user uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  r public.rooms%rowtype;
  m public.room_members%rowtype;
  active_count integer;
begin
  -- serialize concurrent joins for this room so capacity can't be exceeded
  select * into r from public.rooms where id = p_room for update;
  if not found or r.status <> 'active' then
    return 'ended';
  end if;

  select * into m from public.room_members where room_id = p_room and user_id = p_user;
  if found and m.is_banned then
    return 'banned';
  end if;
  if found and m.left_at is null then
    return 'ok';
  end if;
  if r.is_locked and p_user <> r.host_id then
    return 'locked';
  end if;

  select count(*) into active_count
  from public.room_members
  where room_id = p_room and left_at is null and not is_banned;
  if active_count >= r.max_participants then
    return 'full';
  end if;

  insert into public.room_members (room_id, user_id, role)
  values (p_room, p_user, case when p_user = r.host_id then 'host'::public.room_role else 'member'::public.room_role end)
  on conflict (room_id, user_id) do update
    set left_at = null,
        joined_at = now(),
        role = case when p_user = r.host_id then 'host'::public.room_role else 'member'::public.room_role end;
  return 'ok';
end;
$$;

create or replace function public.transfer_room_host(p_room uuid, p_old uuid, p_new uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  perform 1 from public.rooms where id = p_room and host_id = p_old for update;
  if not found then
    raise exception 'not the host';
  end if;
  update public.room_members set role = 'moderator' where room_id = p_room and user_id = p_old;
  update public.room_members set role = 'host', left_at = null where room_id = p_room and user_id = p_new;
  update public.rooms set host_id = p_new where id = p_room;
end;
$$;

revoke execute on function public.join_room_member(uuid, uuid) from public, anon, authenticated;
revoke execute on function public.transfer_room_host(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.join_room_member(uuid, uuid) to service_role;
grant execute on function public.transfer_room_host(uuid, uuid, uuid) to service_role;
