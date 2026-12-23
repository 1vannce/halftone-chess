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
