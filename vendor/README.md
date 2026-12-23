# Vendored libraries

Unmodified copies from npm. Do not edit them by hand.

| Library | Version | Files | License |
|---|---|---|---|
| [Three.js](https://threejs.org) | 0.187.0 | `three/three.module.js`, `three/three.core.js` | MIT |
| [chess.js](https://github.com/jhlywa/chess.js) | 1.4.0 | `chess.js/chess.js` | BSD-2-Clause |

`three.module.js` imports `three.core.js`, so keep the two together.

To update one, run `npm pack <name>@<version>`, copy the same files and its `LICENSE` from the package, then change the version here and in `tests/vendor.test.js`.
