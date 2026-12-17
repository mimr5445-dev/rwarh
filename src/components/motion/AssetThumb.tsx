"use client";

import { Anchor, Box, Camera, Flame, Music, Plane, Shield, Sun, Truck, Car } from "lucide-react";
import type { CharacterSpec, MaterialPresetId, VehicleClass, VfxEffectId } from "@/motion/catalog";

const hex = (n: number) => `#${n.toString(16).padStart(6, "0")}`;

export function CharacterThumb({ spec }: { spec: CharacterSpec }) {
  return (
    <svg viewBox="0 0 40 56" className="ms-avatar" aria-hidden="true">
      <rect x="12" y="36" width="7" height="18" rx="3" fill={hex(spec.pants)} />
      <rect x="21" y="36" width="7" height="18" rx="3" fill={hex(spec.pants)} />
      {spec.robe ? <path d="M9 30h22l3 23H6z" fill={hex(spec.jacket)} /> : null}
      <rect x="8" y="20" width="24" height="20" rx="8" fill={hex(spec.jacket)} />
      <rect x="17" y="20" width="6" height="11" fill={hex(spec.shirt)} />
      <circle cx="20" cy="11" r="8" fill={hex(spec.skin)} />
      {spec.beard ? <path d="M13.2 13a6.8 6.8 0 0 0 13.6 0z" fill={spec.beardWhite ? "#e2dcd2" : hex(spec.hair)} /> : null}
      {spec.headgear !== "none" ? (
        <path d="M11.6 10a8.4 8.4 0 0 1 16.8 0z" fill={hex(spec.accent)} />
      ) : spec.hairStyle !== "bald" ? (
        <path d="M12 9.5a8 8 0 0 1 16 0z" fill={hex(spec.hair)} />
      ) : null}
    </svg>
  );
}

const VEHICLE_ICON: Record<VehicleClass, typeof Shield> = {
  armor: Shield,
  air: Plane,
  sea: Anchor,
  support: Truck,
  civil: Car,
};

export function VehicleThumb({ cls }: { cls: VehicleClass }) {
  const Icon = VEHICLE_ICON[cls];
  return (
    <span className="ms-veh-icon">
      <Icon size={17} />
    </span>
  );
}

export function EnvThumb({ swatch }: { swatch: [string, string] }) {
  return (
    <span
      className="ms-env-swatch"
      style={{ background: `linear-gradient(180deg, ${swatch[0]} 0 56%, ${swatch[1]} 56% 100%)` }}
    />
  );
}

export function MaterialThumb({ id, color, roughness, metalness }: { id: MaterialPresetId; color: string; roughness: number; metalness: number }) {
  return (
    <span
      className="ms-mat-orb"
      title={id}
      style={{
        background: `radial-gradient(circle at 32% 28%, #ffffff ${Math.round((1 - roughness) * 28)}%, ${color} 46%, #0c0e12 100%)`,
        borderColor: metalness > 0.5 ? "rgba(255,220,160,0.45)" : "rgba(255,255,255,0.18)",
      }}
    />
  );
}

export function VfxThumb({ id }: { id: VfxEffectId }) {
  const hot = id === "explosion" || id === "fire" || id === "flare" || id === "sparks";
  return (
    <span className="ms-veh-icon" style={{ color: hot ? "#ff8b4a" : "#7dc6ff" }}>
      <Flame size={17} />
    </span>
  );
}

export function GenericThumb({ kind }: { kind: "prop" | "camera" | "light" | "music" }) {
  const Icon =
    kind === "camera" ? Camera : kind === "light" ? Sun : kind === "music" ? Music : Box;
  return (
    <span className="ms-veh-icon">
      <Icon size={17} />
    </span>
  );
}
