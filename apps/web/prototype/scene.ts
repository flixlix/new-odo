import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

import { drawLand, flat, metresBetween, places } from './geo.ts';
import type { Palette } from './geo.ts';
import { land, relief } from './land-data.ts';
import type { Ride, Sample } from './rides.ts';

const DUSK: Palette = {
  forest: '#17372c', halo: '', land: '#25503f', minor: '#336350', road: '#5d8a75', text: '', town: '#55705f', water: '#2c6c92',
};
const SKY = '#10201b';

const M = 1 / 1000; // one unit is a kilometre
const [cx, cy] = flat((relief.west + relief.east) / 2, (relief.south + relief.north) / 2);
const LIFT = 3.2;
const low = Math.min(...relief.heights);
export const toWorld = (lon: number, lat: number): [number, number] => {
  const [x, y] = flat(lon, lat);
  return [(x - cx) * 111.32, (y - cy) * 111.32];
};
const heightAt = (lon: number, lat: number): number => {
  const u = Math.max(0, Math.min(relief.cols - 1.001, ((lon - relief.west) / (relief.east - relief.west)) * (relief.cols - 1)));
  const v = Math.max(0, Math.min(relief.rows - 1.001, ((relief.north - lat) / (relief.north - relief.south)) * (relief.rows - 1)));
  const c = Math.floor(u); const r = Math.floor(v); const fu = u - c; const fv = v - r;
  const g = (rr: number, cc: number): number => relief.heights[rr * relief.cols + cc]!;
  return (g(r, c) * (1 - fu) + g(r, c + 1) * fu) * (1 - fv) + (g(r + 1, c) * (1 - fu) + g(r + 1, c + 1) * fu) * fv;
};
const up = (ele: number): number => (ele - low) * M * LIFT;

const texture = (): THREE.Texture => {
  const size = 3072;
  const canvas = document.createElement('canvas');
  const ratio = (relief.north - relief.south) / ((relief.east - relief.west) * (flat(1, 0)[0]));
  canvas.width = size; canvas.height = Math.round(size * ratio);
  const ctx = canvas.getContext('2d')!;
  const px = (lon: number, lat: number): [number, number] => [
    ((lon - relief.west) / (relief.east - relief.west)) * size, ((relief.north - lat) / (relief.north - relief.south)) * canvas.height];
  drawLand(ctx, land, px, DUSK, 1.8);
  // Contour lines every 25 m.
  const { cols, rows, heights } = relief;
  ctx.strokeStyle = 'rgb(214 236 224 / 0.16)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let r = 0; r < rows - 1; r += 1) for (let c = 0; c < cols - 1; c += 1) {
    const q = [heights[r * cols + c]!, heights[r * cols + c + 1]!, heights[(r + 1) * cols + c + 1]!, heights[(r + 1) * cols + c]!];
    for (let level = Math.ceil(Math.min(...q) / 25) * 25; level <= Math.max(...q); level += 25) {
      const cut: [number, number][] = [];
      const edge = (a: number, b: number, x0: number, y0: number, x1: number, y1: number): void => {
        if ((a < level) !== (b < level)) { const t = (level - a) / (b - a); cut.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]); }
      };
      edge(q[0]!, q[1]!, c, r, c + 1, r); edge(q[1]!, q[2]!, c + 1, r, c + 1, r + 1);
      edge(q[2]!, q[3]!, c + 1, r + 1, c, r + 1); edge(q[3]!, q[0]!, c, r + 1, c, r);
      for (let i = 0; i + 1 < cut.length; i += 2) {
        ctx.moveTo((cut[i]![0] / (cols - 1)) * size, (cut[i]![1] / (rows - 1)) * canvas.height);
        ctx.lineTo((cut[i + 1]![0] / (cols - 1)) * size, (cut[i + 1]![1] / (rows - 1)) * canvas.height);
      }
    }
  }
  ctx.stroke();
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
};

const ground = (): THREE.Mesh => {
  const { cols, rows, west, east, north, south, heights } = relief;
  const position = new Float32Array(cols * rows * 3);
  const uv = new Float32Array(cols * rows * 2);
  const index: number[] = [];
  for (let r = 0; r < rows; r += 1) for (let c = 0; c < cols; c += 1) {
    const i = r * cols + c;
    const [x, z] = toWorld(west + ((east - west) * c) / (cols - 1), north - ((north - south) * r) / (rows - 1));
    position.set([x, up(heights[i]!), z], i * 3);
    uv.set([c / (cols - 1), 1 - r / (rows - 1)], i * 2);
    if (r < rows - 1 && c < cols - 1) index.push(i, i + cols, i + 1, i + 1, i + cols, i + cols + 1);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return new THREE.Mesh(geometry, new THREE.MeshLambertMaterial({ map: texture() }));
};

export type Wall = (s: Sample) => { color: string; height: number };
export type Label = { name: string; x: number; y: number; show: boolean; kind: 'here' | 'home' | 'place' };

export type Scene = {
  setRide: (ride: Ride, wall: Wall) => void;
  setHere: (s: Sample) => void;
  setInset: (left: number, bottom: number) => void;
  dispose: () => void;
};

export const createScene = (host: HTMLElement, onLabels: (labels: Label[]) => void, still: boolean): Scene => {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  renderer.setClearColor(SKY);
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(SKY, 26, 52);
  scene.add(new THREE.HemisphereLight('#dff1ff', '#1c2b22', 1.5));
  const sun = new THREE.DirectionalLight('#ffe2b8', 2.9);
  sun.position.set(-8, 5.5, -5);
  scene.add(sun, ground());
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 120);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true; controls.enablePan = false;
  controls.minPolarAngle = 0.35; controls.maxPolarAngle = 1.24;
  controls.minDistance = 7; controls.maxDistance = 38;
  controls.autoRotate = !still; controls.autoRotateSpeed = 0.35;
  controls.addEventListener('start', () => { controls.autoRotate = false; });
  const bead = new THREE.Mesh(new THREE.SphereGeometry(0.16, 24, 16), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false }));
  bead.renderOrder = 5;
  scene.add(bead);
  let group = new THREE.Group();
  scene.add(group);
  let ride: Ride | null = null;
  let names: { name: string; at: THREE.Vector3; kind: Label['kind'] }[] = [];
  let inset: [number, number] = [0, 0];
  let growth = 1;
  let walls: THREE.Mesh | null = null;
  const goal = { distance: 20, target: new THREE.Vector3() };
  let moving = 0;

  const ground3 = (s: Sample): THREE.Vector3 => {
    const [x, z] = toWorld(s.lon, s.lat);
    return new THREE.Vector3(x, up(heightAt(s.lon, s.lat)) + 0.06, z);
  };
  const strip = (quads: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3, string][]): THREE.BufferGeometry => {
    const position: number[] = []; const colors: number[] = []; const color = new THREE.Color();
    for (const [a, b, c, d, hex] of quads) {
      color.set(hex);
      for (const p of [a, b, c, a, c, d]) { position.push(p.x, p.y, p.z); colors.push(color.r, color.g, color.b); }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    return geometry;
  };

  const resize = (): void => {
    const w = host.clientWidth; const h = host.clientHeight;
    if (w === 0 || h === 0) return;
    renderer.setSize(w, h);
    camera.aspect = w / h;
    // Shift the picture so the ride sits in the free part beside or above the panel.
    camera.setViewOffset(w, h, -inset[0] / 2, inset[1] / 2, w, h);
    camera.updateProjectionMatrix();
  };
  const observer = new ResizeObserver(resize);
  observer.observe(host);

  let frame = 0;
  const loop = (): void => {
    frame = requestAnimationFrame(loop);
    if (moving > 0) {
      moving -= 1;
      controls.target.lerp(goal.target, still ? 1 : 0.09);
      const offset = camera.position.clone().sub(controls.target);
      offset.setLength(offset.length() + (goal.distance - offset.length()) * (still ? 1 : 0.09));
      camera.position.copy(controls.target).add(offset);
    }
    if (growth < 1 && walls) { growth = Math.min(1, growth + (still ? 1 : 0.045)); (walls.material as THREE.ShaderMaterial).uniforms['grow']!.value = 1 - (1 - growth) ** 3; }
    controls.update();
    renderer.render(scene, camera);
    const w = host.clientWidth; const h = host.clientHeight;
    const taken: [number, number][] = [];
    onLabels(names.map((n) => {
      const p = n.at.clone().project(camera);
      const x = ((p.x + 1) / 2) * w; const y = ((1 - p.y) / 2) * h;
      const inside = x > inset[0] + 46 && x < w - 46 && y > 74 && y < h - inset[1] - 14 && p.z < 1;
      const free = taken.every(([a, b]) => Math.abs(a - x) > 92 || Math.abs(b - y) > 26);
      if (inside && free) taken.push([x, y]);
      return { kind: n.kind, name: n.name, show: inside && free, x, y };
    }));
  };
  loop();

  return {
    dispose: () => { cancelAnimationFrame(frame); observer.disconnect(); controls.dispose(); renderer.dispose(); renderer.domElement.remove(); },
    setHere: (s) => { bead.position.copy(ground3(s)); },
    setInset: (left, bottom) => { inset = [left, bottom]; resize(); },
    setRide: (next, wall) => {
      const s = next.samples;
      const p = s.map(ground3);
      scene.remove(group);
      group.traverse((o) => { if (o instanceof THREE.Mesh) o.geometry.dispose(); });
      group = new THREE.Group();
      const flatQuads: Parameters<typeof strip>[0] = [];
      const position: number[] = []; const colors: number[] = []; const base: number[] = []; const color = new THREE.Color();
      for (let i = 0; i < s.length - 1; i += 1) {
        const a = p[i]!; const b = p[i + 1]!;
        const side = new THREE.Vector3(a.z - b.z, 0, b.x - a.x).normalize().multiplyScalar(0.055);
        flatQuads.push([a.clone().add(side), b.clone().add(side), b.clone().sub(side), a.clone().sub(side), '#f4fbf7']);
        const one = wall(s[i]!); const two = wall(s[i + 1]!);
        if (one.height > 0) {
          color.set(one.color);
          const end = two.color === one.color ? two.height : one.height;
          const quad: [THREE.Vector3, number][] = [[a, 0], [b, 0], [b, end], [a, 0], [b, end], [a, one.height]];
          for (const [v, lift] of quad) { position.push(v.x, v.y, v.z); base.push(lift); colors.push(color.r, color.g, color.b); }
        }
      }
      const path = new THREE.Mesh(strip(flatQuads), new THREE.MeshBasicMaterial({ polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -60, side: THREE.DoubleSide, vertexColors: true }));
      const ghost = new THREE.Mesh(path.geometry, new THREE.MeshBasicMaterial({ color: '#f4fbf7', depthTest: false, opacity: 0.22, side: THREE.DoubleSide, transparent: true }));
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
      geometry.setAttribute('lift', new THREE.Float32BufferAttribute(base, 1));
      walls = new THREE.Mesh(geometry, new THREE.ShaderMaterial({
        fragmentShader: 'varying vec3 c; varying float t; void main(){ gl_FragColor = vec4(c * (0.8 + 0.3 * t), 0.94); \n#include <colorspace_fragment>\n }',
        side: THREE.DoubleSide, transparent: true, uniforms: { grow: { value: 0 } },
        vertexShader: 'attribute vec3 color; attribute float lift; uniform float grow; varying vec3 c; varying float t; void main(){ c = color; t = step(0.0001, lift); gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(0.0, lift * grow, 0.0), 1.0); }',
      }));
      growth = 0;
      group.add(path, ghost, walls);
      scene.add(group);
      if (ride !== next) {
        const box = new THREE.Box3().setFromPoints(p);
        box.getCenter(goal.target);
        const size = box.getSize(new THREE.Vector3());
        const w = Math.max(1, host.clientWidth - inset[0]); const h = Math.max(1, host.clientHeight - inset[1]);
        const reach = Math.hypot(size.x, size.z) * 1.02;
        const view = 2 * Math.tan((camera.fov * Math.PI) / 360);
        goal.distance = Math.min(37, Math.max((reach / view) * (host.clientHeight / w), (reach / view) * 0.92 * (host.clientHeight / h)));
        if (ride === null) {
          controls.target.copy(goal.target);
          camera.position.copy(goal.target).add(new THREE.Vector3(0.32, 0.86, 0.92).setLength(goal.distance));
        }
        moving = 90;
        names = [
          { at: p[0]!, kind: 'home', name: 'Start' },
          ...next.route.stops.map((stop) => { const [x, z] = toWorld(stop.lon, stop.lat); return { at: new THREE.Vector3(x, up(heightAt(stop.lon, stop.lat)), z), kind: 'home' as const, name: stop.label }; }),
          ...places(land).filter((place) => s.some((q) => metresBetween(q, place) < 1800)).map((place) => {
            const [x, z] = toWorld(place.lon, place.lat);
            return { at: new THREE.Vector3(x, up(heightAt(place.lon, place.lat)) + 0.25, z), kind: 'place' as const, name: place.name };
          }),
        ];
        ride = next;
      }
    },
  };
};
