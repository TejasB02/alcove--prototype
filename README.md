# Alcove+ prototype

A prototype of the "see it in your room" moment. The web app reads a picture of a floor plan, builds the whole floor in 3D and lets you walk from room to room. The 2D plan and 3D view stay in sync, with live fit checks. Every piece can be turned round in 3D before it is added. The iPhone and Android app measures a real room and shows furniture in it through the camera.

## Layout

| Folder | What it does | Main tools |
| --- | --- | --- |
| `apps/web` | Floor plan, 3D room, shopper screens | Next.js, Three.js, React Three Fiber, Konva |
| `apps/mobile` | iPhone and Android app | Expo, React Native |
| `apps/mobile/modules/alcove-ar` | Scanning and AR | RoomPlan and AR Quick Look (Swift), ARCore and SceneView (Kotlin) |
| `packages/core` | Shared types, sample products, room state, floor plan reading, walking routes, scan clean-up, fit and collision checks | Clipper2 (`clipper2-ts`), Zustand |
| `services/layout` | Layout and budget optimiser, floor-plan image reading. Neither app uses it at the moment. | FastAPI, OR-Tools, OpenCV |
| `pipeline` | Turns a maker's 3D file into checked, compressed models and a catalogue photo | Blender, glTF Transform, Meshopt |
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
# From the project root: http://localhost:3000
npm run dev
```

The app starts at "Set up your home" (`/`) and leads to "Furnish" (`/room`). The steps at the top and the browser's Back and Forward buttons go between them, and also close and reopen the 3D preview, the full-screen view and each step of reading a plan.

Press a piece of furniture to see it in 3D, or its plus button to add it straight away. Undo and Redo are at the top, or Ctrl+Z and Ctrl+Y.

On the floor plan, drag a piece to move it, or press it for its Turn and Remove buttons. The arrow keys move the selected piece, R turns it and Delete removes it. The list under the plan has Turn and Remove buttons too.

The 3D view has three modes. "Room" shows one room from outside, "Whole floor" shows every room from above, and "Walk through" puts you at eye level: drag to look, tap the floor to walk, or use the arrow keys and WASD. Choosing another room walks you there through the doors.

"Set up your home" takes a floor plan image, or a typed size for one room. Replacing a home can be undone. The home, furniture and colours are saved in that browser only.

The adviser on the right is a design only. It shows an example chat and a voice screen, but nothing is sent and the microphone is never used.

## Reading a floor plan

Choose a picture and the app finds the rooms, doors, windows, archways and bay windows, and reads the printed names and sizes. It all runs in the browser, so the plan is never uploaded. You then see what it found, and can rename, join or remove rooms, or type one real width to correct every size.

- **Works best with** a straight-on image that has solid dark walls, like most UK property listings. For a PDF, take a screenshot.
- **Often needs correcting** with hand-drawn plans. Photos taken at an angle and plans with hollow, outlined walls may not work. You can trace one room by hand instead.
- **Without printed sizes**, the scale is judged from the width of the doors.
- **Not on the plan, so typical values are used:** ceiling height, window and sill heights, curtains, kitchen units and bathroom fittings.

The code is in `packages/core/src/floorplan` (walls and rooms) and `apps/web/lib/readPlan.ts` (printed words, using Tesseract). `npm run dev` and `npm run build` copy Tesseract's files into `apps/web/public/ocr`, which isn't committed.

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

Colours and the logo's shapes live in `packages/core/src/brand.ts`, and both apps read them from there. The app icons are separate files: `apps/web/app/icon.svg` and `apple-icon.png`, and `apps/mobile/assets`. The web app uses Cabin, with Libre Caslon for its first heading. The phone app uses Libre Caslon for headings and Cabin for everything else; both are free, open-licence fonts installed by npm.

A piece without a 3D model is shown as a plain sofa or chair shape at its stated size.

## Add a 3D model

1. Add the product and its stated size to `packages/core/data/products.json`.
2. Put the maker's file at `assets/raw/<product id>.glb` (`.gltf`, `.fbx`, `.obj` and `.blend` also work).
3. Run `npm run model -- <product id>`.
4. Set `hasModel` to `true` for that product.
5. Add it to `apps/mobile/src/models.ios.ts`, `models.android.ts` and `photos.ts` to bundle it with the phone app.

This also takes the catalogue photo. To retake photos alone, run `npm run photo`, or `npm run photo -- <product id>` for one.

A model is not published if it is more than 1 cm off the stated size, or over the triangle and file-size budgets. Set `BLENDER_PATH` if Blender is not in its default folder.

The five sample pieces are stand-ins, not makers' furniture. They, the floor and wall materials and the room lighting come from [Poly Haven](https://polyhaven.com) and are free to use (CC0).
