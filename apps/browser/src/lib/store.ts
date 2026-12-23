import AsyncStorage from '@amazon-devices/react-native-async-storage__async-storage';

export interface Entry {
  url: string;
  at: number;
}

export interface Settings {
  desktopMode: boolean;
  cursor: boolean;
  fullscreen: boolean;
  zoom: number;
  dark: boolean;
  popupGuard: boolean;
}

const DEFAULT_SETTINGS: Settings = {
  desktopMode: false,
  cursor: true,
  fullscreen: false,
  zoom: 1,
  dark: false,
  popupGuard: true,
};

const BOOKMARKS = 'orbit.bookmarks';
const HISTORY = 'orbit.history';
const SETTINGS = 'orbit.settings';
const HISTORY_LIMIT = 100;

const readJson = async <T>(key: string, fallback: T): Promise<T> => {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const writeJson = async (key: string, value: unknown) => {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Storage failures should never break browsing.
  }
};

export const loadBookmarks = () => readJson<Entry[]>(BOOKMARKS, []);
export const loadHistory = () => readJson<Entry[]>(HISTORY, []);
export const loadSettings = async (): Promise<Settings> => ({
  ...DEFAULT_SETTINGS,
  ...(await readJson<Partial<Settings>>(SETTINGS, {})),
});

export const saveSettings = (settings: Settings) =>
  writeJson(SETTINGS, settings);

// Adds or removes the page; returns the new list.
export const toggleBookmark = async (url: string): Promise<Entry[]> => {
  const list = await loadBookmarks();
  const exists = list.some((entry) => entry.url === url);
  const next = exists
    ? list.filter((entry) => entry.url !== url)
    : [{url, at: Date.now()}, ...list];
  await writeJson(BOOKMARKS, next);
  return next;
};

export const addHistory = async (url: string): Promise<Entry[]> => {
  const list = await loadHistory();
  const next = [
    {url, at: Date.now()},
    ...list.filter((entry) => entry.url !== url),
  ].slice(0, HISTORY_LIMIT);
  await writeJson(HISTORY, next);
  return next;
};

export const clearHistory = () => writeJson(HISTORY, []);

// Tabs: only the open tab has a live page (the stick lacks memory for
// more); the others keep their address and reload when you switch.
export interface Tab {
  id: number;
  url: string;
}

export interface TabState {
  tabs: Tab[];
  active: number; // id of the open tab
  previous: number | null; // id of the tab before it
}

export const MAX_TABS = 6;
const TABS = 'orbit.tabs';

export const loadTabs = async (homeUrl: string): Promise<TabState> => {
  const saved = await readJson<TabState | null>(TABS, null);
  if (
    saved &&
    Array.isArray(saved.tabs) &&
    saved.tabs.length > 0 &&
    saved.tabs.some((t) => t.id === saved.active)
  ) {
    return {...saved, tabs: saved.tabs.slice(0, MAX_TABS)};
  }
  return {tabs: [{id: 1, url: homeUrl}], active: 1, previous: null};
};

export const saveTabs = (state: TabState) => writeJson(TABS, state);
