import type { LatLon } from '@odo/contract';
import { z } from 'zod';

import { request } from './api.ts';

const LONGEST = 1600;

/** Redraws a photo small enough to share. That also drops its metadata, such as where else it was taken. */
const shrink = async (file: File): Promise<string> => {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, LONGEST / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')?.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  return canvas.toDataURL('image/jpeg', 0.8).replace('data:image/jpeg;base64,', '');
};

export const sharePhoto = async (file: File, position: LatLon): Promise<void> => {
  const data = await shrink(file);
  await request('POST', '/photos', z.object({ id: z.string() }), { ...position, data, mime: 'image/jpeg' });
};
