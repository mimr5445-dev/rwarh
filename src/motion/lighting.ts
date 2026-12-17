import * as THREE from "three";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import type { LightSpec, ShadowSettings } from "./schema";

let rectLibReady = false;

/** Converts a color temperature in Kelvin (2000..10000) into an RGB multiplier. */
export function kelvinToColor(kelvin: number): THREE.Color {
  const temp = THREE.MathUtils.clamp(kelvin, 1800, 12000) / 100;
  let r: number;
  let g: number;
  let b: number;

  if (temp <= 66) {
    r = 255;
    g = 99.4708025861 * Math.log(temp) - 161.1195681661;
    b = temp <= 19 ? 0 : 138.5177312231 * Math.log(temp - 10) - 305.0447927307;
  } else {
    r = 329.698727446 * Math.pow(temp - 60, -0.1332047592);
    g = 288.1221695283 * Math.pow(temp - 60, -0.0755148492);
    b = 255;
  }
  return new THREE.Color(
    THREE.MathUtils.clamp(r / 255, 0, 1),
    THREE.MathUtils.clamp(g / 255, 0, 1),
    THREE.MathUtils.clamp(b / 255, 0, 1),
  );
}

interface ManagedLight {
  spec: LightSpec;
  light: THREE.Light;
  target?: THREE.Object3D;
}

export class LightingManager {
  readonly group = new THREE.Group();
  private managed: ManagedLight[] = [];
  private isSoftwareGl: boolean;

  constructor(private scene: THREE.Scene, isSoftwareGl: boolean) {
    this.isSoftwareGl = isSoftwareGl;
    if (!rectLibReady && !isSoftwareGl) {
      try {
        RectAreaLightUniformsLib.init();
        rectLibReady = true;
      } catch {
        // Software fallback ignores RectAreaLightUniformsLib
      }
    }
    this.group.name = "ShotLights";
    scene.add(this.group);
  }

  apply(lights: LightSpec[], shadows: ShadowSettings) {
    this.clear();

    const maxRes = this.isSoftwareGl ? Math.min(512, shadows.resolution) : shadows.resolution;
    const tempTint = new THREE.Color();
    const baseColor = new THREE.Color();

    for (const spec of lights) {
      if (!spec.enabled) continue;
      baseColor.set(spec.color);
      tempTint.copy(kelvinToColor(spec.temperature || 5500));
      baseColor.multiply(tempTint);

      let light: THREE.Light;
      let target: THREE.Object3D | undefined;

      if (spec.type === "ambient") {
        light = new THREE.AmbientLight(baseColor, spec.intensity);
      } else if (spec.type === "directional") {
        const dl = new THREE.DirectionalLight(baseColor, spec.intensity);
        dl.position.set(spec.x, spec.y, spec.z);
        dl.target.position.set(spec.targetX, spec.targetY, spec.targetZ);
        dl.castShadow = shadows.enabled && spec.castShadow;
        dl.shadow.mapSize.set(maxRes, maxRes);
        dl.shadow.camera.left = -18;
        dl.shadow.camera.right = 18;
        dl.shadow.camera.top = 18;
        dl.shadow.camera.bottom = -18;
        dl.shadow.bias = shadows.bias;
        this.group.add(dl.target);
        target = dl.target;
        light = dl;
      } else if (spec.type === "point") {
        const pl = new THREE.PointLight(baseColor, spec.intensity, Math.max(2, spec.distance), 1.7);
        pl.position.set(spec.x, spec.y, spec.z);
        pl.castShadow = !this.isSoftwareGl && shadows.enabled && spec.castShadow;
        if (pl.castShadow) {
          pl.shadow.mapSize.set(Math.min(1024, maxRes), Math.min(1024, maxRes));
          pl.shadow.bias = shadows.bias;
        }
        light = pl;
      } else if (spec.type === "spot") {
        const sl = new THREE.SpotLight(
          baseColor,
          spec.intensity,
          Math.max(4, spec.distance),
          THREE.MathUtils.degToRad(THREE.MathUtils.clamp(spec.angle, 8, 82)),
          THREE.MathUtils.clamp(spec.penumbra, 0, 1),
          1.6,
        );
        sl.position.set(spec.x, spec.y, spec.z);
        sl.target.position.set(spec.targetX, spec.targetY, spec.targetZ);
        sl.castShadow = shadows.enabled && spec.castShadow;
        if (sl.castShadow) {
          sl.shadow.mapSize.set(Math.min(1024, maxRes), Math.min(1024, maxRes));
          sl.shadow.bias = shadows.bias;
        }
        this.group.add(sl.target);
        target = sl.target;
        light = sl;
      } else {
        // Area light (soft hardware RectAreaLight or PointLight fallback on software WebGL)
        if (!this.isSoftwareGl && rectLibReady) {
          const al = new THREE.RectAreaLight(baseColor, Math.max(0.5, spec.intensity * 0.4), 4.5, 3.0);
          al.position.set(spec.x, spec.y, spec.z);
          al.lookAt(spec.targetX, spec.targetY, spec.targetZ);
          light = al;
        } else {
          const fallback = new THREE.PointLight(baseColor, spec.intensity * 0.85, Math.max(4, spec.distance), 1.4);
          fallback.position.set(spec.x, spec.y, spec.z);
          light = fallback;
        }
      }

      light.intensity *= THREE.MathUtils.clamp(0.4 + shadows.intensity * 0.6, 0.4, 1.3);
      this.group.add(light);
      this.managed.push({ spec, light, target });
    }
  }

  setVisible(visible: boolean) {
    this.group.visible = visible;
  }

  clear() {
    for (const m of this.managed) {
      this.group.remove(m.light);
      if (m.target) this.group.remove(m.target);
      m.light.dispose();
    }
    this.managed = [];
  }

  dispose() {
    this.clear();
    this.scene.remove(this.group);
  }
}
