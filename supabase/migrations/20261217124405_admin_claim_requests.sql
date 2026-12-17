-- Claim requests (kind 'claim' in listing_requests) were stored and emailed
-- to the owner, but no admin page could show them. The site admin can now
-- list the open ones and settle each: link the person, or turn it down.

alter table public.listing_requests
  add column handled_at timestamptz,
  add column decision text
    constraint listing_requests_decision_check check (decision in ('linked', 'declined'));

create index listing_requests_open_claims_idx on public.listing_requests (created_at)
  where kind = 'claim' and handled_at is null;

-- The public can insert rows, so the server also clears these two columns.
create or replace function private.listing_requests_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.id := gen_random_uuid();
  new.created_at := now();
  new.email := lower(btrim(new.email));
  new.handled_at := null;
  new.decision := null;

  if (select count(*) from public.listing_requests r
       where lower(r.email) = new.email
         and r.created_at > now() - interval '1 hour') >= 3 then
    raise exception 'Too many requests from this email address. Please try again later.'
      using errcode = 'P0001', hint = 'rate_limited_email';
  end if;

  if (select count(*) from public.listing_requests r
       where r.created_at > now() - interval '1 hour') >= 200 then
    raise exception 'Too many requests right now. Please try again later.'
      using errcode = 'P0001', hint = 'rate_limited_global';
  end if;

  return new;
end
$$;

create function public.admin_list_claim_requests()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.is_site_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  -- Each website is worked out once, and the 25,000 listings are read once
  -- for all the requests together, so the page stays quick.
  return coalesce((
    with open_claims as materialized (
      select r.*, private.bot_domain(r.website) as site, lower(btrim(r.agency_name)) as label
      from public.listing_requests r
      where r.kind = 'claim' and r.handled_at is null
    ), found as (
      select c.id as request_id, a.id as agency_id, true as same_website
      from open_claims c join public.agencies a on a.domain = c.site
      where a.status = 'published'
      union all
      select c.id, a.id, false
      from open_claims c join public.agencies a on lower(a.name) = c.label
      where a.status = 'published' and a.domain is distinct from c.site
    ), ranked as (
      select f.request_id, f.same_website, a.slug, a.name, a.website, ci.name as city, co.name as country,
             exists (select 1 from public.agency_members am where am.agency_id = a.id) as managed,
             row_number() over (partition by f.request_id order by f.same_website desc, a.name, a.slug) as place
      from found f
      join public.agencies a on a.id = f.agency_id
      join public.countries co on co.id = a.country_id
      left join public.cities ci on ci.id = a.city_id
    ), matches as (
      select k.request_id,
             jsonb_agg(jsonb_build_object(
               'slug', k.slug, 'name', k.name, 'website', k.website, 'city', k.city,
               'country', k.country, 'same_website', k.same_website, 'managed', k.managed
             ) order by k.place) as list
      from ranked k where k.place <= 8
      group by k.request_id
    )
    select jsonb_agg(jsonb_build_object(
      'id', c.id, 'created_at', c.created_at, 'name', c.name, 'email', c.email,
      'agency_name', c.agency_name, 'website', c.website,
      'signed_in', exists (
        select 1 from auth.users u
        where lower(u.email) = c.email and u.email_confirmed_at is not null),
      'matches', coalesce(m.list, '[]'::jsonb)
    ) order by c.created_at desc)
    from open_claims c
    left join matches m on m.request_id = c.id
  ), '[]'::jsonb);
end
$$;

-- Links the person to the listing (agency_slug given) or turns the request
-- down (agency_slug null). One transaction, so it can never half happen.
create function public.admin_settle_claim_request(request_id uuid, agency_slug text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  req public.listing_requests;
begin
  if not private.is_site_admin() then
    raise exception 'Not allowed' using errcode = '42501';
  end if;
  select * into req from public.listing_requests r
  where r.id = request_id and r.kind = 'claim' and r.handled_at is null
  for update;
  if req.id is null then
    raise exception 'That request is no longer waiting'
      using errcode = 'P0001', hint = 'request_not_found';
  end if;
  if agency_slug is not null then
    perform public.admin_link_person(req.email, agency_slug);
  end if;
  -- Repeat requests from the same person for the same website go with it.
  update public.listing_requests r
  set handled_at = now(),
      decision = case when agency_slug is null then 'declined' else 'linked' end
  where r.kind = 'claim' and r.handled_at is null
    and (r.id = req.id
         or (r.email = req.email and private.bot_domain(r.website) = private.bot_domain(req.website)));
end
$$;

revoke all on function public.admin_list_claim_requests() from public, anon;
revoke all on function public.admin_settle_claim_request(uuid, text) from public, anon;
grant execute on function public.admin_list_claim_requests() to authenticated, service_role;
grant execute on function public.admin_settle_claim_request(uuid, text) to authenticated, service_role;
