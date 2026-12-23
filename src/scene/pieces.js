// The pieces on the board: glossy vinyl, with eyes that blink and watch.
import {
  Color,
  Group,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Vector3,
} from '../../vendor/three/three.module.js';
import { pieceShape } from './piece-shapes.js';

const BLINK = 0.18; // seconds
const WATCH = 1.1; // seconds that the others watch a piece after it moved
const EYE_SPEED = 9;
const ACCENT = { white: 0.85, black: 0.2 };
const { clamp } = MathUtils;

// How far open the eyes are, from almost 0 to 1. Every place on the board has
// its own rhythm, one blink in 3 to 7 seconds. At time 0 all eyes are open.
export function eyesOpen(time, { x, z }) {
  const random = MathUtils.euclideanModulo(Math.sin(x * 12.99 + z * 78.23) * 43758.5, 1);
  const pause = 3 + 4 * random;
  const sinceBlink = (time + random * (pause - 1)) % pause;
  // The first blink comes at the end of the pause
  const progress = clamp((sinceBlink - (pause - BLINK)) / BLINK, 0, 1);
  return 1 - 0.92 * Math.sin(progress * Math.PI);
}

// How far to turn the eyes toward something at this angle, from -1 to 1.
// 0 is straight ahead. The eyes go to the side for things behind the piece.
export function glance(angle) {
  return clamp(Math.sin(angle) * 1.8, -1, 1);
}

// Glossy vinyl with a rim of light or shade along the outline.
function vinyl(rimStrength) {
  const rim = { value: new Color() };
  const accentColor = { value: new Color() };
  const material = new MeshStandardMaterial({ roughness: 0.24, metalness: 0 });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { rim, accentColor });
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        '#include <common>\nattribute float accent;\nvarying float accented;',
      )
      .replace('#include <begin_vertex>', '#include <begin_vertex>\naccented = accent;');
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        '#include <common>\nuniform vec3 rim;\nuniform vec3 accentColor;\nvarying float accented;',
      )
      .replace(
        '#include <color_fragment>',
        '#include <color_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, accentColor, accented);',
      )
      .replace(
        '#include <opaque_fragment>',
        `float edge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
        outgoingLight = mix(outgoingLight, rim, ${rimStrength.toFixed(2)} * smoothstep(0.55, 1.0, edge));
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => `vinyl ${rimStrength}`;
  return { material, rim: rim.value, accent: accentColor.value };
}

export function createPieces() {
  const pieces = new Group();
  const sides = {
    white: { ...vinyl(0.6), eyes: new MeshBasicMaterial() },
    black: { ...vinyl(0.85), eyes: new MeshBasicMaterial() },
  };
  const built = {};

  // Turns a piece into another kind, for a pawn that gets promoted
  function setKind(piece, kind) {
    const shape = (built[kind] ??= pieceShape(kind));
    const [body, eyes] = piece.children;
    body.geometry = shape.body;
    eyes.geometry = shape.eyes;
    eyes.position.y = shape.head;
    Object.assign(eyes.userData, { turn: shape.turn, nod: shape.nod });
  }

  function add(side, kind, { x, z }, turn = 0) {
    const piece = new Group();
    const body = new Mesh(undefined, sides[side].material);
    body.castShadow = true;
    const eyes = new Mesh(undefined, sides[side].eyes);
    eyes.rotation.order = 'YXZ';
    // Where the piece belongs. It keeps its blinking rhythm while it hops.
    eyes.userData.home = { x, z };
    piece.add(body, eyes);
    setKind(piece, kind);
    piece.position.set(x, 0, z);
    piece.rotation.y = turn;
    pieces.add(piece);
    return piece;
  }

  // The place that all eyes are on, and how much they care, from 0 to 1. Kept
  // here and not on the pieces, because those are made again after every move.
  const target = new Vector3();
  let watched = null;
  let watchTime = 0;
  let interest = 0;
  let lastTime = 0;

  // Call when a piece moves. The others watch it for a moment, then look at the
  // player again. null means there is nothing to watch.
  function watch(piece) {
    watched = piece;
    watchTime = lastTime;
  }

  // "time" is in seconds. It stays 0 when nothing may move.
  function update(time) {
    const part = 1 - Math.exp(-EYE_SPEED * clamp(time - lastTime, 0, 0.1));
    lastTime = time;
    const isWatching = watched && time > 0 && time - watchTime < WATCH;
    if (isWatching) {
      if (interest < 0.01) target.copy(watched.position);
      else target.lerp(watched.position, part);
    }
    interest = time > 0 ? interest + ((isWatching ? 1 : 0) - interest) * part : 0;

    for (const piece of pieces.children) {
      const eyes = piece.children[1];
      const { turn, nod, home } = eyes.userData;
      const x = target.x - piece.position.x;
      const z = target.z - piece.position.z;
      const angle = piece === watched ? 0 : Math.atan2(x, z) - piece.rotation.y;
      eyes.rotation.y = interest * turn * glance(angle);
      // Up at the player, or level at the other pieces
      eyes.rotation.x = -nod * (1 - interest);
      eyes.scale.y = eyesOpen(time, home);
    }
  }

  function applyTheme(theme) {
    for (const [name, side] of Object.entries(sides)) {
      side.material.color.set(theme[`${name}Piece`]);
      side.material.envMapIntensity = theme.reflections;
      side.rim.set(theme[`${name}Rim`]);
      side.eyes.color.set(theme[`${name}Eyes`]);
      // The accent is a gray between the piece and its eyes
      side.accent.lerpColors(side.material.color, side.eyes.color, ACCENT[name]);
    }
  }

  return { object: pieces, add, setKind, watch, update, applyTheme };
}
