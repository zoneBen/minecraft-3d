import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { QUALITY_PROFILES, type ResolvedQuality } from '../app/config';

const GradeShader = {
  name: 'GradeShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uVignette: { value: 0.32 },
    uTime: { value: 0 },
    uSaturation: { value: 1.08 },
    uWarmth: { value: 1.0 },
    uNight: { value: 0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uTime;
    uniform float uSaturation;
    uniform float uWarmth;
    uniform float uNight;
    varying vec2 vUv;
    void main() {
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSaturation);
      // 暖高光、冷阴影
      vec3 warmTint = vec3(1.022, 1.0, 0.972);
      vec3 coolTint = mix(vec3(0.972, 0.992, 1.04), vec3(0.94, 0.98, 1.07), uNight);
      c *= mix(vec3(1.0), warmTint, smoothstep(0.42, 0.95, l) * uWarmth);
      c *= mix(vec3(1.0), coolTint, smoothstep(0.4, 0.0, l) * uWarmth);
      // 暗角
      vec2 q = vUv - 0.5;
      float vig = smoothstep(0.86, 0.3, length(q * vec2(1.0, 1.08)));
      c *= mix(1.0, vig, uVignette);
      // 极轻颗粒
      float n = fract(sin(dot(vUv * vec2(1234.5, 678.9) + uTime * 0.7, vec2(12.9898, 78.233))) * 43758.5453);
      c += (n - 0.5) * 0.016;
      gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0);
    }
  `,
};

export interface RenderStats {
  calls: number;
  triangles: number;
}

export class Renderer {
  readonly canvas: HTMLCanvasElement;
  readonly renderer: THREE.WebGLRenderer;
  readonly camera: THREE.PerspectiveCamera;
  quality: ResolvedQuality;
  private composer: EffectComposer | null = null;
  private renderPass: RenderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private gradePass: ShaderPass | null = null;
  private baseFov = 55;

  constructor(canvas: HTMLCanvasElement, quality: ResolvedQuality) {
    this.canvas = canvas;
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
      stencil: false,
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.camera = new THREE.PerspectiveCamera(this.baseFov, 1440 / 900, 0.1, 3200);
    this.camera.position.set(-60, 70, 20);
    this.applyQuality(quality);
    window.addEventListener('resize', this.resize);
    this.resize();
  }

  get fov(): number {
    return this.camera.fov;
  }

  setFov(fov: number): void {
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }

  get baseFovValue(): number {
    return this.baseFov;
  }

  applyQuality(quality: ResolvedQuality): void {
    this.quality = quality;
    const profile = QUALITY_PROFILES[quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatio));
    const size = this.renderer.getSize(new THREE.Vector2());
    if (size.x > 0 && size.y > 0) this.renderer.setSize(size.x, size.y, false);

    // 清理旧的 composer
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.renderPass = null;
      this.bloomPass = null;
      this.gradePass = null;
    }
    if (profile.post) {
      const composer = new EffectComposer(this.renderer);
      const renderPass = new RenderPass(new THREE.Scene(), this.camera) as RenderPass & { scene: THREE.Scene; camera: THREE.Camera };
      composer.addPass(renderPass);
      const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.16, 0.55, 0.9);
      composer.addPass(bloom);
      const output = new OutputPass();
      composer.addPass(output);
      const grade = new ShaderPass(GradeShader);
      composer.addPass(grade);
      if (quality === 'high') {
        try {
          composer.renderTarget1.samples = 4;
          composer.renderTarget2.samples = 4;
        } catch {
          // 某些驱动不支持多重采样目标时忽略
        }
      }
      this.composer = composer;
      this.renderPass = renderPass;
      this.bloomPass = bloom;
      this.gradePass = grade;
    }
    this.resize();
  }

  resize = (): void => {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    const profile = QUALITY_PROFILES[this.quality];
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatio));
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (this.composer) {
      this.composer.setPixelRatio(Math.min(window.devicePixelRatio || 1, profile.pixelRatio));
      this.composer.setSize(w, h);
      this.bloomPass?.setSize(w, h);
    }
  };

  render(scene: THREE.Scene, opts: { exposure: number; night: number; elapsed: number }): void {
    this.renderer.toneMappingExposure = opts.exposure;
    if (this.composer) {
      if (this.renderPass) {
        this.renderPass.scene = scene;
        this.renderPass.camera = this.camera;
      }
      if (this.gradePass) {
        this.gradePass.uniforms.uTime!.value = opts.elapsed;
        this.gradePass.uniforms.uNight!.value = opts.night;
      }
      this.renderer.info.autoReset = false;
      this.renderer.info.reset();
      this.composer.render();
    } else {
      this.renderer.info.autoReset = true;
      this.renderer.render(scene, this.camera);
    }
  }

  getStats(): RenderStats {
    return {
      calls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
    };
  }

  dispose(): void {
    window.removeEventListener('resize', this.resize);
    this.composer?.dispose();
    this.renderer.dispose();
  }
}
