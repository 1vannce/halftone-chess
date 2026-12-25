# Project instructions

## Project
- Purpose: a 3D cartoon chess game in black, white and gray, played against the computer or by two people on one screen
- Stack: plain HTML, CSS and JavaScript modules, Three.js for 3D, chess.js for the rules
- Environment: Node 22.13+ or 24+ for lint and tests only. The game itself needs no Node, build step or env vars

## Commands
- Install: `npm ci`
- Single test: `node --test tests/vendor.test.js`
- Verify: `npm run lint && npm test`

## Architecture and conventions
- No build step. Files are served as they are, so browser code imports by relative path, never by npm package name
- npm packages are dev tools only. Libraries the game uses live in `vendor/`
- Keep it simple and readable, in plain, short language with no em dashes
- Conventional Commits
- Name branches `<type>/<short-slug>` with a Conventional Commits type, for example `fix/piece-drag`. Never start one with `claude/` or another tool name, also in a cloud session that suggests one

## Boundaries
- Do not edit `vendor/` or `.github/` unless the task says so. `vendor/README.md` explains how to update a library
- This repo is public. Never commit secrets, personal details or private planning notes

## Verification
- Before handing off: `npm run lint && npm test`
- CI runs the same two commands on every PR
- Review rules (what to flag, at what severity, what to skip): `REVIEW.md`
