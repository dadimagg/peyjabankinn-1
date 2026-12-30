# Peyjabankinn

Tippleikur fyrir stórmót í handbolta. Bakendinn er Django með Postgres og framendinn React með Vite.

## Keyra á eigin vél

Búðu til `.env` í rótinni:

```
POSTGRES_DB=peyjabankinn
POSTGRES_USER=...
POSTGRES_PASSWORD=...
HIGHLIGHTLY_API_KEY=...   # má sleppa, þá er slökkt á livescore
```

```
docker compose up -d --build
docker compose exec api python manage.py migrate
docker compose exec api python manage.py import_competition data/worlds_2027
```

Appið er á http://localhost:5173. Prófanir: `docker compose exec api python manage.py test`

## Livescore

Þjónustan `livescore` sækir stöðu og úrslit frá [Highlightly](https://highlightly.net/handball-api) á meðan leikir eru í gangi.

- Staðan birtist á leiknum en gefur engin stig fyrr en honum er lokið.
- Úrslit sem admin hefur skráð haldast óbreytt.
- Admin skráir úrslit leikja sem fara í framlengingu eða vítakeppni.
- Ókeypis áskrift er 100 fyrirspurnir á dag og þjónustan dreifir þeim yfir leikina.

Mótið þarf að tengja einu sinni við deild hjá Highlightly. HM karla er númer 130987:

```
docker compose exec livescore python manage.py update_scores --league 130987
```

`--league` tengir alltaf nýjasta mótið. Númer annarra móta finnast með `--find`, til dæmis `--find "World Championship"`.
Skipanirnar þarf að keyra í `livescore`, því `api` fær ekki lykilinn.

## Tölfræði leikmanna

Síða hvers liðs (`/teams/IS`) sýnir mörk, brottvísanir og varin skot leikmanna. Tölurnar koma úr leikskýrslum IHF, „Match Team Statistics“, sem eru PDF-skjöl á síðu hvers leiks á [ihf.info](https://www.ihf.info/).

Admin sækir skýrsluna og hleður henni upp neðst á síðunni „Skrá úrslit“. Leikurinn finnst út frá liðunum og dagsetningunni. Ekkert er vistað ef tölurnar stemma ekki við samtölur skýrslunnar. Einstakar tölur má laga í `/admin/` undir „Player stats“.

## Todo: livescore á servernum fyrir HM 2027 (hefst 13. janúar)

- [ ] Setja `HIGHLIGHTLY_API_KEY` í `.env` á servernum
- [ ] Uppfæra `docker-compose.prod.yml` á servernum, því deploy sækir hana ekki
- [ ] Sameina breytingarnar við `main`, sem setur þær sjálfkrafa í loftið
- [ ] Tengja mótið: `docker-compose -f docker-compose.prod.yml exec livescore python manage.py update_scores --league 130987`
- [ ] Skoða `docker-compose -f docker-compose.prod.yml logs livescore` þegar fyrsti leikurinn er byrjaður
- [ ] Athuga hvort nöfn Angóla, Færeyja, Grikklands og Tyrklands passa. Ef lið þekkist ekki stendur „not found in the API“ í loggnum og nafninu er bætt við `TEAM_NAMES` í `backend/api/livescore.py`
