# Alcove+ prototype

A prototype of the "see it in your room" moment. The web app shows a 2D floor plan and a 3D room that stay in sync, with live fit checks and suggested layouts within a budget. The iPhone and Android app measures a real room and shows furniture in it through the camera.

## Layout

| Folder | What it does | Main tools |
| --- | --- | --- |
| `apps/web` | Floor plan, 3D room, shopper screens | Next.js, Three.js, React Three Fiber, Konva |
| `apps/mobile` | iPhone and Android app | Expo, React Native |
| `apps/mobile/modules/alcove-ar` | Scanning and AR | RoomPlan and AR Quick Look (Swift), ARCore and SceneView (Kotlin) |
| `packages/core` | Shared types, sample products, room state, scan clean-up, fit and collision checks | Clipper2 (`clipper2-ts`), Zustand |
| `services/layout` | Layout and budget optimiser, floor-plan image reading | FastAPI, OR-Tools, OpenCV |
| `pipeline` | Turns a maker's 3D file into checked, compressed models | Blender, glTF Transform, Meshopt, KTX2 |
| `assets/raw` | Maker files going into the pipeline | |
| `assets/brand` | Logo and mark, as SVG and PNG | |

Lengths are whole millimetres everywhere except inside the 3D scene, which uses metres.

## Set up

You need Node.js 24 or later, Python 3.12, and Blender 4.3 (only for the pipeline).

```powershell
npm install

cd services/layout
py -3.12 -m venv .venv
.venv\Scripts\python -m pip install -e ".[dev]"
```

PyTorch and ONNX Runtime are optional, because nothing uses them yet: `pip install -e ".[dev,ml]"`.

## Run

```powershell
# Terminal 1, from the project root: http://localhost:3000
npm run dev

# Terminal 2, from services/layout: only needed for "Suggest a layout"
.venv\Scripts\python -m uvicorn alcove_layout.main:app --reload
```

On the floor plan, drag to move a piece, double-click to turn it and right-click to remove it. The list under the plan has Turn and Remove buttons too.

"Set up your room" (later "Change room") lets you trace a floor plan image or type a size, for a rectangle or an L-shape. The room, furniture and colours are saved in that browser only. Use a straight-on image, not an angled photo; for a PDF, take a screenshot.

The doorway check compares a piece's slimmest side with the narrowest doorway. It treats each piece as a solid box and doesn't check turns in halls or on stairs. If a piece ships smaller than its full size (legs off, or in parts), add `packed` to it in `products.json`.

## Open the web app on a phone

`npm run dev` only answers this computer. For a phone on the same Wi-Fi, use `npm run build`, then `npm start -w @alcove/web`, and open `http://<this computer's IP address>:3000`. On an iPhone or iPad, pieces with a 3D model also have a "See it in your room" button that opens them in AR. Android and computers don't show it. Browsers can't scan rooms, so that needs the phone app.

## Run on a phone

| | iPhone | Android |
| --- | --- | --- |
| Measure a room | Automatic scan of walls and doors, on iPhones and iPads with LiDAR | Mark each corner through the camera; doors aren't detected |
| From a floor plan | Pick an image, tap the corners and doors, give one wall's length | The same |
| No scanner or plan | Type the size in | Type the size in |
| See a piece at true size | Any iPhone that supports AR | Phones that support Google Play Services for AR |

The app has its own native code, so Expo Go can't run it. Build it once, install it, then start the dev server with `npm run mobile`. Scanning and AR need a real phone, not a simulator.

**Android, on this computer:** install Android Studio, connect a phone with USB debugging on, then run `npm run android -w @alcove/mobile`.

**iPhone, or Android without Android Studio:** build in the cloud with an Expo account. iPhone builds also need a paid Apple Developer account, because Apple's tools don't run on Windows.

```powershell
cd apps/mobile
npx eas-cli@latest build --profile development --platform ios   # or android
```

Before a release, change `com.alcoveplus.prototype` in `apps/mobile/app.json` to an identifier you own.

## Check

```powershell
npm test
npm run typecheck
npm run build
cd services/layout; .venv\Scripts\python -m pytest
```

## Look and feel

Colours and the logo's shapes live in `packages/core/src/brand.ts`, and both apps read them from there. The app icons are separate files: `apps/web/app/icon.svg` and `apple-icon.png`, and `apps/mobile/assets`. Headings use Libre Caslon and everything else uses Cabin; both are free, open-licence fonts installed by npm.

A piece without a 3D model is shown as a plain sofa or chair shape at its stated size.

## Add a 3D model

1. Add the product and its stated size to `packages/core/data/products.json`.
2. Put the maker's file at `assets/raw/<product id>.glb` (`.gltf`, `.fbx`, `.obj` and `.blend` also work).
3. Run `npm run model -- <product id>`.
4. Set `hasModel` to `true` for that product.
5. Add it to `apps/mobile/src/models.ios.ts` and `models.android.ts` to bundle it with the phone app.

A model is not published if it is more than 1 cm off the stated size, or over the triangle and file-size budgets. Models with textures also need [KTX-Software](https://github.com/KhronosGroup/KTX-Software/releases) on the PATH. Set `BLENDER_PATH` if Blender is not in its default folder.

`assets/raw/ada-sofa.glb` is a stand-in made by `pipeline/blender/make_sample_sofa.py`.
