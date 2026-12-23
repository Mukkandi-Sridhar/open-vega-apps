import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';
import {
  AudioManager,
  AudioStatus,
  AudioVolumeType,
} from '@amazon-devices/keplerscript-audio-lib';

const MEDIA = AudioVolumeType.VOLUME_TYPE_MEDIA;
const MIN_VOLUME = 0;
const MAX_VOLUME = 100;

type Tone = 'info' | 'good' | 'bad';
interface Status {
  tone: Tone;
  text: string;
}

const clamp = (value: number) =>
  Math.min(MAX_VOLUME, Math.max(MIN_VOLUME, Math.round(value)));

const describeStatus = (code: number) => {
  if (code === AudioStatus.STATUS_PERMISSION_DENIED) {
    return 'No Permission: the system did not allow this app to access system volume.';
  }
  if (code === AudioStatus.STATUS_INVALID_OPERATION) {
    return 'This device refused the volume change (error -8: invalid operation).';
  }
  return `The audio service returned error ${code}.`;
};

interface ActionProps {
  label: string;
  onPress: () => void;
  testID: string;
  disabled?: boolean;
  preferred?: boolean;
}

const Action = ({label, onPress, testID, disabled, preferred}: ActionProps) => {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      style={[
        styles.action,
        focused && styles.actionFocused,
        disabled && styles.actionDisabled,
      ]}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      disabled={disabled}
      hasTVPreferredFocus={preferred}
      accessibilityRole="button"
      accessibilityLabel={label}
      testID={testID}>
      <Text style={styles.actionLabel}>{label}</Text>
    </Pressable>
  );
};

export const App = () => {
  const [volume, setVolume] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<Status>({
    tone: 'info',
    text: 'Reading volume...',
  });
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Returns the level the system reports, or null if it could not be read.
  const read = useCallback(async (): Promise<number | null> => {
    try {
      const level = await AudioManager.getVolumeAsync(MEDIA);
      if (!mounted.current) {
        return null;
      }
      if (level < 0) {
        setVolume(null);
        setStatus({tone: 'bad', text: describeStatus(level)});
        return null;
      }
      setVolume(level);
      return level;
    } catch (error) {
      if (mounted.current) {
        setVolume(null);
        setStatus({
          tone: 'bad',
          text: `No Permission or service error: ${String(error)}`,
        });
      }
      return null;
    }
  }, []);

  const refresh = useCallback(async () => {
    setBusy(true);
    const level = await read();
    if (mounted.current) {
      if (level !== null) {
        setStatus({tone: 'info', text: 'Current media volume on this stick.'});
      }
      setBusy(false);
    }
  }, [read]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  // Sets the level, then reads it back so the screen only ever reports what
  // the system actually did.
  const apply = useCallback(
    async (target: number) => {
      const wanted = clamp(target);
      setBusy(true);
      try {
        const code = await AudioManager.setVolumeAsync(MEDIA, wanted);
        if (!mounted.current) {
          return;
        }
        if (code !== AudioStatus.STATUS_NO_ERROR) {
          setStatus({tone: 'bad', text: describeStatus(code)});
          return;
        }
        const level = await read();
        if (!mounted.current || level === null) {
          return;
        }
        setStatus(
          level === wanted
            ? {tone: 'good', text: `Volume set to ${level}.`}
            : {
                tone: 'bad',
                text: `The system did not apply the change: asked for ${wanted}, still ${level}.`,
              },
        );
      } catch (error) {
        if (mounted.current) {
          setStatus({
            tone: 'bad',
            text: `No Permission or service error: ${String(error)}`,
          });
        }
      } finally {
        if (mounted.current) {
          setBusy(false);
        }
      }
    },
    [read],
  );

  const unavailable = busy || volume === null;
  const step = (delta: number) => () => {
    if (volume !== null) {
      apply(volume + delta);
    }
  };

  return (
    <View style={styles.screen}>
      <Text style={styles.title}>Volume Doctor</Text>
      <Text style={styles.volume} testID="volume-value">
        {volume === null ? '--' : volume}
      </Text>
      <View style={styles.meterTrack}>
        <View style={[styles.meterFill, {width: `${volume ?? 0}%`}]} />
      </View>
      <Text
        style={[styles.status, styles[status.tone]]}
        testID="volume-status">
        {status.text}
      </Text>
      <View style={styles.actions}>
        <Action label="-10" onPress={step(-10)} testID="down-10" disabled={unavailable} />
        <Action label="-1" onPress={step(-1)} testID="down-1" disabled={unavailable} />
        <Action label="+1" onPress={step(1)} testID="up-1" disabled={unavailable} />
        <Action label="+10" onPress={step(10)} testID="up-10" disabled={unavailable} />
        <Action
          label="Max"
          onPress={() => apply(MAX_VOLUME)}
          testID="max"
          disabled={unavailable}
        />
        <Action label="Refresh" onPress={refresh} testID="refresh" preferred />
      </View>
      <Text style={styles.note}>
        100 is the highest level this stick supports. For more loudness, raise
        the TV or soundbar volume.
      </Text>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10151C',
    paddingHorizontal: 48,
  },
  title: {color: '#FFFFFF', fontSize: 26, fontWeight: '600'},
  volume: {color: '#FFFFFF', fontSize: 92, fontWeight: 'bold', lineHeight: 108},
  meterTrack: {
    width: 600,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#2C3644',
    overflow: 'hidden',
  },
  meterFill: {height: 12, backgroundColor: '#3FB6FF'},
  status: {fontSize: 18, marginTop: 16, textAlign: 'center'},
  info: {color: '#C6D0DC'},
  good: {color: '#6FE3A1'},
  bad: {color: '#FF9A8A'},
  actions: {flexDirection: 'row', marginTop: 24},
  action: {
    minWidth: 92,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginHorizontal: 6,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: '#2C3644',
  },
  actionFocused: {backgroundColor: '#FF6200', transform: [{scale: 1.1}]},
  actionDisabled: {opacity: 0.4},
  actionLabel: {color: '#FFFFFF', fontSize: 20, fontWeight: 'bold'},
  note: {color: '#8C98A8', fontSize: 15, marginTop: 24, textAlign: 'center'},
});
