/** Where the floating map is, and how it is tilted. Lengths on the screen are in pixels, angles in degrees. */
export type Camera = {
  /** The middle of the map on the screen. */
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  /** 0 looks straight down, 90 looks along the ground. */
  readonly pitch: number;
  readonly yaw: number;
  /** How much the ride rises from the map: 0 is flat, 1 is its full, exaggerated height. */
  readonly rise: number;
};

export type Point = { readonly x: number; readonly y: number };
export type Project = (x: number, y: number, height: number) => Point;

/** Kilometres from the middle of the map to its edge. */
export const MAP_RADIUS = 5.8;

/** How far the eye is from the screen, as a multiple of the map's radius. */
const EYE = 3.4;

const RADIANS = Math.PI / 180;

/** Turns kilometres on the map, y pointing south, into a place on the screen. */
export const projector = (camera: Camera): Project => {
  const scale = camera.radius / MAP_RADIUS;
  const eye = camera.radius * EYE;
  const [sinYaw, cosYaw] = [Math.sin(camera.yaw * RADIANS), Math.cos(camera.yaw * RADIANS)];
  const [sinPitch, cosPitch] = [Math.sin(camera.pitch * RADIANS), Math.cos(camera.pitch * RADIANS)];
  return (x, y, height) => {
    const across = (x * cosYaw - y * sinYaw) * scale;
    const along = (x * sinYaw + y * cosYaw) * scale;
    const up = height * scale;
    const nearness = eye / (eye - (along * sinPitch + up * cosPitch));
    return {
      x: camera.x + across * nearness,
      y: camera.y + (along * cosPitch - up * sinPitch) * nearness,
    };
  };
};

/** The same projection for the browser, for an element of `size` pixels around the origin. */
export const planeTransform = (camera: Camera, size: number): string =>
  [
    `translate(${camera.x}px, ${camera.y}px)`,
    `perspective(${camera.radius * EYE}px)`,
    `rotateX(${camera.pitch}deg)`,
    `rotateZ(${camera.yaw}deg)`,
    `scale3d(${(camera.radius * 2) / size}, ${(camera.radius * 2) / size}, ${(camera.radius * 2) / size})`,
  ].join(' ');

export const mix = (from: number, to: number, share: number): number => from + (to - from) * share;

export const mixCameras = (from: Camera, to: Camera, share: number): Camera => ({
  pitch: mix(from.pitch, to.pitch, share),
  radius: mix(from.radius, to.radius, share),
  rise: mix(from.rise, to.rise, share),
  x: mix(from.x, to.x, share),
  y: mix(from.y, to.y, share),
  yaw: mix(from.yaw, to.yaw, share),
});

export const clamp = (value: number, low = 0, high = 1): number => Math.max(low, Math.min(high, value));

export const smooth = (share: number): number => share * share * (3 - 2 * share);
