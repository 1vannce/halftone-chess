// The halftone look: shade turns into dots, like ink on paper.
// Dots sit on a grid fixed to the screen, so they stay round and even.
import {
  Color,
  DoubleSide,
  Mesh,
  MeshLambertMaterial,
  PlaneGeometry,
  ShaderMaterial,
} from '../../vendor/three/three.module.js';

// Shared by every halftone material, so one change updates them all.
export const halftone = {
  time: { value: 0 },
  dotSize: { value: 6 }, // in real pixels, see setDotSize
  ink: { value: 0.3 },
};

const DOT_SIZE = 5; // in CSS pixels

export function setDotSize(pixelRatio) {
  halftone.dotSize.value = DOT_SIZE * pixelRatio;
}

// Returns 1 inside a dot and 0 outside. A higher tone means bigger dots.
const dotFunction = /* glsl */ `
  uniform float dotSize;

  float halftoneDot(float tone, float size) {
    vec2 grid = mat2(0.7071, 0.7071, -0.7071, 0.7071) * gl_FragCoord.xy / size;
    float distanceToDot = length(fract(grid) - 0.5);
    float radius = sqrt(clamp(tone, 0.0, 1.0)) * 0.62;
    float softEdge = 0.75 / size;
    float dot = 1.0 - smoothstep(radius - softEdge, radius + softEdge, distanceToDot);
    return dot * smoothstep(0.0, 0.03, tone);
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
        ${dotFunction}`,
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
      void main() {
        strip = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float time;
      uniform vec3 water;
      uniform vec3 waterDots;
      varying vec2 strip;
      ${dotFunction}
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

// The dotted void behind the island, with a soft glow made of bigger dots.
export function createSky() {
  const material = new ShaderMaterial({
    uniforms: {
      time: halftone.time,
      dotSize: halftone.dotSize,
      sky: { value: new Color() },
      skyDots: { value: new Color() },
      glow: { value: 0.5 },
    },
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
      varying vec2 screen;
      ${dotFunction}
      void main() {
        float tone = 0.05 + glow * (1.0 - smoothstep(0.0, 1.25, length(screen - vec2(0.0, 0.15))));
        tone += 0.05 * sin(screen.x * 5.0 + time * 0.4) * sin(screen.y * 4.0 - time * 0.3);
        gl_FragColor = vec4(mix(sky, skyDots, halftoneDot(tone, dotSize * 2.4)), 1.0);
        #include <colorspace_fragment>
      }
    `,
  });
  const sky = new Mesh(new PlaneGeometry(2, 2), material);
  sky.frustumCulled = false;
  sky.renderOrder = 1; // drawn last, so hidden pixels cost nothing
  return sky;
}
