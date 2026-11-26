# Kinematika odpruženia MTB

Webový nástroj na analýzu zadnej stavby a nastavenie tlmičov horského bicykla. Beží celý v prehliadači:
otvor `index.html`, nič sa neinštaluje.

## Čo vie

- **Geometria rámu** podľa tabuľky výrobcu (reach, stack, uhly, zadná stavba, BB drop) plus referenčná vidlica
  a kolesá, pre ktoré tabuľka platí. Po nasadení inej vidlice, tlmiča alebo kolies (aj mullet) sa geometria prepočíta.
- **Zadná stavba**: štvorčap (Horst link, VPP/DW štýl, jednočap s pákou), jednočap, voliteľne 6-čap
  (tlmič poháňaný ďalším vahadlom) a napínacia kladka (high pivot).
- **Body** sa zadávajú číslom alebo ťahaním v nákrese. Pod nákres sa dá vložiť fotka bicykla, zarovnať ju
  na osi kolies a body posadiť presne na čapy.
- **Výsledky po zdvihu**: prevod (leverage ratio) a progresivita, anti-squat pre viac pastorkov, anti-rise,
  pedal kickback a rast reťaze, dráha osi, sila tlmiča a vidlice, vyváženie predok/zadok.
- **Jazdec a sag**: z hmotnosti jazdca, výbavy, bicykla a rozloženia váhy sa vypočíta sag vpredu aj vzadu,
  geometria so sagom a **odporúčaný tlak** (alebo tuhosť pružiny) pre cieľový sag.
- **Kalibrácia**: zadaj nameraný sag pri známom tlaku a model sa doladí na tvoj konkrétny tlmič/vidlicu.
- Viac bicyklov, export/import JSON, ukladanie v prehliadači, krok späť (Ctrl+Z).

## Ako zmerať body

1. Odfoť bicykel presne zboku (strana s prevodmi), bez jazdca, objektív vo výške stredového zloženia, čo najďalej
   a s priblížením (menej skreslenia).
2. V nástroji: **Upraviť body → Vložiť fotku → klikni na stred zadnej a prednej osi**.
3. Potiahni body A–D, T1, T2 na stredy čapov. Skontroluj, že vzdialenosť T1–T2 sedí s dĺžkou tlmiča oko-oko.

## Model a predpoklady

- Súradnice v mm od stredu stredového zloženia, x dopredu, y hore, v polohe bez jazdca.
- Prevod = zvislý pohyb zadnej osi / pohyb tlmiča.
- Anti-squat: priesečník línie ťahu reťaze s priamkou os–okamžitý stred otáčania, čiara od stopy kolesa cez neho
  nad prednú stopu, pomer k výške ťažiska. Anti-rise: čiara od stopy cez okamžitý stred článku so strmeňom.
- Pedal kickback: pootočenie kľúk dozadu, keď sa koleso voči zemi neotáča.
- Vzduchová pružina: kladná a záporná komora vyrovnané v top-oute, polytropa n (predvolene 1, izotermicky).
  Objemy a priemery piestov sú všeobecné odhady – preto kalibrácia.
- Sag: sila na kolese (sila pružiny ÷ prevod, pri vidlici ÷ sin uhla hlavy) = statická záťaž kolesa mínus
  neodpružená hmotnosť.
- Nerieši sa tlmenie, trenie tesnení, flex ani pneumatiky.

**Preset Nicolai G1 29 · L** používa verejné čísla geometrie (HA 62,5°, zdvih 175 mm, reach/stack dopočítané
pre veľkosť L). Polohy čapov a tlmič 230×65 sú odhad, dopočítaný tak, aby sedel zdvih 175 mm, progresivita
okolo 28 % a anti-squat/anti-rise v sagu 100/62 % (hodnoty z recenzie Blister na G1 z roku 2025). Over ich podľa fotky svojho rámu.

## Vývoj

```
npm test
```

Súbory: `js/engine.js` (kinematika, pružiny, sag – funguje aj v Node), `js/presets.js`, `js/draw.js` (nákres),
`js/charts.js` (grafy), `js/app.js` (rozhranie).
