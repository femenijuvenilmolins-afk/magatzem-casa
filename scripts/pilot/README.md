# Pilot de preus i ofertes
La pestanya «Ofertes» de la PWA mostra cinc referències públiques. No consulta, desa ni transmèt l’estoc, els tiquets ni les compres. No envia avisos.

## Afegir referències
`pilot-products.json` és el catàleg únic que llegeixen la pestanya i les captures. Cada referència nova necessita un identificador estable, paraules d’identitat, format i unitat de comparació. No hi guardem existències, tiquets ni preus privats. En la primera execució, revisar les coincidències i conservar «Sense dada» si no es poden identificar.

## Fonts i publicació
- Les captures d’ALDI i Mercadona generen els JSON/CSV habituals i una projecció petita a `data/pilot/`. Només es publica l’última captura pública; no es publiquen respostes crues ni còpies diàries al repositori.
- Esclat només mostra ofertes de fullet de [Qué Comprar](https://quecomprar.org/conector/) identificables per format, amb preu, dates, condicions i disponibilitat regional publicada. Tipus «sense dada» no implica que no hi hagi oferta. Una resposta denegada o incompleta no substitueix la darrera captura. Esclat no es consulta directament.
- La PWA llegeix les projeccions petites de la branca principal, sense credencials, perquè un commit de dades fet amb el token d’Actions no ha de reconstruir GitHub Pages. La vista marca com a no vigent una captura de més de 36 hores i no mostra ofertes de fullet caducades. No es declara quina botiga és la més barata, ni es verifica el preu a caixa o l’enviament.
- No s’ha afegit cap horari ni servei de pagament. Es manté la programació existent i els corredors estàndard del repositori públic. Si s’atura la publicació, la vista mostra la manca de dades; no recupera preus antics com a vigents.

## Comprovar
- `python -m unittest discover -s tests/pilot -v` i les suites de `tests/aldi`, `tests/mercadona` i `tests/offer_probe`.
- Amb Playwright i Chromium disponibles, servir l’arrel amb `python -m http.server 8962` i executar `node tests/pilot/browser-smoke.cjs`. Aquesta prova substitueix les respostes de preus amb dades de test, no amb dades privades.
- Consulta real de només lectura, sense publicar: `python scripts/pilot/cards.py esclat --out /tmp/esclat.json`.
- Després de desplegar, verificar els registres de les captures programades, els tres fitxers petits i la pestanya al mòbil. Una consulta executada correctament pot donar zero coincidències estrictes.
