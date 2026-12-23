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
} from '../../vendor/three/three.module.js';

// Shared by every halftone material, so one change updates them all.
export const halftone = {
  time: { value: 0 },
  dotSize: { value: 0.1 }, // in board squares, see setDotSize
  ink: { value: 0.3 },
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

  float dotIn(vec2 grid, float tone) {
    vec2 change = fwidth(grid);
    float pixel = max(change.x, change.y);
    float radius = sqrt(clamp(tone, 0.0, 1.0)) * 0.62;
    float softEdge = 0.75 * pixel;
    float dot = 1.0 - smoothstep(radius - softEdge, radius + softEdge, length(fract(grid) - 0.5));
    // Dots too small to see turn into an even gray, so they do not flicker
    float gray = min(3.14 * radius * radius, 1.0);
    return mix(dot, gray, smoothstep(0.35, 0.7, pixel)) * smoothstep(0.0, 0.03, tone);
  }
`;

// Prints the dots on a surface from the front, the side and the top, and uses
// whichever faces the surface best.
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
    vec3 facing = pow(abs(normalize(cross(dFdx(dotPlace), dFdy(dotPlace)))), vec3(12.0));
    facing /= facing.x + facing.y + facing.z;
    vec3 place = dotPlace / size;
    return facing.x * dotIn(slant * place.zy, tone)
      + facing.y * dotIn(slant * place.xz, tone)
      + facing.z * dotIn(slant * place.xy, tone);
  }

  // Lets a surface break up into dots. 0 is gone, 1 is whole.
  float halftoneFade(float solid) {
    return max(halftoneDot(solid, dotSize * 1.6), smoothstep(0.75, 0.95, solid));
  }
`;

// A matte surface whose shade is drawn as dots.
// The scene's one light must have an intensity of Math.PI.
// "fade" lists two heights. Below the first the surface is gone, above the
// second it is whole, and in between it breaks up into dots.
export function halftoneMaterial({ fade, ...options } = {}) {
  const material = new MeshLambertMaterial(options);
  if (fade) material.alphaToCoverage = true;

  material.onBeforeCompile = (shader) => {
    shader.uniforms.dotSize = halftone.dotSize;
    shader.uniforms.ink = halftone.ink;

    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 dotPlace;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${surfaceVertex}`);
    if (fade) {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying float height;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nheight = (modelMatrix * vec4(transformed, 1.0)).y;',
        );
    }

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float ink;
        ${fade ? 'varying float height;' : ''}
        ${surfaceDots}`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float lit = reflectedLight.directDiffuse.g / max(diffuseColor.g, 0.001);
        float shade = 0.72 * (1.0 - smoothstep(0.05, 0.8, lit));
        outgoingLight = diffuseColor.rgb * mix(1.0, ink, halftoneDot(shade, dotSize));
        ${
          fade
            ? `float solid = smoothstep(${fade[0].toFixed(2)}, ${fade[1].toFixed(2)}, height);
        diffuseColor.a = halftoneFade(solid);
        if (diffuseColor.a < 0.02) discard;`
            : ''
        }
        #include <opaque_fragment>`,
      );
  };
  // Materials with different fades need their own shader program.
  material.customProgramCacheKey = () => `halftone ${fade ?? ''}`;
  return material;
}

// Falling water: streaks of dots that slide along the strip and break up at its end.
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
        float wobble = sin(strip.x * 19.0) * 1.3 + sin(strip.x * 43.0) * 0.6;
        float streaks = 0.5 + 0.5 * sin(strip.y * 26.0 - time * 5.0 + wobble);
        vec3 color = mix(water, waterDots, halftoneDot(streaks * 0.6, dotSize));
        float solid = 1.0 - smoothstep(0.6, 1.0, strip.y);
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
        vec2 place = (gl_FragCoord.xy - center) / dotSize;
        place = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * place + shift;
        gl_FragColor = vec4(mix(sky, skyDots, dotIn(slant * place, tone)), 1.0);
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
