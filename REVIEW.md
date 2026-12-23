# Review instructions

## What Important means here

Reserve Important for findings that would break behavior, leak data, or are
hard to undo: incorrect logic, a crash or blank page in the browser, lost
saved games, and secrets or personal data in the repo. Style, naming, and
refactoring suggestions are Nit at most.

## Cap the nits

Report at most five Nits per review.

## Do not report

- Anything CI already enforces: lint errors and failing tests
- Anything inside `vendor/` or `package-lock.json`. Still flag a vendored
  file that was edited by hand or does not match the version in
  `vendor/README.md`

## Always check

- No secret, token, `.env` value, or personal detail is committed or logged
- Browser code needs no build step and does not import npm packages by name
- Behavior changes come with a test where the area has tests
- Changes to `.github/` keep read-only permissions and a job timeout
- `Game` in `src/game/` decides what is legal and how the game ended. Screens
  ask it and never work it out themselves
- The computer opponent may search with chess.js directly inside `src/ai/`, but
  the move it picks is still played through `Game`
- All four draws end the game on their own and give their reason: stalemate,
  threefold repetition, 50 moves and insufficient material. Checkmate comes first
- Undo against the computer goes back to the player's previous turn. With two
  players it takes back one move
- Saves hold the full move list, not only a position. A change to the save
  format still loads old saves or raises `VERSION` in `src/game/save.js`
- The game still works when browser storage is missing, full, throws, or holds
  a damaged save
