// A captured piece bursts into halftone dots, which fly apart and shrink.
import {
  BufferAttribute,
  BufferGeometry,
  Color,
  Points,
  ShaderMaterial,
  Vector2,
  Vector3,
} from '../../vendor/three/three.module.js';

const COUNT = 70;
const LENGTH = 0.5; // seconds
// Black and white in both themes, so the dots show on any tile
const BLACK = '#0d0d0d';
const WHITE = '#f4f4f2';
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

// Directions spread evenly over a ball, like the seeds of a sunflower
function directions() {
  const values = new Float32Array(COUNT * 3);
  for (let i = 0; i < COUNT; i += 1) {
    const y = 1 - ((i + 0.5) / COUNT) * 2;
    const radius = Math.sqrt(1 - y * y);
    values.set([Math.cos(i * GOLDEN_ANGLE) * radius, y, Math.sin(i * GOLDEN_ANGLE) * radius], i * 3);
  }
  return new BufferAttribute(values, 3);
}

export function createBurst() {
  const uniforms = {
    progress: { value: 1 }, // from 0 to 1
    power: { value: 1 },
    center: { value: new Vector3() },
    fill: { value: new Color() },
    edge: { value: new Color() },
    screen: { value: new Vector2() }, // in real pixels
  };
  const material = new ShaderMaterial({
    uniforms,
    alphaToCoverage: true,
    vertexShader: /* glsl */ `
      uniform float progress;
      uniform float power;
      uniform vec3 center;
      uniform vec2 screen;
      void main() {
        if (progress >= 1.0) {
          // Outside the picture
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          gl_PointSize = 1.0;
          return;
        }
        float away = 1.0 - pow(1.0 - progress, 3.0);
        // Every third dot flies further, so the ball has some depth
        float reach = 0.8 + 0.35 * mod(float(gl_VertexID), 3.0);
        vec3 place = center + position * (0.3 + reach * away * power);
        place.y = max(place.y - 0.5 * progress * progress, 0.08);
        gl_Position = projectionMatrix * viewMatrix * vec4(place, 1.0);
        float size = 0.28 * sqrt(1.0 - progress) * power;
        gl_PointSize = size * screen.y * 0.5 * projectionMatrix[1][1] / gl_Position.w;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 fill;
      uniform vec3 edge;
      void main() {
        float distance = length(gl_PointCoord - 0.5) * 2.0;
        float pixel = fwidth(distance);
        float alpha = 1.0 - smoothstep(1.0 - pixel, 1.0, distance);
        if (alpha < 0.02) discard;
        gl_FragColor = vec4(mix(fill, edge, smoothstep(0.72 - pixel, 0.72, distance)), alpha);
        #include <colorspace_fragment>
      }
    `,
  });
  const shape = new BufferGeometry();
  shape.setAttribute('position', directions());
  const dots = new Points(shape, material);
  // Always drawn, so the first capture does not have to wait for the shader
  dots.frustumCulled = false;
  dots.onBeforeRender = (renderer) => renderer.getDrawingBufferSize(uniforms.screen.value);

  // color: 'w' or 'b', the side of the piece. More power means bigger, further and longer.
  function start(color, { x, z }, power = 1) {
    uniforms.power.value = power;
    uniforms.fill.value.set(color === 'w' ? WHITE : BLACK);
    uniforms.edge.value.set(color === 'w' ? BLACK : WHITE);
    uniforms.center.value.set(x, 0.45, z);
    uniforms.progress.value = 0;
  }

  function stop() {
    uniforms.progress.value = 1;
  }

  function update(seconds) {
    uniforms.progress.value = Math.min(uniforms.progress.value + seconds / (LENGTH * uniforms.power.value), 1);
  }

  return { object: dots, start, stop, update, isBusy: () => uniforms.progress.value < 1 };
}
