# Server pre PeZe (Supabase): stav a použitie

Projekt Supabase `peze` (región Frankfurt). Appka sa k nemu pripája cez `config.js`, ktorý obsahuje len
verejné hodnoty (adresa, verejný kľúč, verejný VAPID kľúč). Údaje chráni zabezpečenie na úrovni riadkov.
Tajné hodnoty (súkromný VAPID kľúč, CRON_SECRET) sú len v Supabase.

## Účty (meno a heslo)
- Prihlasuje sa menom a heslom. Žiadne e-maily sa neposielajú. Meno sa na serveri ukladá ako `meno@peze.invalid`.
- Účty vytvára správca v appke: Viac → Účet a synchronizácia → Správa používateľov (pridanie, zmazanie, nové heslo).
- Verejná registrácia je vypnutá.
- Všetci používatelia zdieľajú jednu domácnosť (plán, osoby, nákup, váha). Téma, aktívna osoba a nastavenie upozornení sú pre každé zariadenie zvlášť. Heslo si môže každý zmeniť sám (min. 8 znakov).

## Súčasti servera
- Tabuľky `households`, `members`, `admins`, `reminders`, `push_subs`, `push_sent` s RLS (`supabase/schema.sql`).
- Plánovač `peze-reminders` každú minútu (`supabase/cron.sql` je šablóna) a funkcia `send-reminders`.
- Funkcia `admin-users` na správu používateľov (len správca).

## Obmedzenia
- Konflikty: posledná zmena kľúča vyhráva. Úprava toho istého na dvoch zariadeniach naraz jednu zmenu prepíše.
- Push na iPhone: len pri appke pridanej na plochu a z HTTPS adresy (iOS 16.4 a novší).
- Hmotnosť, vek a ciele sú zdravotné údaje. Jedálniček je chránený autorským právom a nahráva sa len do vášho účtu.
