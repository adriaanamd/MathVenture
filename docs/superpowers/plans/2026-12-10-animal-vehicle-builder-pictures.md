# Mega Builder Picture Puzzles Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the emoji pictures in Mega Animal & Vehicle Builder with the six user-supplied pictures while keeping five randomly selected rounds.

**Architecture:** Copy the JPEGs into `frontend/public/assets/animal-vehicle-builder/`, then reference those paths from the existing puzzle library. Show the active full picture as an accessible guide and render each ordered piece as a proportion-preserving slice. Keep the existing game state, scoring, hints, and round selection.

**Tech Stack:** React 19, TypeScript, Vite, Vitest, Deno.

## Global Constraints

- Use the six supplied pictures and keep five random rounds per game.
- Preserve scoring, hint, feedback, completion, and animation behavior.
- Store pictures below `frontend/public/assets/` so the generated offline-media manifest includes them.
- Preserve existing test coverage and run the matching frontend CI checks.

---

### Task 1: Use supplied pictures in Mega Builder

**Files:**
- Create: `frontend/public/assets/animal-vehicle-builder/sun.jpg`
- Create: `frontend/public/assets/animal-vehicle-builder/car.jpg`
- Create: `frontend/public/assets/animal-vehicle-builder/apple.jpg`
- Create: `frontend/public/assets/animal-vehicle-builder/leaf.jpg`
- Create: `frontend/public/assets/animal-vehicle-builder/dog.jpg`
- Create: `frontend/public/assets/animal-vehicle-builder/smile.jpg`
- Modify: `frontend/src/components/games/3-sequencing/AnimalVehicleBuilder.tsx`
- Test: `frontend/src/test/games/3-sequencing/AnimalVehicleBuilder.hint.test.tsx`

**Interfaces:**
- The puzzle library stores each image path, descriptive name, source aspect ratio, piece count, and existing background color.
- `PicturePiece` accepts the image path and aspect ratio, `parts`, `orderIndex`, and `isMerged`; it renders one horizontal slice at the source ratio.
- Available piece buttons have an accessible name such as `Piece 2 of 4 from the Red Apple`.

- [x] **Step 1: Add a failing render assertion**

In `AnimalVehicleBuilder.hint.test.tsx`, add a component test that renders free play and asserts that the available piece button has an accessible name identifying its piece number and puzzle. Also assert that the rendered piece contains an image whose source begins with `/assets/animal-vehicle-builder/`.

- [x] **Step 2: Run the focused test and confirm it fails**

Run from the repository root:

```powershell
npm run test:frontend --prefix frontend -- src/test/games/3-sequencing/AnimalVehicleBuilder.hint.test.tsx
```

Expected: the new assertion fails because the game still renders emoji characters.

- [x] **Step 3: Copy the six source pictures**

Copy the supplied files in this order to the paths listed above: sun, green car, red apple, leaf, dog, and smile. Preserve their JPEG bytes and do not modify other public assets.

- [x] **Step 4: Replace emoji puzzle data and rendering**

Update `LIBRARY` to hold six picture definitions with piece counts `3, 3, 4, 4, 4, 4`. Keep the current five-item random selection and ascending difficulty sort. Show the full active picture as a labeled, accessible guide beside the puzzle prompt. Replace `EmojiPiece` with `PicturePiece`; compute each slice width from the source aspect ratio and piece count, render the full source image under a clipped viewport, and give every available piece button a descriptive accessible name. Keep scoring, hints, feedback, confetti, level progression, and completion controls unchanged.

- [x] **Step 5: Run the focused test and confirm it passes**

Run:

```powershell
npm run test:frontend --prefix frontend -- src/test/games/3-sequencing/AnimalVehicleBuilder.hint.test.tsx
```

Expected: all tests in the file pass.

- [x] **Step 6: Run frontend CI checks**

Run each lane from the repository root:

```powershell
npm run typecheck --prefix frontend
npm test --prefix frontend
npm run test:frontend --prefix frontend
npm run build --prefix frontend
```

Expected: each command exits successfully. After the build, confirm that `frontend/dist/free-play-media-manifest.json` contains all six `/assets/animal-vehicle-builder/*.jpg` URLs.
