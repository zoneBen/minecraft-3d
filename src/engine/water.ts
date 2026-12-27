import * as THREE from 'three';
import type { Environment } from './sky';

const WATER_VERTEX = /* glsl */ `
varying vec3 vWorldPos;
void main() {
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vWorldPos = wp.xyz;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const WATER_FRAGMENT = /* glsl */ `
uniform sampler2D uMaskTex;
uniform float uTime;
uniform vec3 uDeep;
uniform vec3 uShallow;
uniform vec3 uFogColor;
uniform float uFogDensity;
uniform vec3 uSunDir;
uniform vec3 uSunColor;
uniform vec3 uSkyTop;
uniform vec3 uSkyHorizon;
uniform vec3 uCamPos;
uniform float uNight;
uniform float uRain;
varying vec3 vWorldPos;

void main() {
  vec2 p = vWorldPos.xz;
  vec2 uvMask = (p + 640.0) / 1280.0;
  float depth = texture2D(uMaskTex, clamp(uvMask, 0.0, 1.0)).a * 10.0;
  if (depth < 0.02) discard;

  float t = uTime;
  float nx = cos(p.x * 0.16 + t * 1.1) * 0.11 + cos(p.x * 0.045 + p.y * 0.08 + t * 0.55) * 0.055;
  float nz = cos(p.y * 0.19 - t * 0.9) * 0.11 + sin(p.x * 0.07 + p.y * 0.06 + t * 0.5) * 0.055;
  nx += sin(p.x * 0.55 + p.y * 0.33 + t * 1.8) * 0.035 * smoothstep(2.0, 0.3, depth);
  nz += cos(p.x * 0.48 - p.y * 0.52 + t * 1.6) * 0.035 * smoothstep(2.0, 0.3, depth);
  // 雨天密集涟漪
  nx += sin(p.x * 1.9 + p.y * 1.3 + t * 6.0) * 0.05 * uRain;
  nz += cos(p.x * 1.6 - p.y * 2.1 + t * 5.2) * 0.05 * uRain;
  vec3 n = normalize(vec3(-nx, 1.0, -nz));

  vec3 viewDir = normalize(uCamPos - vWorldPos);
  float fres = pow(1.0 - max(dot(viewDir, n), 0.0), 3.0);

  vec3 base = mix(uShallow, uDeep, smoothstep(0.25, 5.5, depth));
  vec3 reflDir = reflect(-viewDir, n);
  float ry = clamp(reflDir.y, 0.0, 1.0);
  vec3 refl = mix(uSkyHorizon, uSkyTop, pow(ry, 0.42));
  vec3 col = mix(base, refl, clamp(0.04 + fres * 0.62, 0.0, 0.85));

  // 太阳 / 月亮高光
  vec3 sunDir = normalize(uSunDir);
  float spec = pow(max(dot(reflect(-sunDir, n), viewDir), 0.0), 140.0);
  col += uSunColor * spec * 1.7 * smoothstep(-0.04, 0.08, sunDir.y);
  float sparkle = pow(max(sin(p.x * 0.62 + t * 1.25) * sin(p.y * 0.57 - t * 0.85), 0.0), 26.0);
  col += uSunColor * sparkle * (0.22 + fres * 0.6);

  // 岸边浪花
  float foamWave = 0.55 + 0.45 * sin(depth * 16.0 - t * 2.4 + p.x * 0.24 + p.y * 0.12);
  float foam = smoothstep(0.03, 0.3, depth) * (1.0 - smoothstep(0.32, 0.78, depth)) * smoothstep(0.42, 0.85, foamWave);
  col = mix(col, vec3(0.94, 0.97, 0.93), foam * (0.7 - uNight * 0.35));
  // 浅水透一点湖底
  vec3 bedHint = mix(vec3(0.24, 0.42, 0.42), vec3(0.35, 0.52, 0.44), 0.4);
  col = mix(col, bedHint, (1.0 - smoothstep(0.0, 1.1, depth)) * 0.16 * (1.0 - uNight * 0.5));

  float alpha = mix(0.7, 0.95, smoothstep(0.0, 2.8, depth));
  float dist = length(uCamPos - vWorldPos);
  float fogFactor = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  col = mix(col, uFogColor, clamp(fogFactor, 0.0, 1.0));

  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export class WaterSystem {
  readonly mesh: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private halfSize = new THREE.Vector2(0, 0);

  constructor(maskTex: THREE.Texture) {
    const geo = new THREE.PlaneGeometry(800, 430, 1, 1);
    geo.rotateX(-Math.PI / 2);
    this.mat = new THREE.ShaderMaterial({
      vertexShader: WATER_VERTEX,
      fragmentShader: WATER_FRAGMENT,
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: {
        uMaskTex: { value: maskTex },
        uTime: { value: 0 },
        uDeep: { value: new THREE.Color('#22637f') },
        uShallow: { value: new THREE.Color('#77c0c4') },
        uFogColor: { value: new THREE.Color('#c6e2e5') },
        uFogDensity: { value: 0.0012 },
        uSunDir: { value: new THREE.Vector3(0.3, 0.7, 0.5) },
        uSunColor: { value: new THREE.Color('#fff4d6') },
        uSkyTop: { value: new THREE.Color('#3d90dd') },
        uSkyHorizon: { value: new THREE.Color('#e7f0db') },
        uCamPos: { value: new THREE.Vector3() },
        uNight: { value: 0 },
        uRain: { value: 0 },
      },
    });
    this.mesh = new THREE.Mesh(geo, this.mat);
    this.mesh.position.set(0, 0.02, 395);
    this.mesh.renderOrder = 2;
    this.mesh.name = 'lake-water';
    this.mesh.frustumCulled = false;
  }

  update(env: Environment, cameraPos: THREE.Vector3, time: number): void {
    const u = this.mat.uniforms;
    u.uTime!.value = time;
    (u.uDeep!.value as THREE.Color).copy(env.waterDeep);
    (u.uShallow!.value as THREE.Color).copy(env.waterShallow);
    (u.uFogColor!.value as THREE.Color).copy(env.fogColor);
    u.uFogDensity!.value = env.fogDensity;
    (u.uSunDir!.value as THREE.Vector3).copy(env.sunDir);
    (u.uSunColor!.value as THREE.Color).copy(env.sunColor);
    (u.uSkyTop!.value as THREE.Color).copy(env.skyTop);
    (u.uSkyHorizon!.value as THREE.Color).copy(env.skyHorizon);
    (u.uCamPos!.value as THREE.Vector3).copy(cameraPos);
    u.uNight!.value = env.night;
    u.uRain!.value = env.rain;
    this.halfSize.set(800, 430);
  }
}
