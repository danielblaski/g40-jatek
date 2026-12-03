# G40 – születésnapi játék

Közös kvízjáték: a tévén (iPadről tükrözve) fut a közös képernyő, mindenki a saját telefonján szavaz.

- `host.html` – tévés képernyő (ezt nyitja meg a játékmester az iPaden)
- `index.html` – telefonos választó (a tévén látható QR-kód erre mutat)

A kérdések nincsenek a repóban. A játékmester a Tartalom fülön illeszti be őket a táblázatból, és csak az ő böngészőjében tárolódnak.
A telefonok és a tévés oldal közvetlenül (WebRTC, PeerJS) kapcsolódnak egymáshoz, saját szerver nincs.
