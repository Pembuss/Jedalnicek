-- PeZe: plánovač upozornení. Spustite až po nasadení funkcie `send-reminders`.
-- Najprv upravte dve hodnoty nižšie (REF projektu a CRON_SECRET), ktoré nikde inde nezdieľajte.
-- Rozšírenia pg_cron a pg_net zapnite v Database → Extensions.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Každú minútu zavolá funkciu, ktorá odošle upozornenia, na ktoré je práve čas.
select cron.schedule(
  'peze-reminders',
  '* * * * *',
  $$
  select net.http_post(
    url := 'https://REF.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'CRON_SECRET'),
    body := '{}'::jsonb,
    timeout_milliseconds := 10000
  );
  $$
);

-- Denne v noci zmaže evidenciu starších odoslaných upozornení.
select cron.schedule('peze-cleanup', '15 3 * * *', $$delete from public.push_sent where d < current_date - 3$$);

-- Zrušenie: select cron.unschedule('peze-reminders');
