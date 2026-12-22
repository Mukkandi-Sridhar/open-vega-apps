import * as React from 'react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {useKeplerBackHandler} from '@amazon-devices/react-native-kepler';
import {MediaItem, ping} from './lib/api';
import {DEFAULT_SETTINGS, loadSettings, saveSettings, Settings} from './lib/store';
import {Connect} from './screens/Connect';
import {Library} from './screens/Library';
import {Player} from './screens/Player';
import {C} from './components/ui';

type Screen =
  | {name: 'loading'}
  | {name: 'connect'; message?: string; canCancel: boolean}
  | {name: 'library'}
  | {name: 'player'; item: MediaItem; queue: MediaItem[]; fromStart: boolean};

export const App = () => {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [screen, setScreen] = useState<Screen>({name: 'loading'});
  const [refreshKey, setRefreshKey] = useState(0);
  const settingsRef = useRef(settings);
  const backHandler = useKeplerBackHandler();

  useEffect(() => {
    (async () => {
      const s = await loadSettings();
      settingsRef.current = s;
      setSettings(s);
      const ok = s.server ? await ping(s.server, 3000) : null;
      setScreen(
        ok
          ? {name: 'library'}
          : {
              name: 'connect',
              canCancel: false,
              message: s.server ? 'Couldn’t find the computer at the saved address.' : undefined,
            },
      );
    })();
  }, []);

  const updateSettings = useCallback((patch: Partial<Settings>) => {
    const next = {...settingsRef.current, ...patch};
    settingsRef.current = next;
    setSettings(next);
    saveSettings(next);
  }, []);

  // Back on the connect screen returns to the list; on the list it leaves the app.
  useEffect(() => {
    const sub = backHandler.addEventListener('hardwareBackPress', () => {
      if (screen.name === 'connect' && screen.canCancel) {
        setScreen({name: 'library'});
        return true;
      }
      return false; // let the system close the app
    });
    return () => sub.remove();
  }, [backHandler, screen]);

  if (screen.name === 'loading') {
    return (
      <View style={st.splash}>
        <Text style={st.logo}>▶</Text>
        <Text style={st.splashText}>Sridhar Player</Text>
      </View>
    );
  }

  if (screen.name === 'connect') {
    return (
      <Connect
        current={settings.server}
        message={screen.message}
        onCancel={screen.canCancel ? () => setScreen({name: 'library'}) : undefined}
        onConnected={(server) => {
          updateSettings({server});
          setRefreshKey((k) => k + 1);
          setScreen({name: 'library'});
        }}
      />
    );
  }

  if (screen.name === 'player') {
    return (
      <Player
        key={screen.item.file}
        settings={settings}
        onSettings={updateSettings}
        item={screen.item}
        queue={screen.queue}
        fromStart={screen.fromStart}
        onChangeItem={(item) => setScreen({...screen, item, fromStart: false})}
        onExit={() => {
          setRefreshKey((k) => k + 1);
          setScreen({name: 'library'});
        }}
      />
    );
  }

  return (
    <Library
      settings={settings}
      onSettings={updateSettings}
      refreshKey={refreshKey}
      onChangeServer={() => setScreen({name: 'connect', canCancel: true})}
      onPlay={(item, queue, fromStart) => setScreen({name: 'player', item, queue, fromStart})}
    />
  );
};

const st = StyleSheet.create({
  splash: {flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center'},
  logo: {color: C.accent, fontSize: 140},
  splashText: {color: C.text, fontSize: 48, fontWeight: '700', marginTop: 10},
});
