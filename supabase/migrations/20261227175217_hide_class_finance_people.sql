-- Owner's instruction, 27 Dec 2026: remove Class Finance People as a featured
-- agency and take its listing off the site. The row is hidden, not deleted,
-- so it can be restored; hidden agencies are on no public page, in no search
-- and in no count. The plan goes back to free so it is no longer featured.
update public.agencies
   set status = 'hidden',
       plan = 'free'
 where id = '2c18c8a7-1399-4421-94e2-9e382a07bce4'
   and slug = 'class-finance-people-edinburgh';
