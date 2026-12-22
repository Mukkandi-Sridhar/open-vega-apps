/* global globalThis */
import * as React from 'react';
import {render, waitFor} from '@testing-library/react-native';
import AsyncStorage from '@amazon-devices/react-native-async-storage__async-storage';
import {App} from '../src/App';
import {sortItems} from '../src/screens/Library';
import {absolute, hostOf, MediaItem, normalizeServer, urlForLevel} from '../src/lib/api';
import {formatSize, formatTime, seekStep} from '../src/lib/format';
import {cueAt, parseSubtitles} from '../src/lib/vtt';

jest.mock('@amazon-devices/react-native-async-storage__async-storage', () => {
  const data: Record<string, string> = {};
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (k: string) => data[k] ?? null),
      setItem: jest.fn(async (k: string, v: string) => {
        data[k] = v;
      }),
    },
  };
});

jest.mock('@amazon-devices/react-native-w3cmedia', () => ({
  VideoPlayer: jest.fn(),
  KeplerVideoView: 'KeplerVideoView',
}));

const item = (over: Partial<MediaItem>): MediaItem => ({
  id: 'a.mp4',
  name: 'a',
  file: 'a.mp4',
  kind: 'video',
  size: 100,
  added: 1,
  url: '/media/a.mp4',
  thumb: null,
  subtitle: null,
  boosts: {},
  ...over,
});

describe('server address', () => {
  it('normalizes what the user types', () => {
    expect(normalizeServer('192.168.1.20')).toBe('http://192.168.1.20:8090');
    expect(normalizeServer('192.168.1.20:9000')).toBe('http://192.168.1.20:9000');
    expect(normalizeServer(' http://10.0.0.5:8090/ ')).toBe('http://10.0.0.5:8090');
    expect(normalizeServer('')).toBe('');
    expect(hostOf('http://10.0.0.5:8090')).toBe('10.0.0.5');
  });

  it('picks the louder copy only when it is ready', () => {
    const s = 'http://h:8090';
    const it = item({
      boosts: {'200': {state: 'done', url: '/cache/a.boost200.mkv'}, '300': {state: 'running'}},
    });
    expect(urlForLevel(s, it, 100)).toBe('http://h:8090/media/a.mp4');
    expect(urlForLevel(s, it, 200)).toBe('http://h:8090/cache/a.boost200.mkv');
    expect(urlForLevel(s, it, 300)).toBeNull();
    expect(urlForLevel(s, it, 150)).toBeNull();
    expect(absolute(s, 'https://x/y')).toBe('https://x/y');
  });
});

describe('formatting', () => {
  it('formats times and sizes', () => {
    expect(formatTime(0)).toBe('0:00');
    expect(formatTime(65)).toBe('1:05');
    expect(formatTime(3725)).toBe('1:02:05');
    expect(formatTime(NaN)).toBe('0:00');
    expect(formatSize(1048576 * 5)).toBe('5 MB');
    expect(formatSize(1073741824 * 1.5)).toBe('1.50 GB');
  });
  it('seeks faster when an arrow is held', () => {
    expect(seekStep(0)).toBe(10);
    expect(seekStep(5)).toBe(20);
    expect(seekStep(10)).toBe(30);
    expect(seekStep(20)).toBe(60);
  });
});

describe('subtitles', () => {
  const srt = '1\n00:00:01,000 --> 00:00:03,500\n<i>Hello</i> there\n\n2\n00:00:05,000 --> 00:00:06,000\nSecond\nline\n';
  const vtt = 'WEBVTT\n\n00:01.000 --> 00:02.000 align:center\nVTT cue\n\n01:00:00.000 --> 01:00:01.000\nLate &amp; last';
  it('parses SRT and finds the right line', () => {
    const cues = parseSubtitles(srt);
    expect(cues).toHaveLength(2);
    expect(cueAt(cues, 0.5)).toBe('');
    expect(cueAt(cues, 2)).toBe('Hello there');
    expect(cueAt(cues, 4)).toBe('');
    expect(cueAt(cues, 5.5)).toBe('Second\nline');
  });
  it('parses WebVTT including hour stamps', () => {
    const cues = parseSubtitles(vtt);
    expect(cues.map((c) => c.text)).toEqual(['VTT cue', 'Late & last']);
    expect(cueAt(cues, 3600.5)).toBe('Late & last');
  });
});

describe('library sorting', () => {
  const list = [
    item({id: '1', file: '1', name: 'Episode 10', size: 5, added: 3}),
    item({id: '2', file: '2', name: 'Episode 2', size: 50, added: 1, kind: 'audio'}),
    item({id: '3', file: '3', name: 'Alpha', size: 20, added: 2}),
  ];
  it('sorts and filters', () => {
    expect(sortItems(list, 'newest', 'all').map((i) => i.id)).toEqual(['1', '3', '2']);
    expect(sortItems(list, 'name', 'all').map((i) => i.name)).toEqual(['Alpha', 'Episode 2', 'Episode 10']);
    expect(sortItems(list, 'size', 'all').map((i) => i.id)).toEqual(['2', '3', '1']);
    expect(sortItems(list, 'newest', 'audio').map((i) => i.id)).toEqual(['2']);
  });
});

describe('App', () => {
  it('asks for the computer when it cannot be reached', async () => {
    (globalThis as unknown as {fetch: unknown}).fetch = jest.fn(async () => {
      throw new Error('offline');
    }) as unknown as typeof fetch;
    const screen = render(<App />);
    await waitFor(() => expect(screen.getByText('Connect to your computer')).toBeTruthy());
    expect(screen.getByText('Auto-find')).toBeTruthy();
  });

  it('shows the library when the computer answers', async () => {
    await AsyncStorage.setItem('sp.settings', JSON.stringify({server: 'http://10.0.0.5:8090'}));
    (globalThis as unknown as {fetch: unknown}).fetch = jest.fn(async (url: string) => ({
      ok: true,
      json: async () =>
        String(url).endsWith('/api/ping')
          ? {app: 'sridhar-send', name: 'Mac'}
          : {items: [item({name: 'My movie', duration: 125})]},
    })) as unknown as typeof fetch;
    const screen = render(<App />);
    await waitFor(() => expect(screen.getByText('My movie')).toBeTruthy());
    expect(screen.getByText('2:05')).toBeTruthy();
  });
});
