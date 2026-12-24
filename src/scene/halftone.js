// The halftone look: shade turns into dots, like ink on paper.
// Dots are printed on the surfaces, so they move with the scene when the camera turns.
import {
  Color,
  DoubleSide,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Vector2,
  Vector3,
} from '../../vendor/three/three.module.js';

// Shared by every halftone material, so one change updates them all.
export const halftone = {
  time: { value: 0 },
  dotSize: { value: 0.1 }, // in board squares, see setDotSize
  ink: { value: 0.3 },
  // Without dots, only the clouds, the water and the sky keep theirs. The rest gets
  // an even shade, which is less work for a slow device.
  dots: { value: true },
  // A ring of dots that runs over the island: the middle (x and z) and how far it
  // has come. 0 means there is none.
  sweep: { value: new Vector3() },
};

const ORIGIN = new Vector2();
const DOT_SIZE = 5; // in CSS pixels, before zooming

// "squareSize" is how many CSS pixels one board square takes up.
export function setDotSize(squareSize) {
  halftone.dotSize.value = DOT_SIZE / squareSize;
}

// Returns 1 inside a dot and 0 outside. A higher tone means bigger dots.
// There is one dot in every whole step of the grid.
const dotFunction = /* glsl */ `
  const mat2 slant = mat2(0.7071, 0.7071, -0.7071, 0.7071);

  // The even gray that the dots look like from far away
  float evenShade(float tone) {
    return clamp(1.21 * tone, 0.0, 1.0);
  }

  // "pixel" is the size of one pixel in the grid.
  float dotIn(vec2 grid, float pixel, float tone) {
    float radius = sqrt(clamp(tone, 0.0, 1.0)) * 0.62;
    float softEdge = 0.75 * pixel;
    float dot = 1.0 - smoothstep(radius - softEdge, radius + softEdge, length(fract(grid) - 0.5));
    // Dots too small to see turn into an even gray, so they do not flicker
    return mix(dot, evenShade(tone), smoothstep(0.35, 0.7, pixel)) * smoothstep(0.0, 0.03, tone);
  }
`;

// Prints the dots on a surface from the front, the side or the top, whichever
// faces the surface best. Only one of them is worked out, which keeps it fast.
const surfaceVertex = /* glsl */ `
  dotPlace = position;
  #ifdef USE_INSTANCING
    dotPlace = (instanceMatrix * vec4(position, 1.0)).xyz;
  #endif
`;
const surfaceDots = /* glsl */ `
  uniform float dotSize;
  varying vec3 dotPlace;
  ${dotFunction}

  float halftoneDot(float tone, float size) {
    vec3 right = dFdx(dotPlace);
    vec3 up = dFdy(dotPlace);
    // Not quite equal, so slopes of exactly 45 degrees do not flicker between two
    vec3 facing = abs(cross(right, up)) * vec3(1.0, 1.1, 0.9);
    mat2 change = mat2(right.xy, up.xy);
    vec2 place = dotPlace.xy;
    if (facing.y >= facing.x && facing.y >= facing.z) {
      change = mat2(right.xz, up.xz);
      place = dotPlace.xz;
    } else if (facing.x >= facing.z) {
      change = mat2(right.zy, up.zy);
      place = dotPlace.zy;
    }
    change = slant * change;
    vec2 pixel = (abs(change[0]) + abs(change[1])) / size;
    return dotIn(slant * place / size, max(pixel.x, pixel.y), tone);
  }

  // Lets a surface break up into dots. 0 is gone, 1 is whole.
  float halftoneFade(float solid) {
    return max(halftoneDot(solid, dotSize * 1.6), smoothstep(0.75, 0.95, solid));
  }
`;

// A matte surface whose shade is drawn as dots.
// The scene's one light must have an intensity of Math.PI.
// "fade" lists two heights in the shape. Below the first the surface is gone,
// above the second it is whole, and in between it breaks up into dots.
export function halftoneMaterial({ fade, ...options } = {}) {
  const material = new MeshLambertMaterial(options);
  if (fade) {
    material.alphaToCoverage = true;
    material.defines = { FADE: '' };
  }

  material.onBeforeCompile = (shader) => {
    shader.uniforms.dotSize = halftone.dotSize;
    shader.uniforms.ink = halftone.ink;
    // The clouds are the ones with a fade. They always keep their dots.
    shader.uniforms.dots = fade ? { value: true } : halftone.dots;
    shader.uniforms.sweep = halftone.sweep;
    shader.uniforms.fade = { value: fade };

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 dotPlace;\nvarying vec2 sweepPlace;')
      .replace('#include <project_vertex>', `#include <project_vertex>
        ${surfaceVertex}
        sweepPlace = (modelMatrix * vec4(dotPlace, 1.0)).xz;`);

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float ink;
        uniform bool dots;
        uniform vec2 fade;
        uniform vec3 sweep;
        varying vec2 sweepPlace;
        ${surfaceDots}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float lit = reflectedLight.directDiffuse.g / max(diffuseColor.g, 0.001);
        float shade = 0.72 * (1.0 - smoothstep(0.05, 0.8, lit));
        if (sweep.z > 0.0) {
          float behind = sweep.z - length(sweepPlace - sweep.xy);
          shade = max(shade, smoothstep(0.0, 0.6, behind) * (1.0 - smoothstep(0.6, 3.5, behind)));
        }
        float printed = dots ? halftoneDot(shade, dotSize) : evenShade(shade);
        outgoingLight = diffuseColor.rgb * mix(1.0, ink, printed);
        #ifdef FADE
          diffuseColor.a = halftoneFade(smoothstep(fade.x, fade.y, dotPlace.y));
          if (diffuseColor.a < 0.02) discard;
        #endif
        #include <opaque_fragment>`,
      );
  };
  material.customProgramCacheKey = () => 'halftone';
  return material;
}

// The strip of water from water.js. The pond has slow rings. After it, streaks of
// dots slide along the strip, which breaks up into dots at the end of its fall.
export function waterMaterial() {
  return new ShaderMaterial({
    uniforms: {
      time: halftone.time,
      dotSize: halftone.dotSize,
      water: { value: new Color() },
      waterDots: { value: new Color() },
    },
    alphaToCoverage: true,
    side: DoubleSide,
    vertexShader: /* glsl */ `
      varying vec2 strip;
      varying vec3 dotPlace;
      void main() {
        ${surfaceVertex}
        strip = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 water;
      uniform vec3 waterDots;
      varying vec2 strip;
      ${surfaceDots}
      void main() {
        float flow = smoothstep(0.9, 1.7, strip.y);
        float wobble = sin(strip.x * 19.0) * 1.3 + sin(strip.x * 43.0) * 0.6;
        float streaks = 0.5 + 0.5 * sin(strip.y * 3.4 - time * 5.0 + wobble);
        float fromMiddle = length(vec2(strip.x * 2.0 - 1.0, strip.y * 1.8 - 1.0));
        float rings = 0.5 + 0.5 * sin(fromMiddle * 12.0 - time);
        float dots = halftoneDot(mix(0.3 * rings, 0.6 * streaks, flow), dotSize);
        // The pond is grayer, so it does not draw the eye away from the board
        vec3 color = mix(water, waterDots, mix(0.55 - 0.3 * dots, dots, flow));
        float solid = 1.0 - smoothstep(4.4, 7.4, strip.y);
        float alpha = halftoneFade(solid);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(color, alpha);
        #include <colorspace_fragment>
      }
    `,
  });
}

// How far behind the island the dots of the sky seem to be, in board squares.
const SKY_DEPTH = 8;

// The dotted void behind the island, with a soft glow made of bigger dots.
export function createSky() {
  const uniforms = {
    time: halftone.time,
    sky: { value: new Color() },
    skyDots: { value: new Color() },
    glow: { value: 0.5 },
    center: { value: new Vector2() }, // the middle of the board, in real pixels
    dotSize: { value: 12 }, // in real pixels
    turn: { value: 0 },
    shift: { value: new Vector2() }, // in dots
  };
  const material = new ShaderMaterial({
    uniforms,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec2 screen;
      void main() {
        screen = position.xy;
        gl_Position = vec4(position.xy, 1.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform float glow;
      uniform vec3 sky;
      uniform vec3 skyDots;
      uniform vec2 center;
      uniform float dotSize;
      uniform float turn;
      uniform vec2 shift;
      varying vec2 screen;
      ${dotFunction}
      void main() {
        float tone = 0.05 + glow * (1.0 - smoothstep(0.0, 1.25, length(screen - vec2(0.0, 0.15))));
        tone += 0.05 * sin(screen.x * 5.0 + time * 0.4) * sin(screen.y * 4.0 - time * 0.3);
        // Kept small, so the board and the pieces stand out from the sky
        tone *= 0.6;
        vec2 place = (gl_FragCoord.xy - center) / dotSize;
        place = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * place + shift;
        gl_FragColor = vec4(mix(sky, skyDots, dotIn(slant * place, 1.0 / dotSize, tone)), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new Mesh(new PlaneGeometry(2, 2), material);
  sky.frustumCulled = false;
  sky.renderOrder = 1; // drawn last, so hidden pixels cost nothing

  function applyTheme(theme) {
    uniforms.sky.value.set(theme.sky);
    uniforms.skyDots.value.set(theme.skyDots);
    uniforms.glow.value = theme.glow;
  }

  // "center" and "squareSize" are in CSS pixels.
  let dotsPerSquare = 1;
  function resize({ center, squareSize, pixelRatio }) {
    const dotSize = DOT_SIZE * 2.4;
    uniforms.dotSize.value = dotSize * pixelRatio;
    uniforms.center.value.set(center.x, center.y).multiplyScalar(pixelRatio);
    dotsPerSquare = squareSize / dotSize;
  }

  // The dots move like the inside of a big ball around the island. Each camera
  // move rolls the flat pattern a little further, so it stays even everywhere.
  let last = null;
  const step = new Vector2();
  function follow({ turn, tilt }) {
    if (last) {
      const turned = turn - last.turn;
      const roll = SKY_DEPTH * dotsPerSquare;
      uniforms.turn.value += turned * Math.cos(tilt);
      step.set(turned * Math.sin(tilt) * roll, (last.tilt - tilt) * roll);
      uniforms.shift.value.sub(step.rotateAround(ORIGIN, uniforms.turn.value));
    }
    last = { turn, tilt };
  }

  return { object: sky, applyTheme, resize, follow };
}
