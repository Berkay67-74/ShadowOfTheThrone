# Shadow of the Throne

3D isometric hack-and-slash action RPG — medieval fantasy, low-poly assets (Blender bpy → GLB veya Three.js procedural yedek), Tone.js SFX ve döngülü arka plan müziği.

## Gereksinimler

- [Node.js](https://nodejs.org/) 18+
- (İsteğe bağlı) [Blender](https://www.blender.org/) 4.x/5.x — `public/models/*.glb` üretmek için

## Kurulum ve çalıştırma

```bash
npm install
npm run dev
```

Tarayıcı: `http://localhost:5173` (genelde).

**Taht Avlusuna Gir** ile ses + müzik başlar (tarayıcı kullanıcı etkileşimi zorunlu).

```bash
npm run build
npm run preview
```

### Blender varlıkları

```bash
npm run export:blender
```

Bu komut `blender/build_assets.py` ile oyuncu, düşmanlar, taht ve props için procedural GLB üretir (`public/models/`). Blender yoksa veya GLB yüklenemezse oyun otomatik olarak `ProceduralMeshes` kullanır.

## Kontroller

| Girdi | Eylem |
|--------|--------|
| **W A S D** / oklar | Hareket |
| **Sağ tık** | Tıkla-yürü |
| **Fare** | Nişan |
| **Sol tık** / **Space** | Saldırı |
| **1 / 2 / 3** | Kesik / Sıçra / Kalkan |
| **I** / **C** | Karakter paneli |
| **Esc** | Duraklat (savaş donar) |

Duraklat menüsünden **Ses** ile müzik ve SFX birlikte kapatılıp açılır.

## Ses

- **GameAudio** (`src/audio/GameAudio.ts`): master bus, medieval SFX, D-minor döngülü müzik (`Tone.Transport`).
- Müzik yalnızca başlat düğmesinden sonra; mute tüm çıkışı keser.

## Mimari

- `MeshFactory`: `GltfMeshFactory` → yedek `ProceduralMeshes`
- `blender/build_assets.py`: bpy ile düşük poligon üretim + glTF export