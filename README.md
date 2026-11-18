# PályaPont – Sportközpont foglaló és jelenléti alkalmazás

Expo (React Native + Web) alkalmazás a **PályaPont** sportközpont-foglaló rendszerhez, **Supabase** (Auth + PostgreSQL + RLS + Realtime) backend integrációval.

## Sprint 1 MVP funkciók (29 SP)

- **US-01 – Regisztráció és bejelentkezés:** egyedi e-mail-cím és normalizált telefonszám, jelszó-hash, e-mail megerősítés, 100 induló megbízhatósági pont és pontváltozási napló.
- **US-11 – Pályák kezelése és lezárása:** sportközpont adatai és GPS-koordinátái, pályák létrehozása/módosítása/törlése, időszakos lezárás előzetes ütközésvizsgálattal és érintett játékosok automatikus értesítésével.
- **US-12 – Osztható terem:** szülőterem és részpályák (pl. `Nagyterem` ↔ `Kosár A`, `Kosár B`) kölcsönös kizárása, miközben a részpályák párhuzamosan foglalhatók.
- **US-02 – Szabad időpontok és foglalás:** 14 napos naptár órás bontásban, óradíj és fejenkénti ár **dinárban (`din` / `RSD`)**, *„Fizetés a helyszínen”* jelzés, 24 órás lemondási szabály, valamint 50 pont alatti korlátozás (egyszerre max. 1 aktív foglalás).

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
   - Nyisd meg a `supabase/migrations/20261118143127_palyapont_sprint1.sql` fájlt, és futtasd le a Supabase Dashboard **SQL Editor**-ában (vagy `npx supabase db push` paranccsal).

4. Alkalmazás indítása:
   ```bash
   npx expo start -c
   ```
   Webes nézethez válaszd a `w` opciót vagy futtasd az `npm run web` parancsot.
