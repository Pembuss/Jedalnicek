# Server pre PeZe (Supabase): stav a použitie

Projekt Supabase `peze` (región Frankfurt) je nastavený. Appka sa k nemu pripája cez `peze/config.js`,
ktorý obsahuje len verejné hodnoty (adresa, verejný kľúč, verejný VAPID kľúč). Údaje v databáze
chráni zabezpečenie na úrovni riadkov. Tajné hodnoty (VAPID súkromný kľúč, CRON_SECRET) sú len
v Supabase (Edge Functions → Secrets) a plánovač ich má vo svojom príkaze v databáze, nie v repozitári.

## Čo je nastavené
- Tabuľky `households`, `reminders`, `push_subs`, `push_sent` s RLS (`supabase/schema.sql`).
- Rozšírenia `pg_cron`, `pg_net` a plánovač `peze-reminders` každú minútu (`supabase/cron.sql` je šablóna).
- Edge funkcia `send-reminders` (`supabase/functions/send-reminders/index.ts`), `verify_jwt` vypnuté, overuje sa hlavička `x-cron-secret`.
- Prihlásenie e-mailovým odkazom, Site URL `http://localhost:8080`.

## Používanie
1. Spustite appku z adresy `http://localhost:8080` (priečinok `peze`, `python -m http.server 8080`).
2. Viac → Účet a synchronizácia → zadajte e-mail → Poslať odkaz → otvorte odkaz z e-mailu v tom istom prehliadači.
3. Rovnako sa prihláste na druhom zariadení. Zmeny sa prenášajú (posledná zmena vyhráva).
4. Zapnúť upozornenia na pozadí: povolí upozornenia a odošle serveru týždenný rozpis.

## Obmedzenia
- **E-maily:** bezplatný plán so štandardným odosielaním povolí len zopár e-mailov za hodinu a nedovolí upraviť šablóny, preto sa prihlasuje odkazom, nie kódom. Na stabilné prihlasovanie na iPhone bude treba vlastný SMTP (napr. Resend, Brevo).
- **iPhone:** push funguje len pri appke pridanej na plochu a z adresy HTTPS. Odkaz z e-mailu sa na iPhone otvorí v Safari, takže prihlásenie v appke na ploche si vyžiada samostatné riešenie.
- **Prihlasovací odkaz** presmeruje na `http://localhost:8080`. Appka musí na tej adrese bežať, inak prihlásenie nedokončíte. Po nasadení na HTTPS sa Site URL zmení.
- **Konflikty:** posledná zmena kľúča vyhráva. Úprava toho istého (napr. zoznamu osôb) na dvoch zariadeniach naraz jednu zmenu prepíše.
- **Súkromie:** hmotnosť, vek a ciele sú zdravotné údaje. Jedálniček je chránený autorským právom a nahráva sa len do vášho účtu.
