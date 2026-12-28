# Alcove+ technical documentation

This describes how the Alcove+ prototype works today, for engineers who are new to the codebase. It was last updated on 27 December 2026. For installation and run commands, see the [README](../README.md).

**Contents**

1. [What it does](#1-what-it-does)
2. [Architecture](#2-architecture)
3. [Units and coordinates](#3-units-and-coordinates)
4. [Data model](#4-data-model)
5. [Shared state](#5-shared-state)
6. [Core logic](#6-core-logic)
7. [Reading a floor plan](#7-reading-a-floor-plan)
8. [Web app](#8-web-app)
9. [Mobile app](#9-mobile-app)
10. [Layout service](#10-layout-service)
11. [3D model pipeline](#11-3d-model-pipeline)
12. [Development and testing](#12-development-and-testing)
13. [Known limitations](#13-known-limitations)

## 1. What it does

Alcove+ lets a shopper see independent makers' furniture in their own home at its real size. They describe a room or a whole floor, add pieces from a small catalogue, and see whether each piece fits the room and will go through the door.

| Feature | Web | Mobile |
| --- | --- | --- |
| Read a whole floor from a plan image | Yes | No |
| Trace one room by hand on a plan image | Yes | Yes |
| Type a room size | Rectangle or L-shape | Rectangle only |
| Measure a room with the camera | No | iPhone and iPad with LiDAR; Android with ARCore |
| Several rooms | Yes | No |
| 2D plan with live fit checks | Yes | Yes |
| Doorway (delivery) check | Yes | Yes |
| 3D view and walk-through | Yes | No |
| Wall and floor finishes | Yes | No |
| 3D preview of one piece | Yes | Through the camera viewer only |
| Furniture adviser (chat and voice) | Design only, not connected | No |
| Undo | Undo and redo | Undo |
| See a piece in the real room (AR) | iPhone and iPad | iPhone and Android |
| Saved between visits | Yes, in the browser | No |

There are no user accounts, database, checkout or server-side storage. The catalogue is five sample products in [products.json](../packages/core/data/products.json).

## 2. Architecture

The repository is an npm workspace with a separate Python service. Both apps share `packages/core`, which holds the types, state and geometry.

```mermaid
flowchart LR
  core["packages/core<br/>types, state, geometry, plan reading"]
  web["apps/web<br/>Next.js, Three.js, Konva"]
  mobile["apps/mobile<br/>Expo, React Native"]
  ar["modules/alcove-ar<br/>Swift and Kotlin"]
  service["services/layout<br/>FastAPI, OR-Tools"]
  pipeline["pipeline<br/>Blender, glTF Transform"]
  models["apps/web/public/models"]

  core --> web
  core --> mobile
  ar -->|room scan| mobile
  core -->|stated sizes| pipeline
  pipeline -->|GLB, USDZ and photos| models
  models --> web
  models --> mobile
```

| Path | Responsibility |
| --- | --- |
| [packages/core](../packages/core) | Domain types, sample data, Zustand store, fit and doorway checks, floor plan reading, walking routes, scan clean-up, brand colours |
| [apps/web](../apps/web) | The browser app: 2D plan, 3D scene, room setup, saving |
| [apps/mobile](../apps/mobile) | The phone app: measuring, 2D plan, AR placement |
| [apps/mobile/modules/alcove-ar](../apps/mobile/modules/alcove-ar) | Native scanning and AR, as a local Expo module |
| [services/layout](../services/layout) | Chooses and positions furniture within a budget. Neither app calls it at the moment. |
| [pipeline](../pipeline) | Turns a maker's 3D file into checked, compressed models |

All the work happens on the shopper's device. Neither app calls the project's own backend.

`packages/core` is consumed as TypeScript source and has no build step. It exposes five entry points: `.`, `./store`, `./undo`, `./plan-trace` and `./products.json`. Next.js compiles it through `transpilePackages`.

## 3. Units and coordinates

- **Lengths** are whole millimetres. The exceptions are the 3D scene and the native AR code, which use metres, and measurements the shopper types, which are centimetres.
- **Money** is whole pence.
- **Plan axes:** x runs right and y runs down the page.
- **Plan to 3D:** plan x stays x, plan y becomes z, and 3D y is height. Divide by 1000.
- **Rotation** is in degrees, clockwise on the plan. The 3D scene uses the negative of it, in radians.
- **Placement position** is the centre of the piece, not its corner. At rotation 0 the back of the piece faces the top of the plan.
- **Room and home coordinates differ.** A `HomeRoom` outline is measured from the home's top left corner. A `Room`, its `keepClear` areas and its placements are measured from that room's own top left corner. `originOf(room)` gives the offset between them.

## 4. Data model

The types are in [types.ts](../packages/core/src/types.ts).

| Type | Meaning |
| --- | --- |
| `Product` | A catalogue item: name, category, price, size, and `hasModel`. The optional `packed` size is used for delivery checks. |
| `Placement` | One piece in a room: `id`, `productId`, `x`, `y`, `rotation` |
| `Home` | All rooms on one floor, the openings between them, and one ceiling height |
| `HomeRoom` | A named room with a `kind` (living, kitchen, hall and so on) and an outline polygon |
| `Opening` | A door, window or archway: a line along the middle of a wall, its thickness, the rooms it joins (`null` is outside), and a door's hinge and direction |
| `Room` | One room by itself, as the fit checks see it: outline, height, `keepClear` areas and `fittings` |
| `KeepClear` | A rectangle that must stay empty, such as a door's swing. `doorWidth` is set only when the door was really measured. |
| `Fitting` | Kitchen units or bathroom fittings that furniture must avoid |

`doorWidth` matters: doors read from a plan image are accurate enough to draw but not to promise that a sofa will go through. Those rooms leave it unset, so the doorway check waits for a typed width.

## 5. Shared state

One Zustand store, `useRoom` in [store.ts](../packages/core/src/store.ts), drives every view on both platforms.

| State | Contents |
| --- | --- |
| `home`, `activeRoom` | The whole floor, and the id of the room the shopper is in |
| `room`, `placements`, `finish` | The active room only |
| `layouts` | Placements and finishes of the other rooms, by room id |
| `isOwnRoom` | False while the shopper is still in the sample flat |
| `accessWidth` | The typed narrowest doorway in millimetres, or null |

| Action | Effect |
| --- | --- |
| `setHome`, `setRoom` | Start again with a new home, or with a single room wrapped as a one-room home |
| `enterRoom` | Stores the current room's layout and loads the next one |
| `add` | Places a piece in the first free spot, or in the middle of the room if there is none |
| `move`, `rotate`, `remove` | Change one piece. `rotate` turns it 90°. |
| `setFinish`, `setAccessWidth` | Change the decoration or the doorway width |
| `restore` | Loads a saved home |

Use `layoutOf(state, id)` to read any room's layout. The active room's entry in `layouts` can be out of date, because its live values are held at the top level.

[undo.ts](../packages/core/src/undo.ts) watches the store once `trackUndo` is called, and keeps up to 50 earlier homes. One drag is one step. Changing rooms and typing a doorway width aren't recorded.

Placements that don't fit are allowed. The interface reports the problem instead of blocking the move.

## 6. Core logic

### Fit check

`checkFit` in [geometry.ts](../packages/core/src/geometry.ts) turns a piece into its rotated footprint and uses Clipper2 polygon operations to test three things:

1. It lies inside the room outline and is no taller than the ceiling.
2. It doesn't overlap another piece or a fitting.
3. It doesn't overlap a `keepClear` area.

Overlaps up to 100 mm² are treated as rounding. `describeFit` turns the result into the message shown to the shopper.

### Doorway check

`checkDoorway` in [doorway.ts](../packages/core/src/doorway.ts) assumes the piece is carried through end-on, so its two smallest sides must clear the doorway. The door height is taken as 1981 mm, the UK standard.

| Spare space | Verdict |
| --- | --- |
| Less than 0 mm | `too-big` |
| 0 to 29 mm | `tight` |
| 30 mm or more | `fits` |

A typed width takes priority. Otherwise the widest measured door in the room is used. With neither, there is no verdict.

### Finding a free spot

`freeSpot` in [freeSpot.ts](../packages/core/src/freeSpot.ts) first tries positions with the piece's back to a straight wall, working outwards from the wall's middle in 100 mm steps. Longer walls go first, and walls the 3D camera faces count double. It then tries a 100 mm grid across the floor, at 0° and 90°.

### Kitchen and bathroom fittings

`fittingsFor` in [fittings.ts](../packages/core/src/fittings.ts) adds a likely run of kitchen units, or a bathroom suite, against the walls and clear of the doors. These are plausible stand-ins and are not read from the plan. Rooms that were measured, traced or scanned on their own get none.

### Homes and rooms

[home.ts](../packages/core/src/home.ts) contains the operations on a whole floor:

- `homeFromPlan` and `homeFromRoom` build a `Home`.
- `roomOf` extracts one `Room`, with its keep-clear areas and fittings.
- `joinRooms` and `removeRoom` correct mistakes in a plan reading.
- `routeBetween` finds the route with the fewest doors between two rooms.
- `wallsPlan` produces the wall shapes, with gaps at openings, for the 2D plan and the whole-floor view.

### Scan clean-up

`roomFromScan` in [scan.ts](../packages/core/src/scan.ts) accepts walls in any order and direction. It drops walls under 100 mm, rotates the room so its longest wall lines up with an axis, joins walls end to end, and extends or trims them to meet at corners. It throws `IncompleteScan` when there are fewer than three walls, a gap is over 1 m, or walls cross.

Hand tracing uses the same function through `roomFromPlan` in [plan.ts](../packages/core/src/plan.ts). Before that, walls within 10° of level or upright are straightened.

### Walking

`walkMap` in [walk.ts](../packages/core/src/walk.ts) shrinks each room by 280 mm for a person's shoulders, joins the rooms through doors and archways, and removes the furniture. It then builds a 100 mm grid. `pathTo` runs a breadth-first search and cuts unnecessary corners. `viewpoint` chooses where to stand when entering a room, preferring a spot far from the middle and from the windows, so the view takes in both.

## 7. Reading a floor plan

Everything runs in the browser, so the image is never uploaded.

```mermaid
flowchart TD
  A[Image chosen] --> B["Tesseract reads the printed words"]
  B --> C["Web worker runs readPlan:<br/>walls, gaps, rooms, scale"]
  C --> D["Unnamed rooms are enlarged<br/>and read again"]
  D --> E["homeFromPlan converts to millimetres"]
  E --> F["Shopper reviews and corrects"]
  F --> G["setHome, then the walk-through opens"]
```

[apps/web/lib/readPlan.ts](../apps/web/lib/readPlan.ts) handles images, Tesseract and the worker. The analysis is in [packages/core/src/floorplan](../packages/core/src/floorplan):

| File | Role |
| --- | --- |
| `raster.ts` | Pixel operations: thresholds, thickness filter, region labelling, outline tracing |
| `readPlan.ts` | Finds walls, openings, rooms and scale |
| `words.ts` | Interprets room names and printed sizes |

**How `readPlan` works**

1. **Find walls.** It tries combinations of three darkness limits and five wall thicknesses, keeping only strokes thick enough to be walls. This removes text, furniture and door swings.
2. **Find gaps** in the walls and classify each one. A quarter-circle swing means a door, lines along the gap mean a window, and an empty gap means an archway.
3. **Close the gaps and label the enclosed regions** as rooms. Gaps that separate nothing are dropped, and the step repeats up to six times.
4. **Score each attempt** on room area, doors, windows and recognised room names, and keep the best.
5. **Set the scale**, then run the best settings once more with that scale known.
6. **Tidy the outlines** into straight walls and join bay windows to their rooms.

The scale comes from the first of these that is available, and is reported as `scaleFrom`:

| `scaleFrom` | Source |
| --- | --- |
| `sizes` | Room sizes printed on the plan, in metres, feet and inches, millimetres or centimetres |
| `doors` | The median door width, assumed to be 800 mm including the frame |
| `guess` | The whole home, assumed to be about 9 m across |

`readPlan` returns `null` when it finds no rooms, and the web app then offers another picture or hand tracing. If Tesseract fails to load, rooms are still found but have no printed names or sizes.

On the review screen the shopper can rename, join or remove rooms. Typing one real room width rescales the whole home.

## 8. Web app

There are two pages: [`/`](../apps/web/app/page.tsx) renders `RoomSetup` and [`/room`](../apps/web/app/room/page.tsx) renders `Workspace`. The 2D and 3D views load only in the browser because they need canvas APIs.

Steps and overlays are kept in the address, so Back and Forward work everywhere: `?step=plan` and `?step=trace` on the first page, and `?piece=<id>`, `?large=1` and `?view=walk` on the second. [overlay.ts](../apps/web/lib/overlay.ts) opens and closes them.

| Component | Role |
| --- | --- |
| [Workspace](../apps/web/components/Workspace.tsx) | The room page: view controls, and which panels show at each screen size |
| [AppShell](../apps/web/components/AppShell.tsx) | Shared by both pages: saving, undo, messages, and the floor plan being worked on |
| [AppHeader](../apps/web/components/AppHeader.tsx) | The bar with the steps |
| [Catalogue](../apps/web/components/Catalogue.tsx) | Grid of furniture with photos, search and type filter |
| [ProductPreview](../apps/web/components/ProductPreview.tsx) | One piece in 3D, with its size, fit and doorway checks |
| [PieceList](../apps/web/components/PieceList.tsx) | Pieces in the room, with verdicts and total |
| [Adviser](../apps/web/components/Adviser.tsx) | Chat and voice design. Every control that would send something is disabled. |
| [RoomSetup](../apps/web/components/RoomSetup.tsx) | Plan upload and typed sizes |
| [PlanReview](../apps/web/components/PlanReview.tsx) | Runs the plan reader and shows the result for correction |
| [PlanTracer](../apps/web/components/PlanTracer.tsx) | Hand tracing: corners, doors, then one wall's length |
| [FloorPlan](../apps/web/components/FloorPlan.tsx) | 2D plan in Konva. Drag to move, press to select, press another room to enter it. The arrow keys, R and Delete work on the selected piece. |
| [RoomScene](../apps/web/components/RoomScene.tsx) | The 3D scene and its camera modes |
| [Finishes](../apps/web/components/Finishes.tsx) | Six wall colours and six floors, chosen per room |

### Screen sizes

| Width | Layout |
| --- | --- |
| Under 760 px | One panel at a time, with tabs along the bottom |
| 760 to 1199 px | Catalogue and room. The adviser slides over from the right. |
| 1200 px and over | Catalogue, room and adviser side by side |

The plan and 3D view share one space, and appear side by side when the middle column is at least 900 px wide. That space has its own height in `globals.css`, so other content can't squash it.

### 3D scene

`RoomScene` has three modes:

| Mode | Behaviour |
| --- | --- |
| `room` | The active room from outside. Walls facing away from the camera aren't drawn. |
| `floor` | Every room from above, cut off at 1.45 m. Shown only when there is more than one room. |
| `walk` | Eye level at 1.58 m. Drag to look, tap the floor to walk, or use the keyboard. Choosing another room walks there through the doors. |

In walk mode, W, A, S, D and the up and down arrows move; Q, E and the left and right arrows turn.

The code in [components/scene](../apps/web/components/scene) generates walls, openings, woodwork and fittings from the `Home`; none of them are model files. Heights that a plan can't show, such as window sills, use typical UK values from `heightsOf` in [geometry.ts](../apps/web/components/scene/geometry.ts).

- **Furniture** appears as a plain shape first, then the light model, then the full model.
- **Rendering is on demand** (`frameloop="demand"`). Code that changes the scene outside React must call `invalidate()`.
- **Soft shadows** in corners and under furniture are drawn to a texture per room, not calculated per frame.

### Saving

[savedHome.ts](../apps/web/lib/savedHome.ts) writes the home, layouts, finishes and doorway width to `localStorage` under `alcove-home-1` on every store change. On load it ignores unusable data and drops products that no longer exist. Change the key's number if the shape of `SavedHome` changes.

### AR in the browser

[ar.ts](../apps/web/lib/ar.ts) opens the product's USDZ file in Apple's AR Quick Look with resizing turned off. The button appears only on iPhones and iPads.

### Configuration

The web app has no settings of its own.

`npm run dev` and `npm run build` first copy the Tesseract files into `public/ocr`, which is not committed.

## 9. Mobile app

The app has two states, held in [App.tsx](../apps/mobile/src/App.tsx) without a navigation library:

- [MeasureScreen](../apps/mobile/src/MeasureScreen.tsx) gets a room by camera scan, plan tracing ([PlanScreen](../apps/mobile/src/PlanScreen.tsx)) or typed size.
- [RoomScreen](../apps/mobile/src/RoomScreen.tsx) shows the 2D plan, a grid of furniture, and the fit and doorway checks. Pressing a piece opens [ProductSheet](../apps/mobile/src/ProductSheet.tsx), which has the AR button.

Every screen works upright and on its side, and on iPads. Wide screens put the plan beside the rest instead of above it.

Tracing shares the `usePlanTrace` hook with the web app. The room and its furniture are lost when the app closes.

### Native module

[AlcoveAr.ts](../apps/mobile/modules/alcove-ar/src/AlcoveAr.ts) exposes four functions:

| Function | iOS | Android |
| --- | --- | --- |
| `canScanRoom()` | True when RoomPlan is supported (LiDAR) | True when ARCore is supported |
| `canPlaceInRoom()` | True when ARKit world tracking is supported | True when ARCore is supported |
| `scanRoom()` | RoomPlan guided scan: walls, doors and height | The shopper marks each floor corner. No doors or height are returned. |
| `placeInRoom(uri, name)` | AR Quick Look, resizing off | SceneView at real size, resizing off |

`scanRoom` returns the `RoomScan` shape from [scan.ts](../packages/core/src/scan.ts), or `null` if the shopper cancels. Android walls are always marked as not confident, so the app asks the shopper to check the sizes. When height is missing, 2400 mm is used.

Models are bundled with the app: USDZ on iOS in [models.ios.ts](../apps/mobile/src/models.ios.ts) and GLB on Android in [models.android.ts](../apps/mobile/src/models.android.ts). Both import from `apps/web/public/models`, so the two apps use the same files.

The native code means Expo Go can't run the app. See the README for how to build it.

## 10. Layout service

Neither app calls this service at the moment. It is a stateless FastAPI app in [main.py](../services/layout/alcove_layout/main.py). It has no authentication. Interactive API documentation is at `/docs` while it runs.

| Endpoint | Purpose | Errors |
| --- | --- | --- |
| `GET /health` | Returns `{"status": "ok"}` | |
| `POST /optimise` | Chooses and positions products | 422 if the request is invalid or the room isn't an upright rectangle |
| `POST /floor-plan/walls` | Finds long straight dark lines in an uploaded image, in pixels | 413 over 10 MB, 422 if it isn't an image |

Floor plans are read in the browser, as described in [section 7](#7-reading-a-floor-plan).

### `POST /optimise`

Fields use camelCase. Lengths are whole millimetres, and up to 50 products are accepted.

```json
{
  "room": {
    "outline": [{ "x": 0, "y": 0 }, { "x": 4200, "y": 0 }, { "x": 4200, "y": 3600 }, { "x": 0, "y": 3600 }],
    "height": 2400,
    "keepClear": [{ "id": "door", "x": 3300, "y": 2700, "width": 900, "depth": 900 }]
  },
  "products": [
    { "id": "ada-sofa", "pricePence": 129000, "size": { "width": 1571, "depth": 658, "height": 797 } }
  ],
  "budgetPence": 200000
}
```

The response has this shape. The position shown is only an example, because the solver can choose any valid one:

```json
{
  "placements": [
    { "id": "ada-sofa", "productId": "ada-sofa", "x": 785, "y": 329, "rotation": 0 }
  ]
}
```

[optimiser.py](../services/layout/alcove_layout/optimiser.py) uses the OR-Tools CP-SAT solver:

- Each product is used at most once, at 0° or 90°.
- Pieces can't overlap each other or a keep-clear area, and must stay inside the room.
- The total price can't exceed the budget.
- The goal is to cover as much floor as possible. The code marks this as a placeholder until there are style scores.
- The solver stops after 2 seconds and returns the best result so far. An empty list means nothing suitable was found.

The request models in [models.py](../services/layout/alcove_layout/models.py) are a hand-written copy of the TypeScript types, so change both together.

## 11. 3D model pipeline

`npm run model -- <product id>` runs [build-model.mjs](../pipeline/src/build-model.mjs):

1. Finds `assets/raw/<id>` as `.glb`, `.gltf`, `.fbx`, `.obj` or `.blend`.
2. Runs [prepare.py](../pipeline/blender/prepare.py) in Blender, which stands the piece on the floor, centres it, and exports a master GLB and a USDZ.
3. Checks the master is within 10 mm of the product's stated width, depth and height.
4. Builds two compressed versions, simplified to their triangle budgets, with JPEG textures and Meshopt compression.
5. Checks both against their budgets, and checks their sizes again.
6. Publishes to `apps/web/public/models/<id>/` only if every check passes.
7. Takes the catalogue photo, `photo.webp`, with [photo.py](../pipeline/blender/photo.py). `npm run photo` does this step alone.

| File | Triangles, at most | File size, at most | Texture size |
| --- | --- | --- | --- |
| `light.glb` | 5,000 | 500 KB | 256 px |
| `full.glb` | 50,000 | 3 MB | 1024 px |
| `model.usdz` | Not checked | Not checked | Unchanged |

The README lists the steps for adding a product.

## 12. Development and testing

Setup and run commands are in the [README](../README.md#set-up). These are the checks:

| Command | Covers |
| --- | --- |
| `npm test` | 88 Vitest tests in `packages/core` |
| `npm run typecheck` | `core`, `web` and `mobile` |
| `npm run build` | Production build of the web app |
| `python -m pytest`, from `services/layout` | 6 tests of the API and optimiser |

The web components, mobile screens, native modules and pipeline have no automated tests. The repository has no continuous integration or linter configuration.

**Changes that touch more than one place**

| Change | Also update |
| --- | --- |
| `Product`, `Room`, `KeepClear` or `Placement` types | `services/layout/alcove_layout/models.py` |
| `RoomScan` type | `RoomScanFormat.swift` and `RoomScanContract.kt` |
| Shape of `SavedHome` | The storage key in `savedHome.ts` |
| A new product with a model | `products.json`, `models.ios.ts`, `models.android.ts` and `photos.ts` |
| A new finish | `apps/web/lib/finishes.ts`, plus textures in `public/materials` for a floor |

## 13. Known limitations

**Layout service**

- Only rectangular rooms are supported.
- The service ignores `fittings`, so a suggestion for a kitchen or bathroom can overlap the units or suite.
- Pieces are packed by floor area, without regard to style, comfort or walking space.

**Floor plans**

- Works best on straight-on images with solid dark walls. Angled photos, hand-drawn plans and hollow walls may fail.
- PDFs aren't supported; the shopper needs to take a screenshot.
- Only one floor is modelled. There are no stairs or upper levels.
- Tesseract is loaded with English only.
- Ceiling, window and sill heights are typical values, not measurements.

**Fit and delivery**

- Furniture is treated as a solid rectangular box.
- The doorway check ignores turns in halls, stairs and lifts, and assumes a standard door height.

**Rooms and platforms**

- Rooms that were typed, traced or scanned have no windows. Typed rooms and Android scans have no doors either.
- The mobile app doesn't save, and has no 3D room view or multi-room support.
- Homes don't sync between the web and mobile apps.

**Before a public release**

- The layout service has no authentication or rate limiting.
- The five products are free sample models from Poly Haven, not makers' furniture.
- The app identifier `com.alcoveplus.prototype` needs replacing, and `eas.json` has no production build profile.
