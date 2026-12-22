import AsyncStorage from '@amazon-devices/react-native-async-storage__async-storage';
import {DEFAULT_SERVER} from './api';

export type ScreenMode = 'fit' | 'fill' | 'strech' | 'none';
export type RepeatMode = 'off' | 'one' | 'all';
export type SortMode = 'newest' | 'name' | 'size';
export type SubSize = 'small' | 'medium' | 'large';

export interface Settings {
  server: string;
  boost: number; // default volume boost for new videos (100 = normal)
  screen: ScreenMode;
  subtitles: boolean;
  subSize: SubSize;
  autoNext: boolean;
  repeat: RepeatMode;
  sort: SortMode;
  seekSeconds: number;
}

export const DEFAULT_SETTINGS: Settings = {
  server: DEFAULT_SERVER,
  boost: 100,
  screen: 'fit',
  subtitles: true,
  subSize: 'medium',
  autoNext: true,
  repeat: 'off',
  sort: 'newest',
  seekSeconds: 10,
};

const SETTINGS = 'sp.settings';
const POSITIONS = 'sp.positions';
const MAX_POSITIONS = 300;

export interface Position {
  t: number; // seconds watched
  d: number; // duration
  at: number; // when saved
}

async function readJson<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

async function writeJson(key: string, value: unknown) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage full or unavailable: not worth interrupting playback for.
  }
}

export async function loadSettings(): Promise<Settings> {
  const saved = await readJson<Partial<Settings>>(SETTINGS, {});
  return {...DEFAULT_SETTINGS, ...saved};
}

export const saveSettings = (s: Settings) => writeJson(SETTINGS, s);

export const loadPositions = () => readJson<Record<string, Position>>(POSITIONS, {});

export async function savePosition(file: string, t: number, d: number) {
  const all = await loadPositions();
  // Finished (or nearly): forget it so it starts fresh next time.
  if (d > 0 && t > d - 15) {
    delete all[file];
  } else if (t > 5) {
    all[file] = {t, d, at: Date.now()};
  }
  const keys = Object.keys(all);
  if (keys.length > MAX_POSITIONS) {
    keys
      .sort((a, b) => all[a].at - all[b].at)
      .slice(0, keys.length - MAX_POSITIONS)
      .forEach((k) => delete all[k]);
  }
  await writeJson(POSITIONS, all);
}

export async function clearPosition(file: string) {
  const all = await loadPositions();
  delete all[file];
  await writeJson(POSITIONS, all);
}
