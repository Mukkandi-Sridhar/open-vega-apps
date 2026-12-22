import * as React from 'react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {StyleSheet, Text, View} from 'react-native';
import {useKeplerBackHandler, useTVEventHandler} from '@amazon-devices/react-native-kepler';
import {KeplerVideoView, VideoPlayer} from '@amazon-devices/react-native-w3cmedia';
import {
  absolute,
  BOOST_LEVELS,
  fetchText,
  list,
  MediaItem,
  requestBoost,
  urlForLevel,
} from '../lib/api';
import {clamp, formatTime, seekStep} from '../lib/format';
import {loadPositions, RepeatMode, savePosition, ScreenMode, Settings, SubSize} from '../lib/store';
import {Cue, cueAt, parseSubtitles} from '../lib/vtt';
import {C, FocusButton} from '../components/ui';

interface Props {
  settings: Settings;
  onSettings: (s: Partial<Settings>) => void;
  item: MediaItem;
  queue: MediaItem[];
  fromStart: boolean;
  onChangeItem: (item: MediaItem) => void;
  onExit: () => void;
}

const SPEEDS = [1, 1.25, 1.5, 2, 0.5, 0.75];
const SCREENS: ScreenMode[] = ['fit', 'fill', 'strech', 'none'];
const SCREEN_LABEL: Record<ScreenMode, string> = {
  fit: 'Fit',
  fill: 'Fill (crop)',
  strech: 'Stretch',
  none: 'Original size',
};
const SUB_SIZES: SubSize[] = ['small', 'medium', 'large'];
const SUB_FONT: Record<SubSize, number> = {small: 30, medium: 40, large: 54};
const SUB_DELAYS = [0, 0.5, 1, 2, -2, -1, -0.5];
const REPEATS: RepeatMode[] = ['off', 'one', 'all'];
const REPEAT_LABEL: Record<RepeatMode, string> = {off: 'Off', one: 'This video', all: 'All videos'};
const SLEEPS = [0, 15, 30, 60, 90, -1]; // minutes; -1 = end of this video
const HIDE_AFTER_MS = 5000;

const nextOf = <T,>(arr: readonly T[], v: T): T => arr[(arr.indexOf(v) + 1) % arr.length];

export const Player = ({settings, onSettings, item, queue, fromStart, onChangeItem, onExit}: Props) => {
  const server = settings.server;
  const backHandler = useKeplerBackHandler();

  // ----- which file is playing (normal or a louder copy) -----
  const [media, setMedia] = useState<MediaItem>(item);
  const initialUrl = urlForLevel(server, item, settings.boost);
  const [source, setSource] = useState<{level: number; url: string; key: number}>(() => ({
    level: initialUrl ? settings.boost : 100,
    url: initialUrl || absolute(server, item.url),
    key: 1,
  }));
  const [pendingLevel, setPendingLevel] = useState<number | null>(
    initialUrl || settings.boost === 100 ? null : settings.boost,
  );
  const [pendingProgress, setPendingProgress] = useState(0);
  const startAtRef = useRef<number | null>(null);

  // ----- player state -----
  const playerRef = useRef<VideoPlayer | null>(null);
  const [player, setPlayer] = useState<VideoPlayer | null>(null);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(item.duration || 0);
  const [buffering, setBuffering] = useState(true);
  const [error, setError] = useState('');

  // ----- UI state -----
  const [overlay, setOverlay] = useState(true);
  const [panel, setPanel] = useState(false);
  const [toast, setToast] = useState('');
  const [seekFocused, setSeekFocused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [subDelay, setSubDelay] = useState(0);
  const [cues, setCues] = useState<Cue[]>([]);
  const [audioTrackCount, setAudioTrackCount] = useState(0);
  const [audioTrack, setAudioTrack] = useState(0);
  const [sleep, setSleep] = useState(0);
  const [sleepAt, setSleepAt] = useState<number | null>(null);
  const lastInput = useRef(Date.now());
  const seekRepeats = useRef(0);
  const seekTarget = useRef<number | null>(null);
  const seekTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const say = useCallback((text: string) => setToast(text), []);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // ----- create / replace the native player whenever the source changes -----
  useEffect(() => {
    let cancelled = false;
    const video = new VideoPlayer();
    playerRef.current = video;
    setBuffering(true);
    setError('');

    const onMeta = () => {
      if (cancelled) return;
      const d = Number(video.duration);
      if (Number.isFinite(d) && d > 0) setDuration(d);
      const at = startAtRef.current;
      if (at !== null && at > 1) {
        try {
          video.currentTime = at;
        } catch {
          // ignore; playback still starts from the beginning
        }
      }
      startAtRef.current = null;
      try {
        const n = video.audioTracks ? video.audioTracks.length : 0;
        setAudioTrackCount(n);
      } catch {
        setAudioTrackCount(0);
      }
    };
    const onPlaying = () => !cancelled && (setPlaying(true), setBuffering(false));
    const onPause = () => !cancelled && setPlaying(false);
    const onWaiting = () => !cancelled && setBuffering(true);
    const onCanPlay = () => !cancelled && setBuffering(false);
    const onError = () => {
      if (cancelled) return;
      setBuffering(false);
      const code = video.error ? ` (code ${video.error.code})` : '';
      setError(`This file couldn’t be played${code}. The format may not be supported by the stick.`);
    };
    const onEnded = () => !cancelled && handleEndedRef.current();

    video.addEventListener('loadedmetadata', onMeta);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('pause', onPause);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('canplay', onCanPlay);
    video.addEventListener('error', onError);
    video.addEventListener('ended', onEnded);

    video
      .initialize()
      .then(() => {
        if (cancelled) return;
        video.autoplay = false;
        video.src = source.url;
        setPlayer(video);
        return video.play();
      })
      .catch((e: unknown) => {
        if (!cancelled) setError(`The player couldn’t start: ${String(e)}`);
      });

    return () => {
      cancelled = true;
      video.removeEventListener('loadedmetadata', onMeta);
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('canplay', onCanPlay);
      video.removeEventListener('error', onError);
      video.removeEventListener('ended', onEnded);
      try {
        video.pause();
      } catch {
        // already stopped
      }
      video.deinitialize().catch(() => {});
      if (playerRef.current === video) playerRef.current = null;
      setPlayer(null);
    };
  }, [source.key, source.url]);

  // ----- resume where you left off -----
  useEffect(() => {
    let alive = true;
    if (fromStart) return;
    loadPositions().then((all) => {
      const p = all[item.file];
      if (!alive || !p || p.t < 10) return;
      const v = playerRef.current;
      if (v && v.readyState >= 1) {
        try {
          v.currentTime = p.t;
        } catch {
          return;
        }
      } else {
        startAtRef.current = p.t;
      }
      say(`Resumed from ${formatTime(p.t)}. Menu → “Play from start” to restart.`);
    });
    return () => {
      alive = false;
    };
    // Only when the video itself changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [item.file]);

  // ----- clock: time, duration, auto-hide, sleep timer, saving progress -----
  const lastSave = useRef(0);
  useEffect(() => {
    const t = setInterval(() => {
      const v = playerRef.current;
      if (!v) return;
      const now = Number(v.currentTime) || 0;
      if (seekTarget.current === null) setTime(now);
      const d = Number(v.duration);
      if (Number.isFinite(d) && d > 0) setDuration(d);
      setPlaying(!v.paused);
      if (!v.paused && !panel && Date.now() - lastInput.current > HIDE_AFTER_MS) setOverlay(false);
      if (Date.now() - lastSave.current > 5000 && now > 0) {
        lastSave.current = Date.now();
        savePosition(item.file, now, Number.isFinite(d) ? d : duration);
      }
      if (sleepAt && Date.now() >= sleepAt) {
        v.pause();
        setSleep(0);
        setSleepAt(null);
        setOverlay(true);
        say('Sleep timer: paused.');
      }
    }, 250);
    return () => clearInterval(t);
  }, [item.file, panel, sleepAt, duration, say]);

  // Save on the way out.
  useEffect(
    () => () => {
      const v = playerRef.current;
      if (v) savePosition(item.file, Number(v.currentTime) || 0, Number(v.duration) || 0);
    },
    [item.file],
  );

  // ----- subtitles -----
  useEffect(() => {
    setCues([]);
    if (!media.subtitle) return;
    let alive = true;
    fetchText(absolute(server, media.subtitle))
      .then((txt) => alive && setCues(parseSubtitles(txt)))
      .catch(() => alive && say('Subtitles couldn’t be loaded.'));
    return () => {
      alive = false;
    };
  }, [media.subtitle, server, say]);

  // ----- volume boost (louder copies made on the computer) -----
  const switchTo = useCallback((level: number, url: string) => {
    const v = playerRef.current;
    startAtRef.current = v ? Number(v.currentTime) || 0 : 0;
    setSource((s) => ({level, url, key: s.key + 1}));
  }, []);

  const chooseBoost = useCallback(
    async (level: number) => {
      onSettings({boost: level});
      if (level === source.level) {
        setPendingLevel(null);
        return;
      }
      const url = urlForLevel(server, media, level);
      if (url) {
        setPendingLevel(null);
        switchTo(level, url);
        say(level === 100 ? 'Normal volume' : `Volume ${level}% — no sync delay`);
        return;
      }
      setPendingLevel(level);
      setPendingProgress(0);
      say(`Making the ${level}% version on the computer … keeps playing meanwhile.`);
      try {
        await requestBoost(server, media.file, level);
      } catch (e) {
        setPendingLevel(null);
        say(`Couldn’t make it louder: ${String((e as Error).message)}`);
      }
    },
    [media, server, source.level, switchTo, onSettings, say],
  );

  // Start the default boost for this video if it isn't ready yet.
  useEffect(() => {
    if (pendingLevel !== null) {
      requestBoost(server, media.file, pendingLevel).catch(() => setPendingLevel(null));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Wait for the louder copy, then switch to it at the same moment.
  useEffect(() => {
    if (pendingLevel === null) return;
    const t = setInterval(async () => {
      try {
        const items = await list(server);
        const fresh = items.find((i) => i.file === media.file);
        if (!fresh) return;
        setMedia(fresh);
        const b = fresh.boosts[String(pendingLevel)];
        if (b?.state === 'done') {
          const url = urlForLevel(server, fresh, pendingLevel);
          if (url) {
            switchTo(pendingLevel, url);
            say(`Now ${pendingLevel}% louder — no sync delay.`);
          }
          setPendingLevel(null);
        } else if (b?.state === 'error') {
          setPendingLevel(null);
          say('The louder copy failed on the computer.');
        } else {
          setPendingProgress(b?.progress || 0);
        }
      } catch {
        // computer briefly unreachable; try again next tick
      }
    }, 2500);
    return () => clearInterval(t);
  }, [pendingLevel, media.file, server, switchTo, say]);

  // ----- playback helpers -----
  const togglePlay = () => {
    const v = playerRef.current;
    if (!v) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
  };

  const seekBy = (delta: number) => {
    const v = playerRef.current;
    if (!v) return;
    const base = seekTarget.current ?? (Number(v.currentTime) || 0);
    const target = clamp(base + delta, 0, Math.max(0, (duration || 0) - 1));
    seekTarget.current = target;
    setTime(target);
    // Collect quick presses, then seek once (smoother on the stick).
    if (seekTimer.current) clearTimeout(seekTimer.current);
    seekTimer.current = setTimeout(() => {
      const p = playerRef.current;
      if (p && seekTarget.current !== null) {
        try {
          p.currentTime = seekTarget.current;
        } catch {
          // ignore
        }
      }
      seekTarget.current = null;
    }, 350);
  };

  const goTo = (offset: number) => {
    const idx = queue.findIndex((q) => q.file === item.file);
    if (idx < 0 || queue.length < 2) return false;
    const next = queue[(idx + offset + queue.length) % queue.length];
    if (offset > 0 && idx + offset >= queue.length && settings.repeat !== 'all') return false;
    if (offset < 0 && idx + offset < 0 && settings.repeat !== 'all') return false;
    onChangeItem(next);
    return true;
  };

  const handleEndedRef = useRef<() => void>(() => {});
  handleEndedRef.current = () => {
    const v = playerRef.current;
    savePosition(item.file, duration, duration);
    if (sleep === -1) {
      setSleep(0);
      onExit();
      return;
    }
    if (settings.repeat === 'one' && v) {
      v.currentTime = 0;
      v.play().catch(() => {});
      return;
    }
    if ((settings.autoNext || settings.repeat === 'all') && goTo(1)) return;
    setOverlay(true);
    say('Finished.');
  };

  const setSpeedChecked = (r: number) => {
    const v = playerRef.current;
    if (!v) return;
    try {
      v.playbackRate = r;
      setSpeed(r);
    } catch {
      say('Speed change isn’t supported on this stick.');
      return;
    }
    if (r === 1) return;
    // The stick may ignore speed changes: check that time really moves faster/slower.
    const t0 = Number(v.currentTime) || 0;
    const w0 = Date.now();
    setTimeout(() => {
      const p = playerRef.current;
      if (!p || p.paused) return;
      const ratio = ((Number(p.currentTime) || 0) - t0) / ((Date.now() - w0) / 1000);
      const works = r > 1 ? ratio > 1.1 : ratio < 0.9;
      if (!works) {
        try {
          p.playbackRate = 1;
        } catch {
          // ignore
        }
        setSpeed(1);
        say('This stick doesn’t support changing speed.');
      }
    }, 3000);
  };

  const cycleAudioTrack = () => {
    const v = playerRef.current;
    if (!v || audioTrackCount < 2) return;
    const next = (audioTrack + 1) % audioTrackCount;
    try {
      // The track list supports [index] access at runtime (a Proxy), not in its types.
      const tracks = v.audioTracks as unknown as {enabled: boolean}[];
      for (let i = 0; i < audioTrackCount; i++) tracks[i].enabled = i === next;
      setAudioTrack(next);
      const t = media.audioTracks?.[next];
      say(`Audio: track ${next + 1}${t?.language ? ` (${t.language})` : ''}`);
    } catch {
      say('Couldn’t switch the audio track.');
    }
  };

  const setSleepTimer = () => {
    const next = nextOf(SLEEPS, sleep);
    setSleep(next);
    setSleepAt(next > 0 ? Date.now() + next * 60000 : null);
    say(next === 0 ? 'Sleep timer off' : next === -1 ? 'Stops at the end of this video' : `Pauses in ${next} min`);
  };

  // ----- remote control -----
  useTVEventHandler((evt) => {
    const type = evt.eventType;
    const down = evt.eventKeyAction === 0;
    const up = evt.eventKeyAction === 1;
    lastInput.current = Date.now();

    if (type === 'playpause' || type === 'play' || type === 'pause') {
      if (up) {
        togglePlay();
        setOverlay(true);
      }
      return;
    }
    if (type === 'menu' || type === 'context_menu') {
      if (up) {
        setPanel((p) => !p);
        setOverlay(true);
      }
      return;
    }
    if (panel) return; // arrows move between settings

    const seekKeys =
      type === 'left' || type === 'right' || type === 'rewind' || type === 'fast_forward';
    if (seekKeys && (!overlay || seekFocused || type === 'rewind' || type === 'fast_forward')) {
      if (down) {
        const sign = type === 'left' || type === 'rewind' ? -1 : 1;
        const step = Math.max(settings.seekSeconds, seekStep(seekRepeats.current));
        seekRepeats.current += 1;
        seekBy(sign * step);
        if (!overlay) setOverlay(true);
      } else if (up) {
        seekRepeats.current = 0;
      }
      return;
    }
    if (type === 'skip_forward' || type === 'skip_backward') {
      if (up) {
        seekBy(type === 'skip_forward' ? 30 : -30);
        setOverlay(true);
      }
      return;
    }
    if (!overlay && up) {
      if (type === 'select') {
        togglePlay();
        setOverlay(true);
      } else if (type === 'up') {
        setOverlay(true);
      } else if (type === 'down') {
        setPanel(true);
        setOverlay(true);
      }
    }
  });

  useEffect(() => {
    const sub = backHandler.addEventListener('hardwareBackPress', () => {
      if (panel) {
        setPanel(false);
        return true;
      }
      if (overlay && playing) {
        setOverlay(false);
        return true;
      }
      onExit();
      return true;
    });
    return () => sub.remove();
  }, [backHandler, panel, overlay, playing, onExit]);

  // ----- render -----
  const shownTime = time;
  const pct = duration > 0 ? clamp(shownTime / duration, 0, 1) : 0;
  const subtitle = settings.subtitles ? cueAt(cues, shownTime - subDelay) : '';
  const idx = queue.findIndex((q) => q.file === item.file);
  const hasNext = queue.length > 1 && (idx < queue.length - 1 || settings.repeat === 'all');
  const hasPrev = queue.length > 1 && (idx > 0 || settings.repeat === 'all');

  return (
    <View style={st.root}>
      {player ? (
        <KeplerVideoView
          key={source.key}
          videoPlayer={player}
          showControls={false}
          scalingmode={settings.screen}
          style={st.video}
        />
      ) : null}

      {media.kind === 'audio' ? (
        <View style={st.music}>
          <Text style={st.musicIcon}>♪</Text>
          <Text style={st.musicTitle} numberOfLines={2}>
            {media.name}
          </Text>
        </View>
      ) : null}

      {subtitle ? (
        <View style={[st.subWrap, overlay && st.subWrapRaised]} pointerEvents="none">
          <Text style={[st.subText, {fontSize: SUB_FONT[settings.subSize]}]}>{subtitle}</Text>
        </View>
      ) : null}

      {buffering && !error ? (
        <View style={st.center} pointerEvents="none">
          <Text style={st.loading}>Loading …</Text>
        </View>
      ) : null}

      {error ? (
        <View style={st.errorBox}>
          <Text style={st.errorText}>{error}</Text>
          <View style={st.row}>
            {source.level !== 100 ? (
              <FocusButton
                preferred
                label="Try normal volume"
                onPress={() => chooseBoost(100)}
                style={st.ctrl}
              />
            ) : null}
            <FocusButton preferred={source.level === 100} label="Back to list" onPress={onExit} style={st.ctrl} />
          </View>
        </View>
      ) : null}

      {overlay && !error ? (
        <View style={st.overlay}>
          <View style={st.top}>
            <Text style={st.title} numberOfLines={1}>
              {media.name}
            </Text>
            <Text style={st.badges}>
              {[
                source.level !== 100 ? `🔊 ${source.level}%` : '',
                pendingLevel ? `making ${pendingLevel}% … ${Math.round(pendingProgress * 100)}%` : '',
                speed !== 1 ? `${speed}×` : '',
                sleep > 0 && sleepAt ? `sleep ${Math.max(1, Math.round((sleepAt - Date.now()) / 60000))} min` : '',
                sleep === -1 ? 'sleep at end' : '',
              ]
                .filter(Boolean)
                .join('   ')}
            </Text>
          </View>

          <View style={st.bottom}>
            <FocusButton
              style={[st.seek, seekFocused && st.seekFocused]}
              onFocus={() => setSeekFocused(true)}
              onBlur={() => setSeekFocused(false)}
              onPress={togglePlay}>
              <View style={st.seekInner}>
                <Text style={st.time}>{formatTime(shownTime)}</Text>
                <View style={st.track}>
                  <View style={[st.fill, {width: `${pct * 100}%`}]} />
                  <View style={[st.knob, {left: `${pct * 100}%`}]} />
                </View>
                <Text style={st.time}>-{formatTime(Math.max(0, duration - shownTime))}</Text>
              </View>
            </FocusButton>

            <View style={st.row}>
              <FocusButton label="⏮" disabled={!hasPrev} onPress={() => goTo(-1)} style={st.ctrl} />
              <FocusButton label="−10" onPress={() => seekBy(-10)} style={st.ctrl} />
              <FocusButton
                preferred
                label={playing ? '❚❚  Pause' : '▶  Play'}
                onPress={togglePlay}
                style={[st.ctrl, st.ctrlMain]}
              />
              <FocusButton label="+10" onPress={() => seekBy(10)} style={st.ctrl} />
              <FocusButton label="⏭" disabled={!hasNext} onPress={() => goTo(1)} style={st.ctrl} />
              <FocusButton
                label={`🔊 ${pendingLevel ?? source.level}%`}
                onPress={() => chooseBoost(nextOf(BOOST_LEVELS, (pendingLevel ?? source.level) as (typeof BOOST_LEVELS)[number]))}
                style={st.ctrl}
              />
              <FocusButton
                label={`CC ${cues.length ? (settings.subtitles ? 'On' : 'Off') : '—'}`}
                disabled={!cues.length}
                onPress={() => onSettings({subtitles: !settings.subtitles})}
                style={st.ctrl}
              />
              <FocusButton label="⚙ More" onPress={() => setPanel(true)} style={st.ctrl} />
            </View>
            <Text style={st.hint}>
              {seekFocused
                ? '◀ ▶ seek (hold to go faster)   OK play/pause'
                : 'Press ↑ to the bar, then ◀ ▶ to seek   ☰ settings   Back hides controls'}
            </Text>
          </View>
        </View>
      ) : null}

      {panel ? (
        <View style={st.panel}>
          <Text style={st.panelTitle}>Settings</Text>
          <Row
            preferred
            label="Volume boost"
            value={`${pendingLevel ?? source.level}%${pendingLevel ? ' (making…)' : ''}`}
            onPress={() => chooseBoost(nextOf(BOOST_LEVELS, (pendingLevel ?? source.level) as (typeof BOOST_LEVELS)[number]))}
          />
          <Row
            label="Screen"
            value={SCREEN_LABEL[settings.screen]}
            onPress={() => onSettings({screen: nextOf(SCREENS, settings.screen)})}
          />
          <Row
            label="Subtitles"
            value={cues.length ? (settings.subtitles ? 'On' : 'Off') : 'None for this video'}
            onPress={() => onSettings({subtitles: !settings.subtitles})}
          />
          <Row
            label="Subtitle size"
            value={settings.subSize[0].toUpperCase() + settings.subSize.slice(1)}
            onPress={() => onSettings({subSize: nextOf(SUB_SIZES, settings.subSize)})}
          />
          <Row
            label="Subtitle timing"
            value={subDelay === 0 ? 'In sync' : `${subDelay > 0 ? 'later' : 'earlier'} ${Math.abs(subDelay)} s`}
            onPress={() => setSubDelay(nextOf(SUB_DELAYS, subDelay))}
          />
          {audioTrackCount > 1 ? (
            <Row
              label="Audio track"
              value={`${audioTrack + 1} of ${audioTrackCount}${media.audioTracks?.[audioTrack]?.language ? ` (${media.audioTracks[audioTrack].language})` : ''}`}
              onPress={cycleAudioTrack}
            />
          ) : null}
          <Row label="Speed" value={`${speed}×`} onPress={() => setSpeedChecked(nextOf(SPEEDS, speed))} />
          <Row
            label="Repeat"
            value={REPEAT_LABEL[settings.repeat]}
            onPress={() => onSettings({repeat: nextOf(REPEATS, settings.repeat)})}
          />
          <Row
            label="Play next automatically"
            value={settings.autoNext ? 'On' : 'Off'}
            onPress={() => onSettings({autoNext: !settings.autoNext})}
          />
          <Row
            label="Sleep timer"
            value={sleep === 0 ? 'Off' : sleep === -1 ? 'End of video' : `${sleep} min`}
            onPress={setSleepTimer}
          />
          <Row label="Close" value="" onPress={() => setPanel(false)} />
        </View>
      ) : null}

      {toast ? (
        <View style={st.toast} pointerEvents="none">
          <Text style={st.toastText}>{toast}</Text>
        </View>
      ) : null}
    </View>
  );
};

const Row = ({
  label,
  value,
  onPress,
  preferred,
}: {
  label: string;
  value: string;
  onPress: () => void;
  preferred?: boolean;
}) => (
  <FocusButton preferred={preferred} onPress={onPress} style={st.panelRow}>
    <View style={st.panelRowInner}>
      <Text style={st.panelLabel}>{label}</Text>
      <Text style={st.panelValue}>{value}</Text>
    </View>
  </FocusButton>
);

const st = StyleSheet.create({
  root: {flex: 1, backgroundColor: '#000'},
  video: {position: 'absolute', left: 0, top: 0, right: 0, bottom: 0},
  music: {position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: C.bg},
  musicIcon: {color: C.accent, fontSize: 180},
  musicTitle: {color: C.text, fontSize: 44, fontWeight: '700', marginTop: 20, maxWidth: 1400, textAlign: 'center'},
  center: {position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center'},
  loading: {color: '#fff', fontSize: 32, backgroundColor: '#00000099', paddingHorizontal: 28, paddingVertical: 14, borderRadius: 12},
  subWrap: {position: 'absolute', left: 120, right: 120, bottom: 70, alignItems: 'center'},
  subWrapRaised: {bottom: 300},
  subText: {
    color: '#fff',
    textAlign: 'center',
    fontWeight: '600',
    backgroundColor: '#000000a0',
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderRadius: 8,
    textShadowColor: '#000',
    textShadowRadius: 6,
  },
  overlay: {position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, justifyContent: 'space-between'},
  top: {paddingHorizontal: 60, paddingTop: 36, paddingBottom: 30, backgroundColor: '#000000a8'},
  title: {color: '#fff', fontSize: 36, fontWeight: '700'},
  badges: {color: C.accent, fontSize: 24, marginTop: 6},
  bottom: {paddingHorizontal: 60, paddingBottom: 30, paddingTop: 24, backgroundColor: '#000000c0', gap: 18},
  seek: {paddingVertical: 10, paddingHorizontal: 16, backgroundColor: 'transparent'},
  seekFocused: {backgroundColor: '#ffffff14'},
  seekInner: {flexDirection: 'row', alignItems: 'center', gap: 20},
  time: {color: '#fff', fontSize: 26, width: 140, textAlign: 'center'},
  track: {flex: 1, height: 10, borderRadius: 5, backgroundColor: '#ffffff40', justifyContent: 'center'},
  fill: {position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: C.accent, borderRadius: 5},
  knob: {position: 'absolute', width: 26, height: 26, marginLeft: -13, borderRadius: 13, backgroundColor: '#fff'},
  row: {flexDirection: 'row', gap: 14, justifyContent: 'center', flexWrap: 'wrap'},
  ctrl: {minWidth: 120, alignItems: 'center', paddingHorizontal: 18},
  ctrlMain: {minWidth: 220},
  hint: {color: '#c6ccd3', fontSize: 20, textAlign: 'center'},
  panel: {position: 'absolute', right: 0, top: 0, bottom: 0, width: 680, backgroundColor: '#12161ce8', padding: 36, gap: 10},
  panelTitle: {color: C.text, fontSize: 34, fontWeight: '700', marginBottom: 8},
  panelRow: {paddingVertical: 12},
  panelRowInner: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center'},
  panelLabel: {color: C.text, fontSize: 24},
  panelValue: {color: C.accent, fontSize: 24, fontWeight: '600'},
  errorBox: {position: 'absolute', left: 200, right: 200, top: 300, backgroundColor: C.panel, borderRadius: 16, padding: 40, gap: 24},
  errorText: {color: C.text, fontSize: 30, textAlign: 'center', lineHeight: 42},
  toast: {position: 'absolute', top: 150, alignSelf: 'center', backgroundColor: '#000000d0', borderRadius: 12, paddingHorizontal: 26, paddingVertical: 14, borderWidth: 1, borderColor: C.line},
  toastText: {color: '#fff', fontSize: 26},
});
