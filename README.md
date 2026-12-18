# G40 – születésnapi játék

Közös kvízjáték: a tévén (iPadről tükrözve) fut a közös képernyő, mindenki a saját telefonján szavaz.

- `host.html` – tévés képernyő (ezt nyitja meg a játékmester az iPaden)
- `index.html` – telefonos választó (a tévén látható QR-kód erre mutat)

A kérdések nincsenek a repóban. A játékmester a Tartalom fülön egy gombbal tölti le őket a kérdésgyűjtő táblázatból (webapp címe és játék token kell hozzá, mindkettő a táblázat Linkek lapján van), vagy kézzel illeszti be. Csak az ő böngészőjében tárolódnak.
A telefonok és a tévés oldal közvetlenül (WebRTC, PeerJS) kapcsolódnak egymáshoz, saját szerver nincs.

A kérdésekhez feltöltött fotók, videók és hangok privát Drive-fájlok maradnak: a kérdésgyűjtő webapp a játék tokenjével adja ki őket, a tévés oldal pedig az eszköz saját tárolójába (IndexedDB) menti. A YouTube- és Spotify-linkek beágyazva szólnak; zenekitalálós kérdésnél a cím és a kép a felfedésig rejtve marad.

Takarás: egy fotó kijelölt részei a felfedésig homályosan jelennek meg (`mask.js`, `mask.css`). A kijelölést a feltöltő rajzolja a kérdésgyűjtő felületen, vagy a játékmester a Tartalom fülön; a táblázat Takarás oszlopában tárolódik, az eredeti kép nem változik. A kérdésgyűjtő webapp ezt a két fájlt innen tölti be.

Helyszínek: a lista a táblázat Helyszínek lapján él (név, szélesség, hosszúság, ország), a `game.js`-ben csak az alaplista van. A Tartalom fülön lehet újat felvenni, átnevezni és a térképen áthelyezni; a névkereső az OpenStreetMap Nominatim szolgáltatását használja. A pöttyök helyét a játék a koordinátákból számolja.

Zenerészlet: egy Spotify- vagy YouTube-linkből csak egy részlet is szólhat. Megadható a táblázat Részlet oszlopában (például `1:05-1:35`), vagy a link végén (`…/track/xyz#1:05-1:35`). Spotify-linknél a Tartalom fülön a Részlet kiválasztása gombbal hallgatás közben is kijelölhető; ez csak az adott eszközön mentődik, a táblázatba a felkínált linket kell bemásolni. A Spotify beágyazott lejátszója bejelentkezés nélkül csak 30 mp-es előnézetet ad, abban a részlet nem állítható be. A kérdésgyűjtő felületen a `reszlet.js` ad Kezdet és Vége mezőt (Spotify-linknél lejátszóval és Most gombokkal) a link mező alá; a részletet a link végére írja.

Diaszerű nézet: ha egy feladathoz fotó, videó vagy zene tartozik, a tévén görgetés nélkül két oszlop jelenik meg (balra nagyban a média, jobbra a kérdés), a sztori felfedéskor a képre úszik. Slideshow: ha a táblázat Fájl link cellájában több Drive-link van (sortöréssel vagy szóközzel elválasztva), a képek 5 mp-enként áttűnéssel követik egymást, és ha a sorban zenelink is van, a zene címe a felfedésig rejtve marad. A feltöltött hang és videó a feladat megnyitásakor magától elindul (az iPad az első érintéskor engedélyezi); Spotify és YouTube esetén ez nem mindig sikerül, ott a lejátszót kell megérinteni. A kezdőlap magától letölti a hiányzó fájlokat az iPadre, és kiírja, hány van meg; játék közben a következő feladat képei előre betöltődnek.

Ünnepi pillanatok: a kérdésgyűjtőben két nem kérdés típusú sor is felvehető. A **korszakzáró fotó** (Korszak + fotó + felirat) a korszak utolsó kérdése után teljes képernyős plakátként jelenik meg, fanfárral, konfettivel és a korszak bajnokával; ha egy korszakhoz nincs, a játék alapfelirattal mutatja a záróképernyőt. A **Gábor-pillanat** (fotó + mondás) két kérdés között, véletlenszerűen ugrik fel, legalább három kérdésnyi szünettel. Aki zsinórban legalább háromszor talál, a felfedéskor **Gábor-szakértő** feliratot kap a tévén és a telefonján.

Játékmenet (Időgép): alapból nem kronologikus a sorrend. Játékonként egyszer sorsolódik egy kevert idővonal, és el is mentődik, így a Vissza gomb és az újratöltés is működik. Az első félidőben minden korszak keverve jön, a másodikban a korszakok véletlen sorrendben, egyenként lezárulnak, mindegyik a saját korszakzárójával és bajnokával. Egymás után lehetőleg nem jön ugyanaz a korszak, ugyanaz a mesélő vagy ugyanaz a feladattípus (`GAME.timeline`). A Tartalom fülön látszik a sorsolt idővonal (a cellák színe a korszak, a betűk a mesélő, ★ a korszakzáró), ott lehet újrasorsolni, vagy visszaváltani a régi, kronologikus sorrendre. Ha egy korszakhoz több korszakzáró fotó van, a plakáton 5 másodpercenként váltják egymást.

Kezdőképernyő: a `host.html` megnyitásakor először a G40 Szülinapp nyitókép (`kezdokep.jpg`) jelenik meg teljes képernyőn; érintésre vagy billentyűre eltűnik, és alatta a megszokott kezdőlap látszik.

Próbajáték: a Kezdőlapon („Próbajáték álkérdésekkel”) vagy a Tartalom fülön indítható. A valódi kérdéssor szerkezetét játssza le (sorrend, korszakok, feladattípusok, mesélők, helyszínek és térkép, pontozás, korszakzárók, Gábor-pillanatok, Gábor-szakértő), de a kérdések, a válaszok és a sztorik helyén álszöveg áll („3. feladat · tini · A–D kérdés fotóval”, „A válasz” … „D válasz”), a fotók, videók és zenék helyén szürke helykitöltő. Ahol a valódi kérdésnek van megadott helyes válasza, ott egy attól független betű lesz a helyes. Próbajáték közben a Tartalom fül listája is álszöveget mutat. A valódi játék állása félre kerül, és a „Kilépés a próbajátékból” gombbal visszajön.
