import * as React from 'react';
import {useRef, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {hostOf, normalizeServer, ping, scanForServer} from '../lib/api';
import {C, FocusButton} from '../components/ui';

interface Props {
  current: string;
  onConnected: (server: string) => void;
  onCancel?: () => void;
  message?: string;
}

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '⌫'];

/** Enter the computer's address with the remote, or let the app look for it. */
export const Connect = ({current, onConnected, onCancel, message}: Props) => {
  const [address, setAddress] = useState(hostOf(current) || '');
  const [status, setStatus] = useState(message || '');
  const [busy, setBusy] = useState(false);
  const stopRef = useRef(false);

  const press = (k: string) => {
    if (busy) return;
    if (k === '⌫') setAddress((a) => a.slice(0, -1));
    else setAddress((a) => (a.length < 21 ? a + k : a));
  };

  const tryConnect = async () => {
    const server = normalizeServer(address);
    if (!server) {
      setStatus('Type the address shown on the computer first.');
      return;
    }
    setBusy(true);
    setStatus(`Connecting to ${server} …`);
    const ok = await ping(server, 4000);
    setBusy(false);
    if (ok) {
      onConnected(server);
    } else {
      setStatus(
        'No answer. Check the computer shows "Send to TV is running" and both are on the same Wi-Fi.',
      );
    }
  };

  const autoFind = async () => {
    if (busy) {
      stopRef.current = true;
      return;
    }
    stopRef.current = false;
    setBusy(true);
    setStatus('Looking for the computer on your Wi-Fi …');
    const found = await scanForServer(
      hostOf(normalizeServer(address)) || hostOf(current),
      (done, total) => setStatus(`Looking for the computer … ${Math.round((done / total) * 100)}%`),
      () => stopRef.current,
    );
    setBusy(false);
    if (found) {
      setAddress(hostOf(found));
      onConnected(found);
    } else {
      setStatus(
        stopRef.current
          ? 'Stopped.'
          : 'Not found. Type the address shown on the computer instead.',
      );
    }
  };

  return (
    <View style={st.root}>
      <Text style={st.title}>Connect to your computer</Text>
      <Text style={st.help}>
        Start the “Send to TV” server on your computer. It shows an address like 192.168.1.20.
        Type it here, or press Auto-find.
      </Text>
      <View style={st.row}>
        <View style={st.left}>
          <View style={st.field}>
            <Text style={st.fieldText}>{address || ' '}</Text>
            <Text style={st.port}>:8090</Text>
          </View>
          <View style={st.pad}>
            {KEYS.map((k, i) => (
              <FocusButton
                key={k}
                label={k}
                preferred={i === 0}
                onPress={() => press(k)}
                style={st.key}
                textStyle={st.keyText}
              />
            ))}
          </View>
        </View>
        <View style={st.right}>
          <FocusButton label="Connect" sub="Use this address" onPress={tryConnect} style={st.action} />
          <FocusButton
            label={busy ? 'Stop' : 'Auto-find'}
            sub="Search my Wi-Fi"
            onPress={autoFind}
            style={st.action}
          />
          {onCancel ? (
            <FocusButton label="Back" onPress={onCancel} style={st.action} />
          ) : null}
          <Text style={st.status}>{status}</Text>
        </View>
      </View>
    </View>
  );
};

const st = StyleSheet.create({
  root: {flex: 1, backgroundColor: C.bg, padding: 70},
  title: {color: C.text, fontSize: 48, fontWeight: '700'},
  help: {color: C.dim, fontSize: 26, marginTop: 12, maxWidth: 1400, lineHeight: 36},
  row: {flexDirection: 'row', marginTop: 40, gap: 60},
  left: {width: 560},
  field: {
    flexDirection: 'row',
    alignItems: 'baseline',
    backgroundColor: C.panel,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: C.line,
    paddingHorizontal: 24,
    paddingVertical: 16,
    marginBottom: 20,
  },
  fieldText: {color: C.text, fontSize: 40, fontWeight: '600', letterSpacing: 1},
  port: {color: C.dim, fontSize: 30, marginLeft: 6},
  pad: {flexDirection: 'row', flexWrap: 'wrap', gap: 14},
  key: {width: 172, height: 86, alignItems: 'center'},
  keyText: {fontSize: 36},
  right: {flex: 1, gap: 18, maxWidth: 640},
  action: {paddingVertical: 18},
  status: {color: C.accent, fontSize: 24, marginTop: 10, lineHeight: 34},
});
