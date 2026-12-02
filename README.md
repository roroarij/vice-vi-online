# LEONIDA VI — Vice Online Multiplayer

A realistic 3D open-world multiplayer & AI-populated sandbox game inspired by **GTA VI**, built with **Three.js (PBR + UnrealBloom)**, **React**, **TypeScript**, **WebAudio Procedural Synth/SFX**, and **Trystero Serverless WebRTC P2P + BroadcastChannel**.

- **Repository**: `https://github.com/roroarij/vice-vi-online`
- **Auto-Deploy**: Connected to Vercel (`roroarijs-projects/vice-vi-online`) for automatic production builds on every push to `main`.

## Key Features

- **Serverless Real-Time Multiplayer + Full Solo AI Ecosystem**:
  - **Global P2P Rooms**: Players anywhere on the web join `VICE-GLOBAL` (or private room codes) over WebRTC DataChannels, plus sub-millisecond `BroadcastChannel` sync across local browser tabs.
  - **Playable Solo Anytime**: Populated with **50+ autonomous pedestrians**, **intersection-aware road traffic**, **6 AI Free-Roam Rival Players**, and **5-Star VCPD tactical police response** so the city is alive even when no one else is online.
- **Dual Protagonist Sky-Cam Switching**: Switch seamlessly between **Lucia Caminos** and **Jason Duval** (`[V]` or via Smartphone).
- **7 Driveable, Boateable & Flyable Vehicles**:
  - *Grotti Cheetah VI* (Supercar), *Bravado Banshee* (Roadster), *Declasse Tulip V8* (Muscle), *Mammoth Patriot* (SUV), *Vapid VCPD Interceptor* (with working siren & lightbar), *Shitzu Jetmax* (Offshore Speedboat), and *Buckingham Vice Maverick* (3D Helicopter).
- **Heists & Open-World Contracts** (`[P]` Leonida Smartphone):
  1. **The Leonida Reserve Heist** ($35,000)
  2. **Ocean Drive Neon Sprint** ($18,000)
  3. **Offshore Cartel Yacht Raid** ($28,000)
  4. **VIP Syndicate Hit** ($16,000)
- **4 Live Procedural Vice Radio Stations** (`[R]` in vehicles): *Flash / Vice FM 86.0*, *Radio Espantoso VI*, *Leonida Underground*, and *Ocean Drive Sunset*.

## Local Development

```bash
npm install
npm run dev
```

## Production Build

```bash
npm run build
```
