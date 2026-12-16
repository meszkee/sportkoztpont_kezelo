# PályaPont – Sportközpont foglaló és jelenléti alkalmazás

Expo (React Native + Web) alkalmazás a **PályaPont** sportközpont-foglaló rendszerhez, **Supabase** (Auth + PostgreSQL + RLS + Realtime) backend integrációval.

## Sprint 1 MVP funkciók (29 SP)

- **US-01 – Regisztráció és bejelentkezés:** egyedi e-mail-cím és normalizált telefonszám, jelszó-hash, e-mail megerősítés, 100 induló megbízhatósági pont és pontváltozási napló.
- **US-11 – Pályák kezelése és lezárása:** sportközpont adatai és GPS-koordinátái, pályák létrehozása/módosítása/törlése, időszakos lezárás előzetes ütközésvizsgálattal és érintett játékosok automatikus értesítésével.
- **US-12 – Osztható terem:** szülőterem és részpályák (pl. `Nagyterem` ↔ `Kosár A`, `Kosár B`) kölcsönös kizárása, miközben a részpályák párhuzamosan foglalhatók.
- **US-02 – Szabad időpontok és foglalás:** 14 napos naptár órás bontásban, óradíj és fejenkénti ár **dinárban (`din` / `RSD`)**, *„Fizetés a helyszínen”* jelzés, 24 órás lemondási szabály, valamint 50 pont alatti korlátozás (egyszerre max. 1 aktív foglalás).

## Sprint 2 funkciók (31 SP)

- **US-14 – Pontrendszer szabályai:** vezetői beállító felület (`scoring_rules` tábla) a no-show levonás, késői lemondás, megjelenési bónusz, korlátozási küszöb és maximális pontszám dinamikus konfigurálásához (csak jövőbeli eseményekre hat).
- **US-05 – GPS-es bejelentkezés („Megérkeztem” gomb és no-show logika):** egyszeri GDPR helyadat-tájékoztató, gombnyomásos GPS (`expo-location`) 150 m-es Haversine ellenőrzéssel (koordináta tárolása nélkül), 15 perces előzetes ablak, valamint automatikus 15 perces no-show és záró kijelentkeztető job (`process_palyapont_attendance_jobs` + `attendance-jobs` Edge Function).
- **US-03 – Meghívó link és vendég-visszaigazolás regisztráció nélkül:** egyedi meghívó token foglalásonként, nyilvános `/invite/[token]` oldal fiók nélküli *„Jövök” / „Nem jövök”* visszajelzéssel, regisztrált játékos válaszkezeléssel, vendég GPS check-innel és visszaigazolt létszám összesítéssel.
- **US-06 – Ki van már ott:** élő résztvevői jelenléti lista (*Megérkezett*, *Visszaigazolt, még nincs ott*, *Nem jön*) Supabase Realtime + 30 mp-es frissítéssel.
- **US-07, US-09, US-10 – Recepciós napi nézet és jelenlét-kezelés:** napi időrend és *„Élő jelenlét”* sáv, egykattintásos kézi check-in GPS nélkül (audit-naplózva), valamint aznapi no-show visszavonása kötelező indoklással és pont-visszaírással.

## Telepítés és indítás

1. Csomagok telepítése:
   ```bash
   npm install
   ```

2. Supabase környezeti változók beállítása (`.env.example` alapján):
   ```env
   EXPO_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
   EXPO_PUBLIC_SUPABASE_KEY=YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY
   ```
   *(Ha a `.env` nincs kitöltve, az alkalmazás helyi demó módban indul el beépített tesztfiókokkal.)*

3. Adatbázis séma és RLS migráció futtatása:
   - Futtasd le a `supabase/migrations/` mappában lévő migrációs SQL fájlokat időrendben (Sprint 1: `20261118143127_palyapont_sprint1.sql`, majd az árazási migrációk, és Sprint 2: `20261202120000_palyapont_sprint2.sql`) a Supabase Dashboard **SQL Editor**-ában (vagy `npx supabase db push` paranccsal).

4. Alkalmazás indítása és tesztek:
   ```bash
   npx expo start -c
   npm test
   ```
   Webes nézethez válaszd a `w` opciót vagy futtasd az `npm run web` parancsot.

## Sprint 3 – helyi indítás és bemutató

Friss telepítéshez Node.js 24 vagy újabb mellett futtasd az `npm ci`, majd az `npm run web` parancsot. Supabase beállítása nélkül a demóadatok az adott böngészőben maradnak. Minden szerepet ugyanabban a böngészőben, ugyanazon a címen próbálj ki. A mintaidőpontok az első indításhoz viszonyított napokra esnek.

### Demóforgatókönyv

1. A Kezdjük gomb után lépj be Kovács Benceként. A Kosár A pálya holnapi 18 órás időpontján válaszd a Várólistára gombot. Az első jelentkező az 1. helyet látja.
2. A Profil lapon jelentkezz ki. Szabó Márk fiókjában mondd le ugyanezt a foglalást. Bence naptárában nyisd meg az ajánlatot, majd erősítsd meg a foglalást. A várakozási idő legfeljebb 30 perc. A 18 órás időpontnál a várólista aznap 16 órakor lezárul. A helyi demó az alkalmazáson belül értesít.
3. Tóth Anna napi nézetében nyisd meg a Telefonos foglalást. A 06301112233 szám Kovács Bencéhez tartozik. A 06301234567 számhoz adj meg vendégnevet, majd válassz szabad órát. Ellenőrizd az időrendet és a kézi beléptetést. A második igazolatlan távolmaradás után vendégként már nem foglalható új időpont ugyanarra a számra.
4. Dr. Nagy Eszter fiókjában a Pályák lapon nyisd ki a Felhasználók részt. Keress rá egy játékosra, ellenőrizd az indoklásos tiltást és az újbóli aktiválást. Tesztfiókkal mutasd be az új dolgozó felvételét és inaktiválását.
5. A Kimutatások lapon válts napi és heti nézet között. Szűrj kosárlabdára, majd pályára. Hasonlítsd össze az óraszámokat a táblázattal. A kihasználtság nevezőjéből kiesnek a lezárások és az osztható terem miatt elérhetetlen órák.

### Ellenőrzés

- `npm test` futtatja a helyi szabályteszteket és a két Edge Function ellenőrzését szimulált szolgáltatásokkal.
- `npm run test:db` új, memóriában futó PostgreSQL-adatbázisba tölti a migrációkat. Az Auth felületét helyi tesztadatok helyettesítik. A teszt valódi adatbázisszerepekkel ellenőrzi a jogosultságokat, a várólistát, a foglalási ütközéseket és a kimutatásokat.
- `npx tsc --noEmit` ellenőrzi az alkalmazás típusait.

### Supabase telepítése

A Sprint 1 leírását követően **az összes még hiányzó migrációt** alkalmazd időrendben a supabase/migrations mappából. A csatolt Supabase-projektnél erre a `supabase db push` használható. A kliensbe kizárólag a projekt URL-je és a publikálható kulcs kerüljön.

- Telepítsd a `create-staff` függvényt a `supabase functions deploy create-staff` paranccsal. Az első aktív vezetőt a projekt tulajdonosa jelöli ki a Supabase-ben. A függvény a bejelentkezett vezető szerepét és aktív státuszát is ellenőrzi.
- A levélküldéshez a Supabase Edge Functions titkai közé kerüljön a `RESEND_API_KEY`, a hitelesített feladót tartalmazó `WAITLIST_FROM` és egy véletlenszerű, legalább 32 bájtos `WAITLIST_CRON_SECRET`. Telepítéshez használd a `supabase functions deploy waitlist-mail --no-verify-jwt` parancsot. A függvény saját ütemezési titkot ellenőriz.
- A Supabase Vaultban a `palyapont_url` a projekt HTTPS-címe záró perjel nélkül, a `palyapont_waitlist_secret` értéke azonos a WAITLIST_CRON_SECRET értékével. Futtasd a `supabase/setup/waitlist-jobs.sql` fájlt a SQL Editorban. A két, egyenként percenként futó feladat gondoskodik az ajánlatok továbbadásáról és az e-mailekről. Sikertelen küldés után két perc múlva lehetséges az újrapróbálás.
- Élesítés előtt tesztprojektben ellenőrizd a valódi regisztrációt, az e-mail megérkezését és a tesztdolgozó belépését. A helymeghatározást engedélyezett mobileszközön is próbáld ki.
