-- DRAFT, NOT APPLIED. Waits for the founder's yes, then moves to supabase/migrations.
--
-- A mentor posts to the whole class (docs/CLASS_POSTS_PLAN.md). A post is made of blocks they
-- mix as they like: a title, words, a flyer or picture, lines each student fills in, and
-- buttons students tap. Any one of them is enough. Old posts are a library, not a chat to
-- scroll: search by words, topic, month, or what a student saved. Comes after 20261219160000_class_trust.sql. Checked by
-- supabase/check_class_posts.mjs.
--
--   private.class_posts      what the mentor posted, now or for a later day
--   private.class_post_seen  for each student: that they saw or saved it, what they tapped and filled in
--
-- Nobody reads or writes these tables from the app. Students never see each other here.

create table private.class_posts (
  id uuid primary key,
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null,
  words text not null,
  -- The mentor's own heading for posts like this one: "Entries", "Mindset". Null for none.
  topic text,
  -- The look of a flyer Jaguar draws from the title and words; null for none.
  style text,
  -- Lines to fill in: [{"label": "Risk per trade", "hint": "1% of my account"}]
  lines jsonb not null,
  -- Buttons to tap, in the mentor's words: ["Caught by a wick before", "Not yet"]
  choices jsonb not null,
  -- A small JPEG or WebP. Kept here and not in storage, so only the class can open it.
  picture bytea,
  shows_at timestamptz not null,
  made_at timestamptz not null default now(),
  -- Taken back by the mentor. Kept, because a report may be about it.
  removed_at timestamptz,
  -- For the search: each word as typed, and its English root (closing finds close).
  found_by tsvector generated always as (
    to_tsvector('simple'::regconfig, title || ' ' || words || ' ' || coalesce(topic, ''))
    || to_tsvector('english'::regconfig, title || ' ' || words || ' ' || coalesce(topic, ''))
  ) stored
);
create index class_posts_class on private.class_posts (class_id, shows_at desc);

create table private.class_post_seen (
  post uuid not null references private.class_posts (id) on delete cascade,
  student uuid not null references auth.users (id) on delete cascade,
  seen_at timestamptz not null default now(),
  -- When they saved it to find it again; null when they didn't.
  kept_at timestamptz,
  -- Which button they tapped, counted from 0.
  choice int,
  -- One text for each line; null until they save them.
  filled jsonb,
  filled_at timestamptz,
  primary key (post, student)
);

alter table private.class_posts enable row level security;
alter table private.class_post_seen enable row level security;
revoke all on private.class_posts, private.class_post_seen from public, anon, authenticated;

-- ------------------------------------------------------------------ helpers --

-- The lines to fill in: up to 12, each a label and a hint, and nothing else.
create function private.class_lines_ok(l jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if l is null or jsonb_typeof(l) <> 'array' or jsonb_array_length(l) > 12 then return false; end if;
  return not exists (
    select 1 from jsonb_array_elements(l) x
    where jsonb_typeof(x) <> 'object'
      or (select count(*) from jsonb_object_keys(x)) <> 2
      or jsonb_typeof(x -> 'label') is distinct from 'string'
      or jsonb_typeof(x -> 'hint') is distinct from 'string'
      or not private.class_text_ok(x ->> 'label', 1, 60)
      or not private.class_text_ok(x ->> 'hint', 0, 120)
  );
end $$;

-- The buttons: none, or 1 to 4 different short texts.
create function private.class_choices_ok(l jsonb) returns boolean
language plpgsql immutable set search_path = '' as $$
begin
  if l is null or jsonb_typeof(l) <> 'array' or jsonb_array_length(l) > 4 then return false; end if;
  return not exists (
    select 1 from jsonb_array_elements(l) x
    where jsonb_typeof(x) <> 'string' or not private.class_text_ok(x #>> '{}', 1, 40)
  ) and (select count(distinct x) from jsonb_array_elements(l) x) = jsonb_array_length(l);
end $$;

-- Really a JPEG or a WebP, by its first bytes, and small. Never an SVG: that can hold code.
create function private.class_picture_ok(p bytea) returns boolean
language sql immutable set search_path = '' as $$
  select length(p) between 100 and 300000 and (
    substring(p from 1 for 3) = '\xffd8ff'::bytea
    or (substring(p from 1 for 4) = 'RIFF'::bytea and substring(p from 9 for 4) = 'WEBP'::bytea)
  )
$$;

-- A post this person may open: the mentor's own, or one that shows in a class they are in.
create function private.class_post_for_me(wanted uuid) returns private.class_posts
language sql stable security definer set search_path = '' as $$
  select p.* from private.class_posts p join public.classes c on c.id = p.class_id
  where p.id = wanted and p.removed_at is null and (
    c.owner = (select auth.uid())
    or (
      private.in_class(c.id) and p.shows_at <= now()
      and private.mentor_standing(c.owner) is distinct from 'stopped'
    )
  )
$$;

-- --------------------------------------------------------------- the mentor --

-- Posts now, or on a later day. The app makes the id, so a post sent twice is one post.
-- 'ok', or a word for what to change: 'empty', 'text', 'lines', 'choices', 'picture', 'when',
-- 'today', 'full'.
create function public.class_post_add(
  class uuid, post uuid, title text default '', words text default '',
  style text default null, lines jsonb default '[]', choices jsonb default '[]',
  picture text default null, topic text default null,
  shows timestamptz default null
) returns text
language plpgsql security definer set search_path = '' as $$
declare
  most_a_day constant int := 20;
  -- In one class. Years of mornings; fewer pictures, because they take the room.
  most_posts constant int := 5000;
  most_pictures constant int := 1000;
  bytes bytea;
  starts timestamptz := greatest(coalesce(shows, now()), now());
begin
  perform private.own_class(class); -- also holds the class still, so the counts below are right
  if exists (select 1 from private.class_posts p where p.id = post) then
    if exists (select 1 from private.class_posts p where p.id = post and p.class_id = class) then
      return 'ok';
    end if;
    raise exception 'not allowed';
  end if;
  if post is null then raise exception 'not allowed'; end if;
  if not private.class_text_ok(title, 0, 80) or not private.class_words_ok(words, 0, 2000)
    then return 'text'; end if;
  if topic is not null and not private.class_text_ok(topic, 1, 30) then return 'text'; end if;
  if not private.class_lines_ok(lines) then return 'lines'; end if;
  if not private.class_choices_ok(choices) then return 'choices'; end if;
  if style !~ '^[a-z]{1,20}$' then return 'picture'; end if;
  if btrim(title) = '' and btrim(words) = '' and picture is null and jsonb_array_length(lines) = 0
    then return 'empty'; end if;
  if picture is not null then
    if length(picture) > 410000 or picture !~ '^[A-Za-z0-9+/]+={0,2}$' or length(picture) % 4 <> 0
      then return 'picture'; end if;
    bytes := decode(picture, 'base64');
    if not private.class_picture_ok(bytes) then return 'picture'; end if;
  end if;
  if starts > now() + interval '90 days' then return 'when'; end if;
  if (
    select count(*) from private.class_posts p
    where p.class_id = class and p.made_at > now() - interval '1 day'
  ) >= most_a_day then return 'today'; end if;
  if (select count(*) from private.class_posts p where p.class_id = class) >= most_posts
    then return 'full'; end if;
  if bytes is not null and (
    select count(*) from private.class_posts p where p.class_id = class and p.picture is not null
  ) >= most_pictures then return 'full'; end if;
  insert into private.class_posts (id, class_id, title, words, style, lines, choices, picture, topic, shows_at)
    values (post, class, btrim(title), btrim(words), style, lines, choices, bytes, btrim(topic), starts);
  return 'ok';
end $$;

create function public.class_post_remove(post uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  its_class uuid := (select p.class_id from private.class_posts p where p.id = post);
begin
  if its_class is null then raise exception 'not allowed'; end if;
  perform private.own_class(its_class);
  update private.class_posts p set removed_at = now() where p.id = post and p.removed_at is null;
  return found;
end $$;

-- Who tapped what, and what they filled in. Only students who are still in.
create function public.class_post_pages(post uuid)
returns table (student uuid, choice int, filled jsonb, filled_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare
  its_class uuid := (select p.class_id from private.class_posts p where p.id = post);
begin
  if its_class is null then raise exception 'not allowed'; end if;
  perform private.own_class(its_class);
  return query
    select s.student, s.choice, s.filled, s.filled_at from private.class_post_seen s
    join public.class_members m
      on m.class_id = its_class and m.student = s.student and m.status = 'in'
    where s.post = class_post_pages.post and (s.filled is not null or s.choice is not null)
    order by s.filled_at desc nulls last, s.student
    limit 1000;
end $$;

-- --------------------------------------------------------------- both sides --

-- What somebody typed, as a search: every word must be there, and the start of a word is
-- enough. Only letters and numbers get through, so nothing typed can break it.
create function private.class_search(typed text, language regconfig) returns tsquery
language sql immutable set search_path = '' as $$
  select to_tsquery(language, coalesce(string_agg(w || ':*', ' & '), ''))
  from (
    select w from regexp_split_to_table(lower(left(typed, 100)), '[^[:alnum:]]+') w
    where w <> '' limit 8
  ) words
$$;

-- The newest 100, or the 100 before a moment. The mentor also sees what shows later, and how
-- many saw each, tapped each button and filled it in; a student sees what shows now, and
-- their own answers. `find`, `about` (a topic) and `kept` narrow it down; together they all count.
-- Nine months ago is `before` the end of that month.
create function public.class_posts_read(class uuid, before timestamptz default 'infinity',
  find text default null, about text default null, kept boolean default false)
returns table (
  id uuid, title text, words text, topic text, style text, lines jsonb, choices jsonb, has_picture boolean,
  shows_at timestamptz, seen bigint, filled bigint, tapped jsonb,
  my_seen_at timestamptz, my_kept_at timestamptz, my_choice int, my_page jsonb
)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  teacher uuid := (select c.owner from public.classes c where c.id = class);
  is_mentor boolean := coalesce(teacher = me, false);
  as_typed tsquery := private.class_search(find, 'simple');
  by_root tsquery := private.class_search(find, 'english');
begin
  if not is_mentor and not private.in_class(class) then raise exception 'not allowed'; end if;
  if not is_mentor and private.mentor_standing(teacher) = 'stopped' then return; end if;
  return query
    select p.id, p.title, p.words, p.topic, p.style, p.lines, p.choices, p.picture is not null, p.shows_at,
      case when is_mentor then
        (select count(*) from private.class_post_seen s where s.post = p.id) end,
      case when is_mentor then
        (select count(*) from private.class_post_seen s where s.post = p.id and s.filled is not null) end,
      -- One count for each button, in their order.
      case when is_mentor then (
        select coalesce(jsonb_agg((
          select count(*) from private.class_post_seen s where s.post = p.id and s.choice = n.i
        ) order by n.i), '[]') from generate_series(0, jsonb_array_length(p.choices) - 1) n(i)
      ) end,
      mine.seen_at, mine.kept_at, mine.choice, mine.filled
    from private.class_posts p
    left join private.class_post_seen mine on mine.post = p.id and mine.student = me
    where p.class_id = class and p.removed_at is null
      and (is_mentor or p.shows_at <= now())
      and p.shows_at < coalesce(before, 'infinity')
      and (coalesce(btrim(find), '') = '' or p.found_by @@ as_typed or p.found_by @@ by_root)
      and (about is null or p.topic = about)
      and (kept is not true or mine.kept_at is not null)
    order by p.shows_at desc, p.id
    limit 100;
end $$;

-- The shelves of the library: how many posts in each month ("2026-03") and topic, and how
-- many this person saved. The app makes "jump to March" from it without reading any post.
create function public.class_posts_shelves(class uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  teacher uuid := (select c.owner from public.classes c where c.id = class);
  is_mentor boolean := coalesce(teacher = me, false);
begin
  if not is_mentor and not private.in_class(class) then raise exception 'not allowed'; end if;
  if not is_mentor and private.mentor_standing(teacher) = 'stopped' then return '{}'; end if;
  return (
    with mine as (
      select p.id, p.topic, to_char(p.shows_at at time zone 'UTC', 'YYYY-MM') as month
      from private.class_posts p
      where p.class_id = class and p.removed_at is null and (is_mentor or p.shows_at <= now())
    )
    select jsonb_build_object(
      'months', (select coalesce(jsonb_object_agg(m.month, m.n), '{}')
        from (select month, count(*) n from mine group by month) m),
      'topics', (select coalesce(jsonb_object_agg(t.topic, t.n), '{}')
        from (select topic, count(*) n from mine where topic is not null group by topic) t),
      'kept', (select count(*) from mine join private.class_post_seen s
        on s.post = mine.id and s.student = me and s.kept_at is not null)
    )
  );
end $$;

-- The picture of one post, as base64. Asked for when it comes on screen, not with the list.
create function public.class_post_picture(post uuid) returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  p private.class_posts := private.class_post_for_me(post);
begin
  if p.id is null then raise exception 'not allowed'; end if;
  return translate(encode(p.picture, 'base64'), E'\n', '');
end $$;

-- -------------------------------------------------------------- the student --

create function public.class_post_saw(post uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  p private.class_posts := private.class_post_for_me(post);
begin
  if p.id is null or not private.in_class(p.class_id) then raise exception 'not allowed'; end if;
  insert into private.class_post_seen (post, student) values (p.id, (select auth.uid()))
    on conflict do nothing;
  return found;
end $$;

-- Saves a post to find it again, or takes it off.
create function public.class_post_keep(post uuid, keep boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  p private.class_posts := private.class_post_for_me(post);
begin
  if p.id is null or not private.in_class(p.class_id) then raise exception 'not allowed'; end if;
  insert into private.class_post_seen as s (post, student, kept_at)
    values (p.id, (select auth.uid()), case when keep then now() end)
    on conflict on constraint class_post_seen_pkey do update
      set kept_at = case when keep then coalesce(s.kept_at, now()) end;
  return coalesce(keep, false);
end $$;

-- Taps a button, or another one later. 'not allowed' for one that isn't there.
create function public.class_post_tap(post uuid, button int) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  p private.class_posts := private.class_post_for_me(post);
begin
  if p.id is null or not private.in_class(p.class_id)
    or button is null or button < 0 or button >= jsonb_array_length(p.choices)
  then raise exception 'not allowed'; end if;
  insert into private.class_post_seen as s (post, student, choice)
    values (p.id, (select auth.uid()), button)
    on conflict on constraint class_post_seen_pkey do update set choice = excluded.choice;
  return true;
end $$;

-- Saves their lines, as often as they like: a plan grows. 'ok' or 'text'.
create function public.class_post_fill(post uuid, answers jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  p private.class_posts := private.class_post_for_me(post);
begin
  if p.id is null or jsonb_array_length(p.lines) = 0 or not private.in_class(p.class_id) then
    raise exception 'not allowed';
  end if;
  if answers is null or jsonb_typeof(answers) <> 'array' then return 'text'; end if;
  if jsonb_array_length(answers) <> jsonb_array_length(p.lines) or exists (
    select 1 from jsonb_array_elements(answers) a
    where jsonb_typeof(a) <> 'string' or not private.class_text_ok(a #>> '{}', 0, 300)
  ) then return 'text'; end if;
  insert into private.class_post_seen as s (post, student, filled, filled_at)
    values (p.id, (select auth.uid()), answers, now())
    on conflict on constraint class_post_seen_pkey
    do update set filled = excluded.filled, filled_at = now();
  return 'ok';
end $$;

-- ------------------------------------------------------------------ replies --

-- As before, but the newest 1,000 and not the oldest: a busy class never misses the news.
create or replace function public.class_replies_read(class uuid, since timestamptz default '-infinity')
returns table (
  id uuid, trade uuid, words text, spot_at timestamptz, spot_price double precision,
  made_at timestamptz, removed boolean, seen_at timestamptz, answer text
)
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := (select auth.uid());
  is_mentor boolean := exists (select 1 from public.classes c where c.id = class and c.owner = me);
begin
  if not is_mentor and not private.in_class(class) then raise exception 'not allowed'; end if;
  return query
    select r.id, r.trade, case when r.removed_at is null then r.words else '' end,
      r.spot_at, r.spot_price, r.made_at, r.removed_at is not null, r.seen_at, r.answer
    from private.class_replies r join private.class_trades t on t.id = r.trade
    where t.class_id = class and (is_mentor or t.student = me)
      and greatest(r.made_at, r.removed_at, r.seen_at) > coalesce(since, '-infinity')
      and r.id in (
        select n.id from private.class_replies n join private.class_trades o on o.id = n.trade
        where o.class_id = class and (is_mentor or o.student = me)
          and greatest(n.made_at, n.removed_at, n.seen_at) > coalesce(since, '-infinity')
        order by greatest(n.made_at, n.removed_at, n.seen_at) desc, n.id
        limit 1000
      )
    order by r.made_at, r.id;
end $$;

-- -------------------------------------------------------------- who can call --

revoke all on function
  private.class_lines_ok(jsonb), private.class_choices_ok(jsonb), private.class_picture_ok(bytea),
  private.class_post_for_me(uuid), private.class_search(text, regconfig),
  public.class_post_add(uuid, uuid, text, text, text, jsonb, jsonb, text, text, timestamptz),
  public.class_post_remove(uuid), public.class_post_pages(uuid),
  public.class_posts_read(uuid, timestamptz, text, text, boolean),
  public.class_posts_shelves(uuid), public.class_post_keep(uuid, boolean), public.class_post_picture(uuid),
  public.class_post_saw(uuid), public.class_post_tap(uuid, int),
  public.class_post_fill(uuid, jsonb)
from public, anon, authenticated;

grant execute on function
  public.class_post_add(uuid, uuid, text, text, text, jsonb, jsonb, text, text, timestamptz),
  public.class_post_remove(uuid), public.class_post_pages(uuid),
  public.class_posts_read(uuid, timestamptz, text, text, boolean),
  public.class_posts_shelves(uuid), public.class_post_keep(uuid, boolean), public.class_post_picture(uuid),
  public.class_post_saw(uuid), public.class_post_tap(uuid, int),
  public.class_post_fill(uuid, jsonb)
to authenticated;
