import landUrl from './data/map.json?url';
import reliefUrl from './data/relief.json?url';
import type { Land, Relief } from './geo.ts';

const get = async <T,>(url: string): Promise<T> => (await fetch(url)).json() as Promise<T>;
export const [land, relief] = await Promise.all([get<Land>(landUrl), get<Relief>(reliefUrl)]);
