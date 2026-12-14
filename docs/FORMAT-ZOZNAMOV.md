# Výmenný formát zoznamov PeZe

Modul **Zoznamy** v aplikácii PeZe importuje (a exportuje) nákupné zoznamy v dvoch tvaroch. Druhá aplikácia môže vydať ktorýkoľvek z nich.

## 1. JSON (odporúčaný)

```json
{
  "format": "peze-list",
  "v": 1,
  "name": "Víkendový nákup",
  "items": [
    { "n": "Jablká", "q": 2, "u": "kg", "note": "kyslé", "cat": "ovocie", "done": false },
    { "n": "Horká čokoláda 100 g", "q": 9, "u": "bal", "b": 5 },
    { "n": "Mlieko", "q": 2, "u": "l" }
  ]
}
```

- `n` názov (povinné), `q` množstvo (predvolene 1), `u` jednotka (`ks`, `g`, `kg`, `ml`, `l`, `bal`; predvolene `ks`), `note` poznámka, `done` kúpené celé, `b` kúpené množstvo (ak je menšie než `q`, položka je rozkúpená; `bought_qty` sa tiež prijme).
- `cat` kategória. Ak chýba alebo ju PeZe nepozná, uhádne sa z názvu. Známe id: `ovocie`, `pecivo`, `mliecne`, `maso`, `ryby`, `mrazene`, `spajza`, `korenie`, `napoje`, `sladke`, `doplnky`, `dieta`, `drogeria`, `domacnost`, `zvierata`, `lekaren`, `zahrada`, `ine`.
- Prijmú sa aj iné názvy polí: `name`/`title`/`text`, `qty`/`quantity`/`amount`, `unit`, `category`, `checked`/`bought`, a pole `items`, `products` alebo samotné pole na vrchu.

## 2. Text

Jeden riadok = jedna položka. Nadpisy (riadky bez odrážky alebo riadky s `#`) sa použijú ako kategórie. Prvý nadpis s `# ` je názov zoznamu.

```
# Víkendový nákup
Ovocie a zelenina:
- [ ] 2 kg jablká
- [x] Mrkva 500 g
- [ ] Banány (zrelé)
Mliečne výrobky:
- [ ] 6x Vajcia
- [ ] Jogurt biely -> Rajo
```

Množstvo sa rozpozná na začiatku („2 kg jablká“, „6x vajcia“) aj na konci („Mlieko 2 l“). Poznámka je v zátvorke alebo za `->`. `[x]` znamená kúpené.
