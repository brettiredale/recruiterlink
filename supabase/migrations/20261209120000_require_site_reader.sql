-- The publishable key ships to every browser, so with it alone anyone could
-- page through every agency (tables and the search functions alike). From
-- now on the API answers the anon and authenticated roles only when the
-- request carries the site's reader secret in the x-recruiterlink-reader
-- header. The site's server clients send it (src/lib/supabase/server.ts,
-- session.ts); so does Lovelio's agency database sync. The secret-key
-- (service_role) client is not affected, and neither is Storage or Auth.
--
-- Rotating the secret: change RECRUITERLINK_READER_SECRET in Vercel
-- (recruiterlink and lovelio) and the hash below together.
-- Turning it off: alter role authenticator reset pgrst.db_pre_request;
--                 notify pgrst, 'reload config';

create or replace function public.require_site_reader()
returns void
language plpgsql
stable
set search_path = ''
as $$
declare
  given text;
begin
  if current_user not in ('anon', 'authenticated') then
    return;
  end if;
  given := current_setting('request.headers', true)::json ->> 'x-recruiterlink-reader';
  if given is null
     or encode(sha256(convert_to(given, 'UTF8')), 'hex')
        <> '50e963ea04d977d8656cb02d7d139af9bf5745c86e997be3fe00532bca408179' then
    raise insufficient_privilege using message = 'This database is read through recruiterlink.com only.';
  end if;
end;
$$;

revoke all on function public.require_site_reader() from public;
grant execute on function public.require_site_reader() to anon, authenticated;

alter role authenticator set pgrst.db_pre_request = 'public.require_site_reader';
notify pgrst, 'reload config';
