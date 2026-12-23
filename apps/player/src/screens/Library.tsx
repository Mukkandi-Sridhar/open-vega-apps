import * as React from 'react';
import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {FlatList, Image, StyleSheet, Text, View} from 'react-native';
import {useTVEventHandler} from '@amazon-devices/react-native-kepler';
import {absolute, list, MediaItem, removeItem, requestBoost} from '../lib/api';
import {formatSize, formatTime} from '../lib/format';
import {clearPosition, loadPositions, Position, Settings, SortMode} from '../lib/store';
import {C, FocusButton} from '../components/ui';

type Filter = 'all' | 'video' | 'audio';

interface Props {
  settings: Settings;
  onSettings: (s: Partial<Settings>) => void;
  onPlay: (item: MediaItem, queue: MediaItem[], fromStart: boolean) => void;
  onChangeServer: () => void;
  refreshKey: number;
}

const SORT_LABEL: Record<SortMode, string> = {newest: 'Newest', name: 'Name', size: 'Size'};
const NEXT_SORT: Record<SortMode, SortMode> = {newest: 'name', name: 'size', size: 'newest'};
const FILTER_LABEL: Record<Filter, string> = {all: 'All', video: 'Videos', audio: 'Music'};
const NEXT_FILTER: Record<Filter, Filter> = {all: 'video', video: 'audio', audio: 'all'};

export function sortItems(items: MediaItem[], sort: SortMode, filter: Filter): MediaItem[] {
  const out = items.filter((i) => filter === 'all' || i.kind === filter);
  if (sort === 'name') out.sort((a, b) => a.name.localeCompare(b.name, undefined, {numeric: true}));
  else if (sort === 'size') out.sort((a, b) => b.size - a.size);
  else out.sort((a, b) => b.added - a.added);
  return out;
}

export const Library = ({settings, onSettings, onPlay, onChangeServer, refreshKey}: Props) => {
  const server = settings.server;
  const [items, setItems] = useState<MediaItem[] | null>(null);
  const [error, setError] = useState('');
  const [positions, setPositions] = useState<Record<string, Position>>({});
  const [filter, setFilter] = useState<Filter>('all');
  const [focusedId, setFocusedId] = useState<string | null>(null);
  const [menuFor, setMenuFor] = useState<MediaItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [notice, setNotice] = useState('');
  const focusedRef = useRef<string | null>(null);
  const itemsRef = useRef<MediaItem[]>([]);

  const load = useCallback(async () => {
    try {
      const [data, pos] = await Promise.all([list(server), loadPositions()]);
      setItems(data);
      itemsRef.current = data;
      setPositions(pos);
      setError('');
    } catch (e) {
      setError(
        'Can’t reach the computer. Make sure “Send to TV” is running on the computer and both are on the same Wi-Fi.',
      );
    }
  }, [server]);

  useEffect(() => {
    load();
  }, [load, refreshKey]);

  // New files from the phone show up by themselves; faster while copies are being made.
  const busy = (items || []).some((i) =>
    Object.values(i.boosts).some((b) => b && (b.state === 'running' || b.state === 'queued')),
  );
  useEffect(() => {
    const t = setInterval(load, busy ? 3000 : 10000);
    return () => clearInterval(t);
  }, [load, busy]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 3500);
    return () => clearTimeout(t);
  }, [notice]);

  const shown = useMemo(
    () => sortItems(items || [], settings.sort, filter),
    [items, settings.sort, filter],
  );

  // The Menu (☰) button opens options for the focused video.
  useTVEventHandler((evt) => {
    if (evt.eventKeyAction !== 1) return;
    if (evt.eventType === 'menu' || evt.eventType === 'context_menu') {
      if (menuFor) {
        setMenuFor(null);
        return;
      }
      const it = itemsRef.current.find((i) => i.id === focusedRef.current);
      if (it) {
        setConfirmDelete(false);
        setMenuFor(it);
      }
    }
  });

  const makeLouder = async (item: MediaItem, level: number) => {
    setMenuFor(null);
    try {
      await requestBoost(server, item.file, level);
      setNotice(`Making a ${level}% louder copy of “${item.name}” … it plays louder when ready.`);
      onSettings({boost: level});
      load();
    } catch (e) {
      setNotice(`Couldn’t start: ${String((e as Error).message)}`);
    }
  };

  const remove = async (item: MediaItem) => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setMenuFor(null);
    try {
      await removeItem(server, item.file);
      await clearPosition(item.file);
      setNotice(`Removed “${item.name}” (it’s in the computer’s Trash).`);
      load();
    } catch (e) {
      setNotice(`Couldn’t remove: ${String((e as Error).message)}`);
    }
  };

  const renderItem = ({item, index}: {item: MediaItem; index: number}) => {
    const pos = positions[item.file];
    const pct = pos && pos.d ? Math.min(1, pos.t / pos.d) : 0;
    const loud = Object.entries(item.boosts)
      .filter(([, b]) => b?.state === 'done')
      .map(([l]) => `${l}%`);
    const making = Object.entries(item.boosts).find(
      ([, b]) => b?.state === 'running' || b?.state === 'queued',
    );
    return (
      <FocusButton
        testID={`item-${index}`}
        preferred={index === 0}
        style={st.card}
        onPress={() => onPlay(item, shown, false)}
        onFocus={() => {
          focusedRef.current = item.id;
          setFocusedId(item.id);
        }}>
        <View>
          <View style={st.thumbBox}>
            {item.thumb ? (
              <Image source={{uri: absolute(server, item.thumb)}} style={st.thumb} />
            ) : (
              <Text style={st.thumbIcon}>{item.kind === 'audio' ? '♪' : '▶'}</Text>
            )}
            {item.duration ? (
              <Text style={st.duration}>{formatTime(item.duration)}</Text>
            ) : null}
            {pct > 0 ? (
              <View style={st.progressTrack}>
                <View style={[st.progressFill, {width: `${pct * 100}%`}]} />
              </View>
            ) : null}
          </View>
          <Text style={st.name} numberOfLines={2}>
            {item.name}
          </Text>
          <Text style={st.meta} numberOfLines={1}>
            {[
              item.height ? `${item.height}p` : '',
              formatSize(item.size),
              item.subtitle ? 'CC' : '',
              loud.length ? `🔊 ${loud.join(' ')}` : '',
              making ? `making ${making[0]}% ${Math.round((making[1]?.progress || 0) * 100)}%` : '',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
      </FocusButton>
    );
  };

  const focusedItem = (items || []).find((i) => i.id === focusedId);

  return (
    <View style={st.root}>
      <View style={st.header}>
        <View>
          <Text style={st.title}>Open Player</Text>
          <Text style={st.subtitle}>
            {error ? 'Not connected' : `${shown.length} file${shown.length === 1 ? '' : 's'} · ${server.replace('http://', '')}`}
          </Text>
        </View>
        <View style={st.tools}>
          <FocusButton label="Refresh" onPress={load} style={st.tool} />
          <FocusButton
            label={`Sort: ${SORT_LABEL[settings.sort]}`}
            onPress={() => onSettings({sort: NEXT_SORT[settings.sort]})}
            style={st.tool}
          />
          <FocusButton
            label={`Show: ${FILTER_LABEL[filter]}`}
            onPress={() => setFilter(NEXT_FILTER[filter])}
            style={st.tool}
          />
          <FocusButton label="Computer" onPress={onChangeServer} style={st.tool} />
        </View>
      </View>

      {error ? (
        <View style={st.empty}>
          <Text style={st.emptyTitle}>{error}</Text>
          <View style={st.emptyRow}>
            <FocusButton label="Try again" onPress={load} preferred style={st.tool} />
            <FocusButton label="Change computer" onPress={onChangeServer} style={st.tool} />
          </View>
        </View>
      ) : items === null ? (
        <View style={st.empty}>
          <Text style={st.emptyTitle}>Loading …</Text>
        </View>
      ) : shown.length === 0 ? (
        <View style={st.empty}>
          <Text style={st.emptyTitle}>Nothing here yet</Text>
          <Text style={st.emptyHelp}>
            On your phone, open {server.replace('http://', '')} in the browser and tap “Choose videos to
            send”. They appear here automatically.
          </Text>
        </View>
      ) : (
        <FlatList
          data={shown}
          key="grid4"
          numColumns={4}
          keyExtractor={(i) => i.id}
          renderItem={renderItem}
          contentContainerStyle={st.grid}
          columnWrapperStyle={st.gridRow}
        />
      )}

      <View style={st.footer}>
        <Text style={st.hint}>
          {notice ||
            (focusedItem
              ? `OK = play${positions[focusedItem.file] ? ' (resumes)' : ''}   ☰ Menu = options (play from start, louder, remove)`
              : 'Send videos from your phone: open the computer’s address in the phone browser.')}
        </Text>
      </View>

      {menuFor ? (
        <View style={st.sheetBack}>
          <View style={st.sheet}>
            <Text style={st.sheetTitle} numberOfLines={2}>
              {menuFor.name}
            </Text>
            <FocusButton
              preferred
              label="Play"
              onPress={() => {
                setMenuFor(null);
                onPlay(menuFor, shown, false);
              }}
              style={st.sheetBtn}
            />
            <FocusButton
              label="Play from start"
              onPress={() => {
                setMenuFor(null);
                onPlay(menuFor, shown, true);
              }}
              style={st.sheetBtn}
            />
            {[150, 200, 300].map((l) => {
              const b = menuFor.boosts[String(l)];
              return (
                <FocusButton
                  key={l}
                  label={`Louder ${l}%`}
                  sub={
                    b?.state === 'done'
                      ? 'Ready'
                      : b?.state === 'running' || b?.state === 'queued'
                      ? 'Being made …'
                      : 'Make a louder copy on the computer'
                  }
                  onPress={() => makeLouder(menuFor, l)}
                  style={st.sheetBtn}
                />
              );
            })}
            <FocusButton
              label={confirmDelete ? 'Press again to remove' : 'Remove'}
              sub="Moves it to the computer’s Trash"
              onPress={() => remove(menuFor)}
              style={st.sheetBtn}
              textStyle={confirmDelete ? {color: C.bad} : undefined}
            />
            <FocusButton label="Close" onPress={() => setMenuFor(null)} style={st.sheetBtn} />
          </View>
        </View>
      ) : null}
    </View>
  );
};

const st = StyleSheet.create({
  root: {flex: 1, backgroundColor: C.bg},
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 60,
    paddingTop: 40,
    paddingBottom: 16,
  },
  title: {color: C.text, fontSize: 46, fontWeight: '800'},
  subtitle: {color: C.dim, fontSize: 22, marginTop: 4},
  tools: {flexDirection: 'row', gap: 14},
  tool: {paddingVertical: 12, paddingHorizontal: 22},
  grid: {paddingHorizontal: 48, paddingBottom: 120},
  gridRow: {gap: 24, marginBottom: 24},
  card: {width: 426, padding: 10, backgroundColor: C.panel},
  thumbBox: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: 8,
    backgroundColor: '#05070a',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  thumb: {width: '100%', height: '100%'},
  thumbIcon: {color: C.dim, fontSize: 64},
  duration: {
    position: 'absolute',
    right: 8,
    bottom: 10,
    backgroundColor: '#000000cc',
    color: '#fff',
    fontSize: 18,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 6,
  },
  progressTrack: {position: 'absolute', left: 0, right: 0, bottom: 0, height: 6, backgroundColor: '#ffffff33'},
  progressFill: {height: 6, backgroundColor: C.accent},
  name: {color: C.text, fontSize: 22, fontWeight: '600', marginTop: 10, minHeight: 56},
  meta: {color: C.dim, fontSize: 17, marginTop: 2},
  empty: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 80},
  emptyTitle: {color: C.text, fontSize: 34, fontWeight: '600', textAlign: 'center', maxWidth: 1300},
  emptyHelp: {color: C.dim, fontSize: 26, marginTop: 16, textAlign: 'center', maxWidth: 1200, lineHeight: 38},
  emptyRow: {flexDirection: 'row', gap: 20, marginTop: 30},
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: 60,
    paddingVertical: 18,
    backgroundColor: '#0d1015ee',
  },
  hint: {color: C.dim, fontSize: 22},
  sheetBack: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    backgroundColor: '#000000aa',
    alignItems: 'flex-end',
  },
  sheet: {width: 620, height: '100%', backgroundColor: C.panel, padding: 40, gap: 12},
  sheetTitle: {color: C.text, fontSize: 30, fontWeight: '700', marginBottom: 12},
  sheetBtn: {alignItems: 'flex-start'},
});
