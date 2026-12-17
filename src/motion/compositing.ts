import * as THREE from "three";
import { BokehPass } from "three/examples/jsm/postprocessing/BokehPass.js";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import type { ColorGradeSettings, LayerSpec, LutPresetId, PostProcessSettings } from "./schema";

/** Lookup table preset adjustments blended inside GLSL grading shader. */
function lutAdjust(lut: LutPresetId): { temp: number; sat: number; contrast: number; tint: number; shadowLift: [number, number, number] } {
  switch (lut) {
    case "cinematic":
      return { temp: 0.14, sat: 0.92, contrast: 0.16, tint: -0.04, shadowLift: [-0.03, 0.01, 0.04] };
    case "filmic":
      return { temp: 0.08, sat: 0.88, contrast: 0.12, tint: 0.03, shadowLift: [0.02, 0.01, -0.01] };
    case "warm":
      return { temp: 0.35, sat: 1.08, contrast: 0.06, tint: 0.04, shadowLift: [0.03, 0.01, -0.02] };
    case "cold":
      return { temp: -0.35, sat: 0.9, contrast: 0.08, tint: -0.05, shadowLift: [-0.02, 0.01, 0.05] };
    case "documentary":
      return { temp: -0.05, sat: 0.84, contrast: 0.12, tint: 0, shadowLift: [0, 0, 0] };
    case "night":
      return { temp: -0.42, sat: 0.78, contrast: 0.18, tint: -0.08, shadowLift: [-0.03, 0.0, 0.06] };
    case "high_contrast":
      return { temp: 0.02, sat: 1.05, contrast: 0.38, tint: 0, shadowLift: [-0.02, -0.02, -0.02] };
    case "desaturated":
      return { temp: 0, sat: 0.36, contrast: 0.14, tint: 0, shadowLift: [0.01, 0.01, 0.01] };
    default:
      return { temp: 0, sat: 1, contrast: 0, tint: 0, shadowLift: [0, 0, 0] };
  }
}

export const StudioGradingShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uEnabled: { value: 1 },
    uExposure: { value: 0 },
    uContrast: { value: 0 },
    uHighlights: { value: 0 },
    uShadows: { value: 0 },
    uWhites: { value: 0 },
    uBlacks: { value: 0 },
    uSaturation: { value: 1 },
    uTemperature: { value: 0 },
    uTint: { value: 0 },
    uVibrance: { value: 0 },
    uGamma: { value: 1 },
    uHue: { value: 0 },
    uCurveMid: { value: 0 },
    uLift: { value: new THREE.Vector3(0, 0, 0) },
    uGammaWheel: { value: new THREE.Vector3(0, 0, 0) },
    uGain: { value: new THREE.Vector3(0, 0, 0) },
    uVignette: { value: 0.2 },
    uGrain: { value: 0 },
    uChromatic: { value: 0 },
    uSharpen: { value: 0 },
    uResolution: { value: new THREE.Vector2(1280, 720) },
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
    uniform float uTime;
    uniform float uEnabled;
    uniform float uExposure;
    uniform float uContrast;
    uniform float uHighlights;
    uniform float uShadows;
    uniform float uWhites;
    uniform float uBlacks;
    uniform float uSaturation;
    uniform float uTemperature;
    uniform float uTint;
    uniform float uVibrance;
    uniform float uGamma;
    uniform float uHue;
    uniform float uCurveMid;
    uniform vec3 uLift;
    uniform vec3 uGammaWheel;
    uniform vec3 uGain;
    uniform float uVignette;
    uniform float uGrain;
    uniform float uChromatic;
    uniform float uSharpen;
    uniform vec2 uResolution;
    varying vec2 vUv;

    vec3 hueShift(vec3 col, float angleRad) {
      const vec3 k = vec3(0.57735);
      float cosAngle = cos(angleRad);
      return vec3(col * cosAngle + cross(k, col) * sin(angleRad) + k * dot(k, col) * (1.0 - cosAngle));
    }

    float rand(vec2 co) {
      return fract(sin(dot(co.xy ,vec2(12.9898,78.233)) + uTime * 3.17) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec3 col;
      if (uChromatic > 0.0001) {
        vec2 off = (uv - 0.5) * uChromatic;
        col.r = texture2D(tDiffuse, uv + off).r;
        col.g = texture2D(tDiffuse, uv).g;
        col.b = texture2D(tDiffuse, uv - off).b;
      } else {
        col = texture2D(tDiffuse, uv).rgb;
      }

      if (uSharpen > 0.005) {
        vec2 texel = 1.0 / max(uResolution, vec2(1.0));
        vec3 blur = (
          texture2D(tDiffuse, uv + vec2(texel.x, 0.0)).rgb +
          texture2D(tDiffuse, uv - vec2(texel.x, 0.0)).rgb +
          texture2D(tDiffuse, uv + vec2(0.0, texel.y)).rgb +
          texture2D(tDiffuse, uv - vec2(0.0, texel.y)).rgb
        ) * 0.25;
        col = col + (col - blur) * (uSharpen * 1.6);
      }

      if (uEnabled > 0.5) {
        col *= pow(2.0, uExposure);

        // Temperature & Tint
        col.r += uTemperature * 0.14;
        col.b -= uTemperature * 0.14;
        col.g += uTint * 0.1;

        // Blacks & Whites & Lift/Gain/Gamma wheels
        float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
        float shadowMask = 1.0 - smoothstep(0.0, 0.5, luma);
        float highMask = smoothstep(0.45, 1.0, luma);
        col += uShadows * 0.25 * shadowMask;
        col += uHighlights * 0.25 * highMask;
        col += uBlacks * 0.12 * (1.0 - smoothstep(0.0, 0.25, luma));
        col += uWhites * 0.14 * smoothstep(0.7, 1.0, luma);

        col = clamp(col + uLift * 0.22 * (1.0 - col), 0.0, 4.0);
        col *= (1.0 + uGain * 0.35);

        // Contrast & Curve
        col = (col - 0.5) * (1.0 + uContrast) + 0.5;
        col += uCurveMid * sin(clamp(col, 0.0, 1.0) * 3.14159) * 0.12;

        // Gamma + Gamma wheel
        vec3 gammaExp = vec3(1.0 / max(0.25, uGamma)) - uGammaWheel * 0.35;
        col = pow(max(col, vec3(0.0)), clamp(gammaExp, 0.3, 3.0));

        // Saturation + Vibrance + Hue
        float gray = dot(col, vec3(0.299, 0.587, 0.114));
        float maxC = max(col.r, max(col.g, col.b));
        float minC = min(col.r, min(col.g, col.b));
        float curSat = maxC - minC;
        float vibWeight = 1.0 + uVibrance * (1.0 - clamp(curSat * 2.0, 0.0, 1.0));
        col = mix(vec3(gray), col, max(0.0, uSaturation * vibWeight));
        if (abs(uHue) > 0.5) {
          col = hueShift(col, radians(uHue));
        }
      }

      if (uVignette > 0.001) {
        float dist = distance(uv, vec2(0.5));
        float vig = smoothstep(0.85, 0.28, dist * (1.0 + uVignette * 0.65));
        col *= mix(1.0, vig, clamp(uVignette * 1.4, 0.0, 1.0));
      }

      if (uGrain > 0.001) {
        float gNoise = (rand(uv) - 0.5) * uGrain * 0.35;
        col += gNoise;
      }

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

export class CompositingPipeline {
  readonly composer: EffectComposer;
  private renderPass: RenderPass;
  private bokehPass: BokehPass | null = null;
  private bloomPass: UnrealBloomPass;
  private gradingPass: ShaderPass;
  private outputPass: OutputPass;

  constructor(
    private renderer: THREE.WebGLRenderer,
    private scene: THREE.Scene,
    private camera: THREE.PerspectiveCamera,
    private isSoftwareGl: boolean,
  ) {
    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(scene, camera);
    this.composer.addPass(this.renderPass);

    if (!isSoftwareGl) {
      try {
        this.bokehPass = new BokehPass(scene, camera, {
          focus: 9.0,
          aperture: 0.00018,
          maxblur: 0.008,
        });
        this.bokehPass.enabled = false;
        this.composer.addPass(this.bokehPass);
      } catch {
        this.bokehPass = null;
      }
    }

    this.bloomPass = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.28, 0.55, 0.92);
    this.composer.addPass(this.bloomPass);

    this.gradingPass = new ShaderPass(StudioGradingShader);
    this.composer.addPass(this.gradingPass);

    this.outputPass = new OutputPass();
    this.composer.addPass(this.outputPass);
  }

  setSize(width: number, height: number) {
    this.composer.setSize(width, height);
    this.bloomPass.setSize(width, height);
    this.gradingPass.uniforms.uResolution.value.set(width, height);
  }

  applySettings(grade: ColorGradeSettings, post: PostProcessSettings, adjLayerActive = true, postLayerActive = true) {
    const toneMap = {
      aces: THREE.ACESFilmicToneMapping,
      reinhard: THREE.ReinhardToneMapping,
      cineon: THREE.CineonToneMapping,
      linear: THREE.LinearToneMapping,
    }[post.toneMapping];
    this.renderer.toneMapping = toneMap;

    this.bloomPass.enabled = postLayerActive && post.bloom && !this.isSoftwareGl;
    this.bloomPass.strength = post.bloomStrength;
    this.bloomPass.radius = post.bloomRadius;
    this.bloomPass.threshold = post.bloomThreshold;

    if (this.bokehPass) {
      this.bokehPass.enabled = postLayerActive && post.dof && !this.isSoftwareGl;
      const u = this.bokehPass.uniforms as Record<string, { value: number }>;
      if (u.focus) u.focus.value = post.dofFocus;
      if (u.aperture) u.aperture.value = post.dofAperture;
    }

    if (this.scene.fog instanceof THREE.FogExp2) {
      if (!post.fogEnabled) {
        this.scene.fog.density = 0;
      } else {
        this.scene.fog.density = post.fogDensity;
        this.scene.fog.color.set(post.fogColor);
      }
    }

    const lut = lutAdjust(grade.lut);
    const u = this.gradingPass.uniforms;
    u.uEnabled.value = adjLayerActive && post.colorCorrection ? 1 : 0;
    u.uExposure.value = grade.exposure;
    u.uContrast.value = grade.contrast + lut.contrast;
    u.uHighlights.value = grade.highlights;
    u.uShadows.value = grade.shadows;
    u.uWhites.value = grade.whites;
    u.uBlacks.value = grade.blacks;
    u.uSaturation.value = Math.max(0, grade.saturation * lut.sat);
    u.uTemperature.value = grade.temperature + lut.temp;
    u.uTint.value = grade.tint + lut.tint;
    u.uVibrance.value = grade.vibrance;
    u.uGamma.value = grade.gamma;
    u.uHue.value = grade.hue;
    u.uCurveMid.value = grade.curveMid;
    (u.uLift.value as THREE.Vector3).set(
      grade.lift.r + lut.shadowLift[0],
      grade.lift.g + lut.shadowLift[1],
      grade.lift.b + lut.shadowLift[2],
    );
    (u.uGammaWheel.value as THREE.Vector3).set(grade.gammaWheel.r, grade.gammaWheel.g, grade.gammaWheel.b);
    (u.uGain.value as THREE.Vector3).set(grade.gain.r, grade.gain.g, grade.gain.b);

    u.uVignette.value = postLayerActive && post.vignette ? post.vignetteStrength : 0;
    u.uGrain.value = postLayerActive && post.grain ? post.grainAmount : 0;
    u.uChromatic.value = postLayerActive && post.chromaticAberration ? post.chromaticAmount : 0;
    u.uSharpen.value = postLayerActive && post.sharpen ? post.sharpenAmount : 0;
  }

  render(wallTime: number) {
    this.gradingPass.uniforms.uTime.value = wallTime;
    this.composer.render();
  }

  dispose() {
    this.composer.dispose();
  }
}

/**
 * Composites WebGL stage canvas + backdrop/title/crop/mask/blend layers onto an export/overlay 2D context.
 */
export function compositeFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  webglCanvas: HTMLCanvasElement,
  width: number,
  height: number,
  layers: LayerSpec[],
  caption: string | null,
  transitionFadeAlpha = 0,
) {
  ctx.save();
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#07080b";
  ctx.fillRect(0, 0, width, height);

  const sorted = [...layers].sort((a, b) => a.order - b.order);
  const backdrop = sorted.find((l) => l.kind === "backdrop" && l.visible);
  if (backdrop) {
    ctx.save();
    ctx.globalAlpha = backdrop.opacity;
    const grad = ctx.createLinearGradient(0, 0, 0, height);
    grad.addColorStop(0, backdrop.backdropColorA ?? "#121824");
    grad.addColorStop(1, backdrop.backdropColorB ?? "#06080c");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Draw WebGL 3D rendered frame
  ctx.save();
  ctx.drawImage(webglCanvas, 0, 0, width, height);
  ctx.restore();

  // Apply crop & mask frame overlays + title layers
  for (const layer of sorted) {
    if (!layer.visible || layer.kind === "backdrop") continue;
    if (layer.maskShape === "cinema_235") {
      const barH = Math.round(height * 0.115);
      ctx.fillStyle = "#050608";
      ctx.fillRect(0, 0, width, barH);
      ctx.fillRect(0, height - barH, width, barH);
    } else if (layer.maskShape === "vignette_frame") {
      ctx.strokeStyle = "rgba(245, 146, 77, 0.38)";
      ctx.lineWidth = Math.max(2, Math.round(width * 0.002));
      ctx.strokeRect(20, 20, width - 40, height - 40);
    }

    const { top, right, bottom, left } = layer.crop;
    if (top > 0 || right > 0 || bottom > 0 || left > 0) {
      ctx.fillStyle = "#050608";
      if (top > 0) ctx.fillRect(0, 0, width, height * top);
      if (bottom > 0) ctx.fillRect(0, height * (1 - bottom), width, height * bottom);
      if (left > 0) ctx.fillRect(0, 0, width * left, height);
      if (right > 0) ctx.fillRect(width * (1 - right), 0, width * right, height);
    }

    if (layer.kind === "titles" && (layer.titleText || caption)) {
      ctx.save();
      ctx.globalAlpha = layer.opacity;
      const blendMap: Record<string, GlobalCompositeOperation> = {
        normal: "source-over",
        multiply: "multiply",
        screen: "screen",
        overlay: "overlay",
        add: "lighter",
      };
      ctx.globalCompositeOperation = blendMap[layer.blendMode] ?? "source-over";
      const tx = width * 0.5 + layer.transform.x * (width * 0.005);
      const ty = height * 0.84 + layer.transform.y * (height * 0.005);
      ctx.translate(tx, ty);
      ctx.rotate((layer.transform.rotation * Math.PI) / 180);
      ctx.scale(layer.transform.scale, layer.transform.scale);

      const line = layer.titleText?.trim() || caption || "";
      if (line) {
        const fontSize = Math.max(20, Math.round(height * 0.036));
        ctx.font = `600 ${fontSize}px 'IBM Plex Sans Arabic', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        const padX = fontSize * 1.1;
        const boxW = Math.min(width * 0.86, ctx.measureText(line).width + padX * 2);
        const boxH = fontSize * 1.9;
        ctx.fillStyle = "rgba(10, 12, 16, 0.78)";
        ctx.beginPath();
        ctx.roundRect(-boxW / 2, -boxH / 2, boxW, boxH, 10);
        ctx.fill();
        ctx.fillStyle = layer.titleColor ?? "#f4efe8";
        ctx.fillText(line, 0, 0);
      }
      ctx.restore();
    }
  }

  if (transitionFadeAlpha > 0.01) {
    ctx.fillStyle = `rgba(5, 6, 8, ${Math.min(1, transitionFadeAlpha)})`;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}
