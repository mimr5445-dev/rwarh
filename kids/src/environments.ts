// بناء الأماكن الثلاثة من أصول CC0. كل موضع محسوب من بذرة ثابتة، فالغابة نفسها في كل مرة.
import * as THREE from "three";
import type { Assets } from "./stage";
import type { SceneId } from "./model";

interface PlaceOptions {
  x: number;
  z: number;
  rot?: number;
  height?: number;
  scale?: number;
  y?: number;
}

function place(assets: Assets, id: string, opts: PlaceOptions): THREE.Object3D | null {
  const obj = assets.instance(id);
  if (!obj) return null;
  obj.position.set(opts.x, 0, opts.z);
  obj.rotation.y = opts.rot ?? 0;
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  const s = opts.height ? opts.height / Math.max(0.001, size.y) : (opts.scale ?? 1);
  obj.scale.setScalar(s);
  obj.position.y = (opts.y ?? 0) - box.min.y * s;
  obj.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  });
  return obj;
}

/** يمنع وضع شجرة أمام الكاميرا (الممر الأمامي +z) فيحجب المسرح. */
function blocksCamera(x: number, z: number): boolean {
  return z > 3.2 && Math.abs(x) < 9.4;
}

function groundMesh(color: number, radius: number, y = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(radius, 72), new THREE.MeshToonMaterial({ color }));
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.receiveShadow = true;
  return mesh;
}

export function buildEnvironment(
  scene: SceneId,
  assets: Assets,
  rand: () => number,
  _shadow: THREE.Texture,
): { root: THREE.Group; clouds: THREE.Object3D[] } {
  const root = new THREE.Group();
  const clouds: THREE.Object3D[] = [];

  if (scene !== "room") {
    root.add(groundMesh(scene === "forest" ? 0x7cc16b : 0x9ccb6a, 30, 0));
    const clearing = groundMesh(scene === "forest" ? 0xd9b982 : 0xc2a06a, 4.6, 0.012);
    clearing.scale.set(1, 1.25, 1);
    root.add(clearing);

    if (scene === "forest") {
      const trees = ["tree_oak", "tree_round", "tree_autumn", "tree_pine", "tree_birch", "big_tree", "fruit_tree"];
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * Math.PI * 2 + rand() * 0.22;
        const r = 7.4 + rand() * 5.6;
        const id = trees[i % trees.length];
        let z = Math.sin(a) * r;
        const x = Math.cos(a) * r;
        if (blocksCamera(x, z)) z = -z;
        const tree = place(assets, id, {
          x,
          z,
          rot: a + Math.PI + rand() * 0.5,
          height: 4.2 + rand() * 2.8,
        });
        if (tree) root.add(tree);
      }
      for (let i = 0; i < 16; i++) {
        const a = rand() * Math.PI * 2;
        const r = 3.4 + rand() * 4.2;
        const id = ["bush", "bush_berry", "rock_1", "rock_3", "rock_moss"][i % 5];
        const p = place(assets, id, { x: Math.cos(a) * r, z: Math.sin(a) * r, rot: rand() * 6.28, height: id.startsWith("rock") ? 0.5 + rand() * 0.5 : 0.85 + rand() * 0.5 });
        if (p) root.add(p);
      }
      for (let i = 0; i < 26; i++) {
        const a = rand() * Math.PI * 2;
        const r = 2.6 + rand() * 7.4;
        const id = ["flowers", "grass", "grass_short", "plant_1", "mushroom"][i % 5];
        const p = place(assets, id, { x: Math.cos(a) * r, z: Math.sin(a) * r, rot: rand() * 6.28, height: 0.3 + rand() * 0.32 });
        if (p) root.add(p);
      }
    } else {
      // حقل مرتّب: صفوف زرع وسياج.
      for (let i = 0; i < 8; i++) {
        const row = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.08, 5.4), new THREE.MeshToonMaterial({ color: 0x8a5a3b }));
        row.position.set(-4.3 + i * 1.22, 0.02, -3.1);
        row.receiveShadow = true;
        root.add(row);
        for (let j = 0; j < 3; j++) {
          const id = i % 3 === 0 ? "corn" : i % 3 === 1 ? "carrot" : "flower_crop";
          const p = place(assets, id, { x: -4.3 + i * 1.22 + (rand() - 0.5) * 0.3, z: -4.3 + j * 1.45, rot: rand() * 6.28, height: 0.75 + rand() * 0.45 });
          if (p) root.add(p);
        }
      }
      for (let i = 0; i < 9; i++) {
        const x = -6.2 + i * 1.55;
        const p = place(assets, i === 0 || i === 8 ? "fence" : "fence_mid", { x, z: 5.2, rot: Math.PI, height: 0.85 });
        if (p) root.add(p);
      }
      for (let i = 0; i < 8; i++) {
        const a = rand() * Math.PI * 2;
        const r = 6.4 + rand() * 3.2;
        const id = i % 2 === 0 ? "apple_tree" : "tree_round";
        const x = Math.cos(a) * r;
        const z = Math.abs(Math.sin(a) * r) * (blocksCamera(x, Math.sin(a) * r) ? -1 : 1);
        const p = place(assets, id, { x, z, rot: rand() * 6.28, height: 3.4 + rand() * 1.8 });
        if (p) root.add(p);
      }
      for (let i = 0; i < 14; i++) {
        const a = rand() * Math.PI * 2;
        const r = 2.4 + rand() * 4.6;
        const p = place(assets, ["flowers", "flowers", "grass", "bush"][i % 4], { x: Math.cos(a) * r, z: Math.sin(a) * r, rot: rand() * 6.28, height: 0.4 + rand() * 0.35 });
        if (p) root.add(p);
      }
    }

    // سحاب بعيد.
    for (let i = 0; i < 5; i++) {
      const cloud = assets.instance(`cloud_${(i % 3) + 1}`);
      if (!cloud) continue;
      const s = 2.2 + rand() * 2.4;
      cloud.scale.setScalar(s);
      cloud.position.set(-16 + i * 8 + rand() * 2, 9.5 + rand() * 3, -18 - rand() * 8);
      cloud.userData.baseX = cloud.position.x;
      cloud.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (mesh.isMesh) {
          const m = mesh.material as THREE.MeshToonMaterial;
          if (m?.color) m.color.setHex(0xffffff);
          mesh.castShadow = false;
          mesh.receiveShadow = false;
        }
      });
      clouds.push(cloud);
    }
  } else {
    // غرفة دافئة صغيرة: أرضية خشب وجداران ونافذة وسرير ورف كتب — كل شيء داخل إطار الكاميرا.
    const floor = new THREE.Mesh(new THREE.BoxGeometry(13, 0.35, 9), new THREE.MeshToonMaterial({ color: 0xc08a58 }));
    floor.position.y = -0.18;
    floor.receiveShadow = true;
    root.add(floor);

    for (let i = 0; i < 8; i++) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.02, 9), new THREE.MeshToonMaterial({ color: i % 2 ? 0xb87f4f : 0xc78f5c }));
      plank.position.set(-5.6 + i * 1.6, 0.001, 0);
      plank.receiveShadow = true;
      root.add(plank);
    }

    const back = new THREE.Mesh(new THREE.BoxGeometry(13, 5.6, 0.4), new THREE.MeshToonMaterial({ color: 0xf7e6cd }));
    back.position.set(0, 2.7, -4.5);
    back.receiveShadow = true;
    root.add(back);
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.6, 9), new THREE.MeshToonMaterial({ color: 0xefd6b8 }));
    side.position.set(-6.4, 2.7, 0);
    side.receiveShadow = true;
    root.add(side);

    const rug = place(assets, "carpet", { x: 0.2, z: 0.5, height: 0.06 });
    if (rug) root.add(rug);

    const win = place(assets, "window", { x: -1.9, z: -4.28, height: 2.1 });
    if (win) root.add(win);
    const win2 = place(assets, "window", { x: 2.6, z: -4.28, height: 1.6 });
    if (win2) root.add(win2);

    const bed = place(assets, "bed", { x: 3.5, z: -3.3, height: 1.35, rot: Math.PI });
    if (bed) root.add(bed);
    const shelf = place(assets, "bookshelf", { x: -5.4, z: -3.9, height: 2.5 });
    if (shelf) root.add(shelf);
    const shelf2 = place(assets, "shelf", { x: 5.4, z: -4.1, height: 2.0 });
    if (shelf2) root.add(shelf2);
    const table = place(assets, "table", { x: -3.5, z: 0.9, height: 0.75 });
    if (table) root.add(table);
    const chair = place(assets, "chair", { x: -2.2, z: 1.2, height: 0.95, rot: -1.1 });
    if (chair) root.add(chair);
    const plant = place(assets, "houseplant", { x: 5.2, z: 0.9, height: 1.5 });
    if (plant) root.add(plant);
    const plant2 = place(assets, "houseplant", { x: -5.6, z: 2.4, height: 1.1 });
    if (plant2) root.add(plant2);
  }

  return { root, clouds };
}
