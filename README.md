# 🏹 Hunger Games 2D - Panem Arena

Ett 2D överlevnads- och stridsspel inspirerat av Hungerspelen! Utvecklat med **TypeScript**, **HTML5 Canvas 2D**, **Vite** och **PeerJS** för flerspelarläge i realtid.

![Hunger Games 2D Banner](https://img.shields.io/badge/Hunger%20Games-2D-gold?style=for-the-badge)
![TypeScript](https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=for-the-badge&logo=vite&logoColor=white)
![PeerJS](https://img.shields.io/badge/PeerJS-WebRTC-red?style=for-the-badge)

---

## 🌟 Funktioner

* **12 Distrikt & 24 Tributer:** Välj vilket distrikt du vill representera (Distrikt 1 till 12) och din karaktär. Varje distrikt har unika styrkor och egenskaper (karriärist-bonus, hastighet, pilbåge, etc.).
* **Allierad Distriktspartner:** Din partner (t.ex. Peeta om du spelar som Katniss) håller ihop med dig, hjälper till att samla förnödenheter och slåss vid din sida mot fiender!
* **Startsekvensen & Landminorna:** 
  * Alla 24 tributer startar på metallplattor i en ring runt Ymnighetshornet.
  * 10 sekunders nedräkning. **Kliver man av startplattan för tidigt sprängs man omedelbart av en landmina!** 💥
  * Gonggongen slår vid 0 och det kaotiska blodbadet i mitten börjar.
* **Ymnighetshornet & Terräng:**
  * Svärd, jaktbågar & pilar, spjut, kastknivar, bröd och första hjälpen-paket.
  * Buskar där man kan **kamouflera sig** (blir halvt genomskinlig för fiender).
  * En arena med sex namngivna områden med egna förråd. Följ stigarna till stenbrottet, utforska myrruinen eller ta bron till flodlägret.
  * Vattendrag som saktar ner rörelse, samt träd och klippor som ger skydd mot pilar.
* **Kanonljud & Ljudeffekter:**
  * Procedurgenererat ljud med Web Audio API: Det ikoniska **kanonljudet (BOOM)** varje gång en tribut stupar, gonggong, explosioner, pilar och träffar.
  * Killfeed som visar vem som eliminerat vem i realtid.
* **Multiplayer via PeerJS:**
  * Spela Solo mot 23 AI-tributer direkt.
  * Eller skapa ett rum (Värd) och dela en enkel rumskod med dina vänner för att spela tillsammans utan att behöva sätta upp en egen server!

---

## 🎮 Kontroller

| Tangent / Klick | Handling |
| :--- | :--- |
| **W, A, S, D** | Rörelse i arenan |
| **Muspekaren** | Sikta och titta åt det hållet |
| **Vänsterklick** | Attackera (slå med nävar, svinga svärd/kniv eller skjuta pil) |
| **Shift** | Spurta (kostar stamina) |
| **Q** | Ät bröd (+25 HP & +stamina) |
| **F** | Första hjälpen (+45 HP) |
| **M** | Öppna eller stäng arenakartan |

---

## 🚀 Kom igång lokalt

1. **Klona repot:**
   ```bash
   git clone https://github.com/Ompalompaaa/honga-game.git
   cd honga-game
   ```

2. **Installera beroenden:**
   ```bash
   npm install
   ```

3. **Starta utvecklingsservern:**
   ```bash
   npm run dev
   ```

4. Öppna webbläsaren på `http://localhost:5173/` och kliv upp på startplattan!

---

*”Må oddsen alltid vara på er sida!”*
