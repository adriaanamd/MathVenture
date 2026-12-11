# Mega Builder Picture Puzzles

## Goal

Replace the emoji puzzle images in **Mega Animal & Vehicle Builder** with the
six pictures supplied for this change. Keep the existing five-round game flow:
each play randomly selects five of the six pictures.

## Design

- Store semantic copies of the supplied JPEGs under
  `frontend/public/assets/animal-vehicle-builder/` (sun, car, apple, leaf, dog,
  and smile).
- Use each picture as one puzzle definition. Assign three or four ordered
  pieces to each picture.
- Keep the full active picture visible as a labeled, accessible guide while
  players assemble its pieces.
- Render each piece as a slice of its source picture. Preserve the source image's
  proportions so the completed pieces reconstruct the recognizable picture.
- Continue selecting five definitions at random, sorting the chosen puzzles by
  piece count, and advancing through five rounds.
- Preserve the current scoring, hint, feedback, completion, and animation
  behavior. Add accessible text alternatives for the picture slices.
- Keep the images under `public/assets` so the existing generated free-play
  media manifest includes them for offline use.

## Acceptance criteria

1. The game uses all six supplied pictures as its pool and chooses five per play.
2. Each round shows its full picture as a guide while the player reassembles
   ordered slices with the existing tap interaction.
3. Existing game controls, hint behavior, and scoring still work.
4. The frontend typecheck, test, and build CI lanes pass.
