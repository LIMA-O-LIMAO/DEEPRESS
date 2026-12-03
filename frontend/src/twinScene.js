import * as THREE from "three";
import { INSTRUMENT_STATUS, TWIN_SENSORS } from "./twinTelemetry.js";

export const TWIN_VIEWS = [
  { id: "overview", label: "Visão geral", target: [0, -0.7, 0], offset: [11, 6, 15] },
  { id: "elevated", label: "Vista elevada", target: [0, 0, 0], offset: [1, 16, 15] },
  { id: "platform", label: "Plataforma", layer: "platform", target: [0, 4.9, 0], offset: [6, 3.6, 7] },
  { id: "subsea", label: "Submarino", layer: "subsea", target: [0, 0.8, 0], offset: [5, 2.3, 6.7] },
  { id: "tree", label: "Árvore de natal", layer: "subsea", target: [0.25, 1.05, 0.15], offset: [3.15, 1.35, 4.5] },
  { id: "cutaway", label: "Corte do poço", layer: "well", target: [0, -3.65, 0.12], offset: [6.8, 2.2, 8.3] },
  { id: "instruments", label: "Instrumentação", layer: "sensors", target: [0, -0.45, 0.23], offset: [4.3, 1.8, 7.6] },
  { id: "diagnosis", label: "Diagnóstico de falhas", layer: "sensors", target: [0.42, 1.27, 0.28], offset: [2.75, 1.3, 3.9] },
];

export const TWIN_LAYERS = [
  { id: "platform", label: "Plataforma" },
  { id: "subsea", label: "Estrutura submarina" },
  { id: "well", label: "Corte do poço" },
  { id: "sensors", label: "Sensores" },
];

export const TWIN_EQUIPMENT = [
  { id: "deck", layer: "platform", view: "platform", label: "Plataforma e riser", description: "Convés, torre e ligação conceitual com a cabeça do poço." },
  { id: "wellhead", layer: "subsea", view: "subsea", label: "Cabeça do poço", description: "Base submarina de conexão entre a árvore e os revestimentos." },
  { id: "tree", layer: "subsea", view: "tree", label: "Árvore de natal molhada", description: "Conjunto de válvulas submarinas. O ponto P-TPT está representado nesta árvore." },
  { id: "production", layer: "subsea", view: "subsea", label: "Choke de produção", description: "Válvula de restrição da linha de produção. O P-MON-CKP mede pressão a montante." },
  { id: "gas-lift", layer: "subsea", view: "subsea", label: "Choke de gas lift", description: "Linha de injeção de gás. O P-JUS-CKGL mede pressão a jusante." },
  { id: "casing", layer: "well", view: "cutaway", label: "Coluna e revestimentos", description: "Corte conceitual da coluna de produção, revestimentos e espaço anular." },
  { id: "formation", layer: "well", view: "cutaway", label: "Formações e reservatório", description: "Camadas esquemáticas para contextualizar o poço em corte." },
];

const virtualTag = "P-TPT-V";
const yAxis = new THREE.Vector3(0, 1, 0);
const cutStart = Math.PI / 2;
const cutArc = Math.PI * 1.5;

export function makeTwinScene() {
  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x102d38, 0.019);
  const layers = Object.fromEntries(TWIN_LAYERS.map(({ id }) => [id, new THREE.Group()]));
  scene.add(...Object.values(layers));

  const equipment = new Map(TWIN_EQUIPMENT.map(({ id, layer }) => {
    const group = new THREE.Group();
    group.userData.equipmentId = id;
    layers[layer].add(group);
    return [id, group];
  }));
  const hotspots = new Map();
  const cube = new THREE.BoxGeometry(1, 1, 1);
  const cylinder = new THREE.CylinderGeometry(1, 1, 1, 16);
  const sphere = new THREE.SphereGeometry(1, 20, 12);
  const ring = new THREE.TorusGeometry(1, 0.075, 8, 28);
  const materials = {
    steel: new THREE.MeshStandardMaterial({ color: 0xaabac0, metalness: 0.55, roughness: 0.35 }),
    darkSteel: new THREE.MeshStandardMaterial({ color: 0x425f6d, metalness: 0.38, roughness: 0.55 }),
    warmSteel: new THREE.MeshStandardMaterial({ color: 0xcb9857, metalness: 0.3, roughness: 0.44 }),
    blueSteel: new THREE.MeshStandardMaterial({ color: 0x3a9698, metalness: 0.48, roughness: 0.37 }),
    paleSteel: new THREE.MeshStandardMaterial({ color: 0xcbc7ad, metalness: 0.28, roughness: 0.48 }),
    metalGrate: new THREE.MeshStandardMaterial({ color: 0x778a86, metalness: 0.25, roughness: 0.76, wireframe: true }),
  };

  function mesh(parent, geometry, material, position, scale) {
    const object = new THREE.Mesh(geometry, material);
    object.position.set(...position);
    if (scale) object.scale.set(...scale);
    parent.add(object);
    return object;
  }

  function box(parent, material, x, y, z, w, h, d) {
    return mesh(parent, cube, material, [x, y, z], [w, h, d]);
  }

  function pipe(parent, material, start, end, radius) {
    const from = new THREE.Vector3(...start);
    const to = new THREE.Vector3(...end);
    const direction = new THREE.Vector3().subVectors(to, from);
    const object = mesh(parent, cylinder, material, from.lerp(to, 0.5).toArray(), [radius, direction.length(), radius]);
    object.quaternion.setFromUnitVectors(yAxis, direction.normalize());
    return object;
  }

  function flange(parent, material, x, y, z, radius, thickness) {
    return mesh(parent, cylinder, material, [x, y, z], [radius, thickness, radius]);
  }

  function rails(parent, xMin, xMax, y, z, material) {
    pipe(parent, material, [xMin, y + 0.32, z], [xMax, y + 0.32, z], 0.021);
    pipe(parent, material, [xMin, y + 0.17, z], [xMax, y + 0.17, z], 0.017);
    for (let x = xMin; x < xMax + 0.01; x += (xMax - xMin) / 7) {
      pipe(parent, material, [x, y, z], [x, y + 0.34, z], 0.023);
    }
  }

  const { steel, darkSteel, warmSteel, blueSteel, paleSteel, metalGrate } = materials;

  scene.add(new THREE.HemisphereLight(0xd9f7ff, 0x3b3640, 2.15));
  const key = new THREE.DirectionalLight(0xe5f9ff, 2.6);
  key.position.set(4, 10, 6);
  const fill = new THREE.DirectionalLight(0x91d5e8, 1.4);
  fill.position.set(-6, 4, -4);
  scene.add(key, fill);

  const seabed = mesh(
    layers.subsea,
    new THREE.CircleGeometry(5.5, 64),
    new THREE.MeshStandardMaterial({ color: 0x556d6b, roughness: 0.98, transparent: true, opacity: 0.6, depthWrite: false }),
    [0, -0.065, 0],
  );
  seabed.rotation.x = -Math.PI / 2;
  const grid = new THREE.GridHelper(12, 24, 0x58838a, 0x355b64);
  grid.material.transparent = true;
  grid.material.opacity = 0.42;
  grid.position.y = -0.056;
  layers.subsea.add(grid);

  const platform = equipment.get("deck");
  const water = mesh(
    layers.platform,
    new THREE.CircleGeometry(5.8, 64),
    new THREE.MeshBasicMaterial({ color: 0x519aa9, transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide }),
    [0, 3.7, 0],
  );
  water.rotation.x = -Math.PI / 2;
  pipe(platform, steel, [0, 1.36, 0], [0, 4.12, 0], 0.105);
  box(platform, darkSteel, 0, 4.33, 0, 4.5, 0.26, 3.25);
  box(platform, steel, 0, 4.49, 0, 4.55, 0.09, 3.28);
  for (const x of [-1.58, 1.58]) {
    for (const z of [-1.08, 1.08]) {
      pipe(platform, darkSteel, [1.1 * x, 3.35, 1.15 * z], [x, 4.32, z], 0.13);
      pipe(platform, darkSteel, [1.09 * x, 3.39, 1.1 * z], [0.56 * x, 4.31, z], 0.052);
      box(platform, darkSteel, x, 3.37, z, 1.02, 0.22, 0.72);
    }
  }
  rails(platform, -2.2, 2.2, 4.53, 1.55, warmSteel);
  rails(platform, -2.2, 2.2, 4.53, -1.55, warmSteel);
  for (const y of [4.61, 5.08, 5.56, 6.06, 6.57]) {
    const start = 0.59 - (y - 4.61) * 0.11;
    const end = start - 0.05;
    if (y === 6.57) break;
    for (const side of [-1, 1]) {
      pipe(platform, paleSteel, [-0.38 + side * start, y, -0.43 + start], [-0.38 + side * end, y + 0.49, -0.43 + end], 0.038);
      pipe(platform, paleSteel, [-0.38 + side * start, y, -0.43 - start], [-0.38 + side * end, y + 0.49, -0.43 - end], 0.038);
      pipe(platform, darkSteel, [-0.38 + side * start, y, -0.43 - start], [-0.38 + side * end, y + 0.49, -0.43 + end], 0.025);
    }
    pipe(platform, warmSteel, [-0.38 - start, y, -0.43 + start], [-0.38 + start, y, -0.43 + start], 0.026);
    pipe(platform, warmSteel, [-0.38 - start, y, -0.43 + start], [-0.38 + end, y + 0.49, -0.43 + end], 0.025);
  }
  box(platform, darkSteel, -0.38, 6.58, -0.43, 1.02, 0.13, 1.01);
  box(platform, paleSteel, 1.28, 4.86, -0.75, 1.22, 0.65, 0.91);
  box(platform, darkSteel, 1.28, 5.22, -0.75, 1.35, 0.08, 0.97);
  for (const x of [0.91, 1.18, 1.45, 1.72]) box(platform, blueSteel, x, 4.98, -0.28, 0.13, 0.13, 0.03);
  pipe(platform, steel, [0.75, 4.82, 0.8], [1.89, 4.82, 0.8], 0.22);
  flange(platform, darkSteel, -1.51, 4.56, -0.87, 0.65, 0.065);
  box(platform, paleSteel, -1.54, 4.61, -0.87, 0.05, 0.01, 0.41);
  box(platform, paleSteel, -1.37, 4.61, -0.87, 0.05, 0.01, 0.41);
  box(platform, paleSteel, -1.455, 4.61, -0.87, 0.14, 0.01, 0.05);
  pipe(platform, warmSteel, [-1.9, 4.55, -0.25], [-1.9, 5.47, -0.25], 0.05);
  pipe(platform, warmSteel, [-1.9, 5.47, -0.25], [-2.8, 5.72, 0.12], 0.036);
  pipe(platform, paleSteel, [-2.8, 5.72, 0.12], [-2.8, 5.16, 0.12], 0.012);

  const head = equipment.get("wellhead");
  box(head, darkSteel, 0, 0.07, 0, 2.65, 0.17, 2.08);
  box(head, metalGrate, 0, 0.165, 0, 2.55, 0.035, 1.95);
  flange(head, steel, 0, 0.24, 0, 0.52, 0.18);
  flange(head, darkSteel, 0, 0.42, 0, 0.39, 0.26);
  const boltMesh = new THREE.InstancedMesh(cylinder, warmSteel, 8);
  const bolt = new THREE.Object3D();
  bolt.scale.set(0.043, 0.048, 0.043);
  for (let index = 0; index < 8; index += 1) {
    const angle = index * Math.PI / 4;
    bolt.position.set(Math.sin(angle) * 0.42, 0.35, Math.cos(angle) * 0.42);
    bolt.updateMatrix();
    boltMesh.setMatrixAt(index, bolt.matrix);
  }
  head.add(boltMesh);

  const tree = equipment.get("tree");
  pipe(tree, warmSteel, [0, 0.41, 0], [0, 1.72, 0], 0.22);
  for (const y of [0.54, 0.81, 1.28, 1.65]) flange(tree, steel, 0, y, 0, 0.31, 0.09);
  box(tree, warmSteel, 0, 0.87, 0, 0.43, 0.31, 0.47);
  box(tree, warmSteel, 0, 1.27, 0, 0.44, 0.27, 0.48);
  pipe(tree, steel, [0, 1.39, 0.28], [0.51, 1.39, 0.49], 0.049);
  pipe(tree, steel, [0.51, 1.39, 0.49], [0.58, 1.53, 0.53], 0.054);
  box(tree, darkSteel, -0.49, 1.16, -0.28, 0.34, 0.48, 0.38);
  for (const x of [-0.96, 0.96]) {
    for (const z of [-0.66, 0.66]) pipe(tree, warmSteel, [x, 0.16, z], [x, 1.83, z], 0.052);
    pipe(tree, warmSteel, [x, 1.83, -0.66], [x, 1.83, 0.66], 0.052);
  }
  pipe(tree, warmSteel, [-0.96, 1.83, -0.66], [0.96, 1.83, -0.66], 0.052);

  const production = equipment.get("production");
  pipe(production, steel, [0.18, 0.92, 0], [1.38, 0.92, 0.6], 0.115);
  box(production, warmSteel, 1.62, 0.91, 0.61, 0.46, 0.38, 0.37);
  pipe(production, steel, [1.59, 0.91, 0.61], [2.17, 0.91, 0.61], 0.13);
  pipe(production, steel, [2.17, 0.91, 0.61], [2.17, 0.27, 0.61], 0.13);
  pipe(production, steel, [2.17, 0.27, 0.61], [4.4, 0.09, 2.1], 0.13);
  flange(production, warmSteel, 1.64, 1.15, 0.61, 0.16, 0.13);

  const gas = equipment.get("gas-lift");
  pipe(gas, blueSteel, [-3.9, 0.05, 0.87], [-2.45, 0.23, 0.62], 0.086);
  pipe(gas, blueSteel, [-2.45, 0.23, 0.62], [-2.45, 0.82, 0.62], 0.086);
  pipe(gas, blueSteel, [-2.45, 0.82, 0.62], [-1.71, 0.82, 0.62], 0.086);
  box(gas, warmSteel, -2.02, 0.82, 0.62, 0.32, 0.27, 0.27);
  pipe(gas, blueSteel, [-1.71, 0.82, 0.62], [-0.22, 0.64, 0.14], 0.086);

  const formation = equipment.get("formation");
  const strata = [
    [0, -1.58, 0x73867b], [-1.58, -3.08, 0x7e7864], [-3.08, -4.68, 0x626f70],
    [-4.68, -6.18, 0x8a7764], [-6.18, -7.55, 0x625953],
  ];
  for (const [top, bottom, color] of strata) {
    const middle = (top + bottom) / 2;
    const height = top - bottom;
    const material = new THREE.MeshStandardMaterial({ color, side: THREE.DoubleSide, roughness: 0.95 });
    mesh(formation, new THREE.CylinderGeometry(4.56, 4.56, height - 0.035, 52, 1, true, cutStart, cutArc), material, [0, middle, 0]);
    for (const y of [top - 0.025, bottom + 0.025]) {
      const shelf = mesh(formation, new THREE.RingGeometry(3.65, 4.56, 52, 1, 0, cutArc), material, [0, y, 0]);
      shelf.rotation.x = -Math.PI / 2;
    }
    box(formation, material, 2.34, middle, 0, 4.43, height - 0.035, 0.072);
    box(formation, material, 0, middle, 2.34, 0.072, height - 0.035, 4.43);
  }
  const reservoir = mesh(formation, sphere, new THREE.MeshStandardMaterial({ color: 0xa57951, roughness: 0.94 }), [0.28, -7.36, 0.2], [2.1, 0.39, 1.2]);
  reservoir.rotation.y = 0.28;

  const casing = equipment.get("casing");
  function cutTube(radius, top, bottom, material) {
    mesh(casing,
      new THREE.CylinderGeometry(radius, radius, top - bottom, 28, 1, true, cutStart, cutArc),
      material, [0, (top + bottom) / 2, 0]);
  }
  const casingSteel = new THREE.MeshStandardMaterial({ color: 0xa4b3b5, metalness: 0.34, roughness: 0.56, side: THREE.DoubleSide });
  const liner = new THREE.MeshStandardMaterial({ color: 0x577e84, metalness: 0.45, roughness: 0.42, side: THREE.DoubleSide });
  cutTube(0.61, 0.09, -3.72, casingSteel);
  cutTube(0.43, -0.23, -6.47, liner);
  cutTube(0.30, -2.64, -7.52, casingSteel);
  pipe(casing, blueSteel, [0, -7.5, 0], [0, 0.03, 0], 0.128);
  for (const y of [-1.32, -2.73, -4.02, -5.41, -6.62]) flange(casing, steel, 0, y, 0, 0.175, 0.06);
  pipe(casing, steel, [-0.26, -2.74, 0.26], [-0.53, -2.74, 0.48], 0.054);

  function addHotspot(tag, sensorTag, position, color, radius) {
    const material = new THREE.MeshBasicMaterial({ color });
    const marker = mesh(layers.sensors, sphere, material, position, [radius, radius, radius]);
    marker.userData.sensorTag = sensorTag;
    const halo = mesh(layers.sensors, ring, material, position, [radius * 1.65, radius * 1.65, radius * 1.65]);
    hotspots.set(tag, { halo, marker, material, radius });
  }

  for (const { tag, position } of TWIN_SENSORS) addHotspot(tag, tag, position, INSTRUMENT_STATUS.ok.color, 0.095);
  addHotspot(virtualTag, "P-TPT", [0.77, 1.88, 0.64], INSTRUMENT_STATUS.virtual.color, 0.067);

  const outline = new THREE.BoxHelper(equipment.get("tree"), 0x66c9bf);
  outline.material.depthTest = false;
  outline.material.transparent = true;
  outline.material.opacity = 0.64;
  outline.visible = false;
  scene.add(outline);

  return { scene, layers, equipment, hotspots, outline };
}

export function syncTwinScene(model, { layers, sensors, selectedTag, selectedEquipment, isolated, estimate, viewId }) {
  const sensorLayer = sensors.find(({ tag }) => tag === selectedTag)?.layer;
  for (const { id } of TWIN_LAYERS) {
    model.layers[id].visible = layers[id] && (!isolated || id === "sensors" || id === sensorLayer);
  }

  for (const sensor of sensors) {
    const { marker, halo, material, radius } = model.hotspots.get(sensor.tag);
    const selected = sensor.tag === selectedTag && !selectedEquipment;
    material.color.setHex(INSTRUMENT_STATUS[sensor.highlight].color);
    marker.visible = !isolated || selected;
    marker.scale.setScalar(radius * (selected ? 1.31 : 1));
    halo.visible = marker.visible && (selected || sensor.highlight !== "ok" || viewId === "diagnosis");
    halo.scale.setScalar(radius * (selected ? 2.22 : 1.65));
  }

  const virtual = model.hotspots.get(virtualTag);
  virtual.marker.visible = estimate.estimate !== null && (!isolated || selectedTag === "P-TPT");
  virtual.material.color.setHex(estimate.origin === "indisponivel" ? INSTRUMENT_STATUS.sem_sinal.color : INSTRUMENT_STATUS.virtual.color);
  virtual.halo.visible = virtual.marker.visible && selectedTag === "P-TPT" && !selectedEquipment;

  const selectedGroup = model.equipment.get(selectedEquipment);
  model.outline.visible = Boolean(selectedGroup?.parent.visible);
  if (model.outline.visible) model.outline.setFromObject(selectedGroup);
}

export function hasVisibleParents(object) {
  for (let current = object; current; current = current.parent) {
    if (!current.visible) return false;
  }
  return true;
}

export function pickTwinObject(model, raycaster) {
  const markers = [...model.hotspots.values()].map(({ marker }) => marker).filter(hasVisibleParents);
  const markerHits = raycaster.intersectObjects(markers, false);
  const equipmentHits = raycaster.intersectObjects(
    [...model.equipment.values()].filter(hasVisibleParents),
    true,
  ).filter(({ object }) => hasVisibleParents(object));
  if (markerHits.length && (!equipmentHits.length || markerHits[0].distance < equipmentHits[0].distance + 0.55)) {
    return { sensorTag: markerHits[0].object.userData.sensorTag };
  }
  for (let hit = equipmentHits[0]?.object; hit; hit = hit.parent) {
    if (hit.userData.equipmentId) return { equipmentId: hit.userData.equipmentId };
  }
  return null;
}

export function disposeTwinScene(scene) {
  const geometries = new Set();
  const materials = new Set();
  scene.traverse((object) => {
    if (object.geometry) geometries.add(object.geometry);
    const entries = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of entries) if (material) materials.add(material);
    if (object.isInstancedMesh) object.dispose();
  });
  geometries.forEach((geometry) => geometry.dispose());
  materials.forEach((material) => material.dispose());
}
