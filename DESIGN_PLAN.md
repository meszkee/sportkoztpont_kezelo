# PályaPont – Letisztult Design Terv (`feature/clean-design`)

## Cél
Az alkalmazás vizuális zajának, ismétlődő kereteinek és túl hosszú kártyáinak csökkentése, úgy hogy minden Sprint 1–3 és pilot-hardening funkció, valamint a világos és sötét téma maradéktalanul megmaradjon.

## Alapelvek
1. **Nyugodt, tipográfia-alapú hierarchia:** felesleges kiemelő sávok, dupla keretek (`topSpecular`) és chip-felhők eltávolítása; tiszta felületek és egységes 8pt ritmus.
2. **Fotók csak ott, ahol értéket adnak:** sportfotók kizárólag a játékosi felfedező körhintában (`CourtBrowser`) és a foglalási modal fejlécében jelennek meg; a listaelemek, profil és admin felület letisztult felületeket használ.
3. **Fokozatos kibontás (progressive disclosure):** a másodlagos részletek (résztvevők listája, admin lezárások, központ adatok, pontrendszer szabályai, régebbi pontelőzmények) alapból összecsukva jelennek meg.
4. **Egysoros, gyorsan áttekinthető adatok:** a több soros badge-csoportok helyett rövid, tabuláris számokkal írt összefoglaló sorok.
5. **Témakövetés és Android-stabilitás:** világos módban `#F5F7FB` háttér és natív opák `#FFFFFF` kártyák (`elevation: 0` Androidon), sötét módban `#070B14` éjszakai csarnok paletta; változatlan márka-színek (`#2F56D9` / `#3D6BFF` kék, `#FF8A2A` narancs).

## Képernyőnkénti változtatások
- **Közös komponensek (`designSystem.ts`, `IOSPrimitives.tsx`):** letisztultabb világos háttér, `topSpecular` vonal eltávolítása a kártyákról, letisztult uppercase `IOSSectionHeader` oldalsó kék sáv nélkül, finomabb `IOSBanner` bal oldali vastag csík nélkül.
- **Résztvevők panel (`ParticipantsLivePanel.tsx`):** alapból összecsukott egysoros összefoglaló (`2 érkezett · 3/8 jön`), koppintásra nyíló letisztult lista színes státuszpöttyökkel.
- **Foglalásaim & Napi nézet (`bookings.tsx`):** ismétlődő fotóbannerek eltávolítása; kompakt (~150–185 px) kártyák sport ikonnal, státusz badge-dzsel, egysoros ár/létszám adattal és egyetlen kompakt gombsorral (check-in / meghívó / lemondás).
- **Kimutatások (`reports.tsx`):** kompakt fejléc és vízszintesen görgethető egy-soros sport/pálya szűrők, így a KPI-összesítő és a kihasználtsági diagram azonnal a hajtás felett látható; felesleges magyarázó bekezdések törölve.
- **Pályakezelés (`admin.tsx`):** fotós hero helyett letisztult fejléc + lapos 3 oszlopos KPI sáv; letisztult pályasorok chip-felhő nélkül; `Lezárások`, `Sportközpont` és `Pontrendszer szabályai` összecsukható harmonika kártyákban (mint a `Felhasználók`).
- **Profil (`profile.tsx`, `PointsMatrix.tsx`):** fotómentes, témához alkalmazkodó profilkártya és pontmátrix; a pontelőzmények alapból a legutóbbi 5 elemet mutatják kibontás opcióval.
- **Foglalási modal & felfedező (`BookingModal.tsx`, `CourtBrowser.tsx`):** kompaktabb fejléc (a csúszka magasabbra kerül), felesleges helyszíni fizetés banner beolvasztva a rövid lábjegyzetbe.

## Ellenőrzési szempontok
- `npx tsc --noEmit` – 0 hiba.
- `npm test` – minden teszt sikeres.
- Élő mobil nézet (`390×844`) ellenőrzése sötét és világos témában Játékos, Recepciós és Vezető fiókkal, 0 konzolhibával.
