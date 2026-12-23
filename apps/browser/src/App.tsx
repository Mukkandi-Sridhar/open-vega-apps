import {CookieManager, WebView} from '@amazon-devices/webview';
import * as React from 'react';
import {useCallback, useEffect, useRef, useState} from 'react';
import {
  Animated,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  TVFocusGuideView,
  useHideSplashScreenCallback,
  useKeplerBackHandler,
  usePreventHideSplashScreen,
  useTVEventHandler,
} from '@amazon-devices/react-native-kepler';
import {TouchEvent} from '@amazon-devices/webview/dist/types/WebViewTypes';
import type {
  ShouldStartLoadRequest,
  WebViewErrorEvent,
  WebViewMessageEvent,
  WebViewMethods,
  WebViewNavigationEvent,
} from '@amazon-devices/webview/dist/types/WebViewTypes';
import {isBlocked} from './lib/blocklist';
import {
  Direction,
  HOLD_DELAY_MS,
  Point,
  Rect,
  TAP_STEP,
  glide,
  glideFrame,
  hitTest,
} from './lib/cursor';

const TOOLBAR_HEIGHT = 44;

type ToolId =
  | 'back'
  | 'forward'
  | 'reload'
  | 'home'
  | 'history'
  | 'tabs'
  | 'search'
  | 'menu';

interface ToolButtonProps {
  id: ToolId;
  label: string;
  hovered: boolean;
  onPress: () => void;
  onRect: (id: ToolId, rect: Rect) => void;
  wide?: boolean;
  testID?: string;
  children?: React.ReactNode;
}

// Toolbar button clicked with the mouse pointer (it is not a D-pad focus
// target, so the pointer keeps the remote).
const ToolButton = ({
  id,
  label,
  hovered,
  onPress,
  onRect,
  wide,
  testID,
  children,
}: ToolButtonProps) => (
  <Pressable
    focusable={false}
    onPress={onPress}
    onLayout={(event) => onRect(id, event.nativeEvent.layout)}
    style={[styles.tool, wide && styles.toolWide, hovered && styles.toolHover]}
    testID={testID ?? `tool-${id}`}>
    {children ?? <Text style={styles.toolText}>{label}</Text>}
  </Pressable>
);
import {
  DESKTOP_USER_AGENT,
  EDITABLE_CHECK_SCRIPT,
  EDITABLE_PREFIX,
  BOOST_MAX,
  BOOST_MIN,
  BOOST_PREFIX,
  boostScript,
  stepBoost,
  CLICK_PREFIX,
  clickScript,
  fillTextScript,
  HIDE_ADS_SCRIPT,
  AD_GUARD_SCRIPT,
  POPUP_BLOCK_SCRIPT,
  RELOAD_SCRIPT,
  smoothScrollScript,
  ZOOM_LEVELS,
  darkScript,
  zoomScript,
} from './lib/inject';
import {
  Entry,
  Settings,
  addHistory,
  clearHistory,
  loadBookmarks,
  loadHistory,
  loadSettings,
  loadTabs,
  saveTabs,
  MAX_TABS,
  TabState,
  saveSettings,
  toggleBookmark,
} from './lib/store';
import {
  HOME_URL,
  QUICK_SITES,
  displayUrl,
  hostOf,
  samePage,
  sameSite,
  toUrl,
} from './lib/url';

type Panel =
  | 'closed'
  | 'main'
  | 'bookmarks'
  | 'history'
  | 'sites'
  | 'typing'
  | 'tabs';

interface ItemProps {
  label: string;
  onPress: () => void;
  testID?: string;
  preferred?: boolean;
  disabled?: boolean;
}

const Item = ({label, onPress, testID, preferred, disabled}: ItemProps) => {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      style={[
        styles.item,
        focused && styles.itemFocused,
        disabled && styles.itemDisabled,
      ]}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      hasTVPreferredFocus={preferred}
      disabled={disabled}
      testID={testID}>
      <Text style={styles.itemText} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
};

export const App = () => {
  usePreventHideSplashScreen();
  const hideSplashScreen = useHideSplashScreenCallback();
  const backHandler = useKeplerBackHandler();
  const webRef = useRef<WebViewMethods | null>(null);

  const [source, setSource] = useState(HOME_URL);
  const [pageUrl, setPageUrl] = useState(HOME_URL);
  const [loading, setLoading] = useState(true);
  const [canGoBack, setCanGoBack] = useState(false);
  const [canGoForward, setCanGoForward] = useState(false);
  const [panel, setPanel] = useState<Panel>('closed');
  const [address, setAddress] = useState('');
  const [privateMode, setPrivateMode] = useState(false);
  const [desktopMode, setDesktopMode] = useState(false);
  const [webKey, setWebKey] = useState(0);
  const [blocked, setBlocked] = useState(0);
  const [bookmarks, setBookmarks] = useState<Entry[]>([]);
  const [history, setHistory] = useState<Entry[]>([]);
  const [notice, setNotice] = useState('');
  // The mouse pointer is always on; typing uses its own box instead.
  const cursorOn = true;
  const [typingText, setTypingText] = useState('');
  // 'address' = the toolbar search box, 'page' = a text box on the website.
  const [typingMode, setTypingMode] = useState<'address' | 'page'>('page');
  const [hovered, setHovered] = useState<ToolId | null>(null);
  const toolRects = useRef<Record<string, Rect>>({});
  const webSizeRef = useRef({width: 0, height: 0});
  const hoveredRef = useRef<ToolId | null>(null);
  const errorRetried = useRef(false);
  const [popupGuard, setPopupGuard] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [zoom, setZoom] = useState(1);
  // Safe booster: per video only. Not saved; resets on every new page.
  const [boost, setBoost] = useState(1);
  // 'anyway' = louder for music/talk; sound may lag ~0.4 s (no sync guard).
  const [boostAnyway, setBoostAnyway] = useState(false);
  const [dark, setDark] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const loadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearLoadTimer = () => {
    if (loadTimer.current) {
      clearTimeout(loadTimer.current);
      loadTimer.current = null;
    }
  };
  useEffect(() => clearLoadTimer, []);

  // Refs let the remote-key handler see current values.
  const areaRef = useRef({width: 0, height: 0});
  const liveRef = useRef({
    panel: 'closed' as Panel,
    cursorOn: true,
    fullscreen: false,
  });
  // The pointer is drawn with Animated values so moving it never
  // re-renders the page: that is what keeps it smooth on the stick.
  const cursorRef = useRef<Point>({x: 40, y: 40});
  const cursorAnim = useRef(new Animated.ValueXY({x: 40, y: 40})).current;
  // The pointer fades out after a few seconds without a key press.
  const cursorOpacity = useRef(new Animated.Value(1)).current;
  const cursorHidden = useRef(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Scroll mode (Play/Pause): the D-pad scrolls the page instead.
  const [scrollMode, setScrollMode] = useState(false);
  const scrollModeRef = useRef(false);
  const scrollTimers = useRef(new Map<Direction, ReturnType<typeof setInterval>>());
  const [tabState, setTabState] = useState<TabState>({
    tabs: [{id: 1, url: HOME_URL}],
    active: 1,
    previous: null,
  });
  const pressAnim = useRef(new Animated.Value(1)).current;
  const heldRef = useRef(new Map<Direction, number>());
  const frameRef = useRef<number | null>(null);
  const lastFrameRef = useRef(0);
  const scrollDebt = useRef({x: 0, y: 0});
  // Last time the user clicked, typed or chose a page; see onShouldStart.
  const lastUserAction = useRef(Date.now());
  // True while a page the user asked for is still loading, so its own
  // redirects (login pages, link shorteners) are allowed.
  const userNavigation = useRef(true);
  // Address of the page currently loading or shown (not its images etc.).
  const mainUrlRef = useRef(HOME_URL);
  const lastBackPress = useRef(0);

  const markUserAction = () => {
    lastUserAction.current = Date.now();
    userNavigation.current = true;
  };

  const toolbarShown = () => !liveRef.current.fullscreen;

  const setCursor = (point: Point) => {
    cursorRef.current = point;
    cursorAnim.setValue(point);
    // Highlight the toolbar button under the pointer (re-render only when
    // it changes, so moving stays smooth).
    const over =
      toolbarShown() && point.y < TOOLBAR_HEIGHT
        ? (hitTest(toolRects.current, point) as ToolId | null)
        : null;
    if (over !== hoveredRef.current) {
      hoveredRef.current = over;
      setHovered(over);
    }
  };

  const onToolRect = (id: ToolId, rect: Rect) => {
    toolRects.current[id] = rect;
  };

  const HIDE_AFTER_MS = 4000;

  // Shows the pointer and restarts the hide timer. Returns true if it was
  // hidden, so the first press after a pause only brings it back.
  const wakeCursor = (): boolean => {
    const wasHidden = cursorHidden.current;
    if (wasHidden) {
      cursorHidden.current = false;
      Animated.timing(cursorOpacity, {toValue: 1, duration: 120, useNativeDriver: true}).start();
    }
    if (hideTimer.current) {
      clearTimeout(hideTimer.current);
    }
    hideTimer.current = setTimeout(() => {
      cursorHidden.current = true;
      Animated.timing(cursorOpacity, {toValue: 0, duration: 300, useNativeDriver: true}).start();
    }, HIDE_AFTER_MS);
    return wasHidden;
  };
  useEffect(() => {
    wakeCursor();
    return () => {
      if (hideTimer.current) {
        clearTimeout(hideTimer.current);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    loadBookmarks().then(setBookmarks);
    loadHistory().then(setHistory);
    loadSettings().then((settings) => {
      setDesktopMode(settings.desktopMode);
      setFullscreen(settings.fullscreen);
      setZoom(settings.zoom);
      setDark(settings.dark);
      setPopupGuard(settings.popupGuard);
    });
  }, []);

  const persist = (patch: Partial<Settings>) =>
    saveSettings({
      desktopMode,
      cursor: cursorOn,
      fullscreen,
      zoom,
      dark,
      popupGuard,
      ...patch,
    });

  const togglePopupGuard = () => {
    const next = !popupGuard;
    setPopupGuard(next);
    persist({popupGuard: next});
    // The pop-up blocker runs before page scripts, so reload to apply it.
    setWebKey((key) => key + 1);
    setNotice(
      next ? 'Pop-ups and redirects blocked' : 'Pop-ups and redirects allowed',
    );
  };

  const cycleZoom = () => {
    const index = ZOOM_LEVELS.indexOf(zoom);
    const next = ZOOM_LEVELS[(index + 1) % ZOOM_LEVELS.length];
    setZoom(next);
    persist({zoom: next});
    webRef.current?.injectJavaScript(zoomScript(next));
    setNotice(`Zoom ${Math.round(next * 100)}%`);
  };

  const toggleDark = () => {
    const next = !dark;
    setDark(next);
    persist({dark: next});
    webRef.current?.injectJavaScript(darkScript(next));
    setNotice(next ? 'Dark websites on' : 'Dark websites off');
  };

  const toggleFullscreen = () => {
    const next = !fullscreen;
    setFullscreen(next);
    persist({fullscreen: next});
    setNotice(next ? 'Full screen: Menu shows options' : 'Full screen off');
  };

  useEffect(() => {
    if (!notice) {
      return;
    }
    const timer = setTimeout(() => setNotice(''), 2500);
    return () => clearTimeout(timer);
  }, [notice]);

  const openPanel = useCallback(() => {
    stopGlide();
    setAddress('');
    setPanel('main');
     
  }, []);

  // Opens a page in the same web view (a new web view per page used too
  // much of the stick's memory).
  const navigate = useCallback(
    (input: string) => {
      const url = toUrl(input);
      markUserAction();
      mainUrlRef.current = url;
      setLoadError(null);
      setPanel('closed');
      setPageUrl(url);
      if (url === source) {
        webRef.current?.injectJavaScript(
          `window.location.href = ${JSON.stringify(url)}; true;`,
        );
      } else {
        setSource(url);
      }
    },
    [source],
  );

  // Rebuilds the web view: only for Retry, after the page engine failed.
  const reopen = (url: string) => {
    markUserAction();
    mainUrlRef.current = url;
    setLoadError(null);
    setSource(url);
    setWebKey((key) => key + 1);
  };

  liveRef.current = {panel, cursorOn, fullscreen};

  // --- Tabs -------------------------------------------------------------
  const updateTabs = (next: TabState) => {
    setTabState(next);
    if (!privateMode) {
      saveTabs(next);
    }
  };

  // Restore saved tabs once, opening the last active one.
  const tabsLoaded = useRef(false);
  useEffect(() => {
    loadTabs(HOME_URL).then((saved) => {
      tabsLoaded.current = true;
      setTabState(saved);
      const open = saved.tabs.find((t) => t.id === saved.active);
      if (open && open.url !== HOME_URL) {
        navigate(open.url);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The open tab follows the page you are on.
  useEffect(() => {
    if (!tabsLoaded.current) {
      return;
    }
    setTabState((current) => {
      const open = current.tabs.find((t) => t.id === current.active);
      if (!open || open.url === pageUrl) {
        return current;
      }
      const next = {
        ...current,
        tabs: current.tabs.map((t) =>
          t.id === current.active ? {...t, url: pageUrl} : t,
        ),
      };
      if (!privateMode) {
        saveTabs(next);
      }
      return next;
    });
  }, [pageUrl, privateMode]);

  const switchTab = (id: number) => {
    if (id === tabState.active) {
      setPanel('closed');
      return;
    }
    const target = tabState.tabs.find((t) => t.id === id);
    if (!target) {
      return;
    }
    updateTabs({...tabState, active: id, previous: tabState.active});
    navigate(target.url);
  };

  const newTab = () => {
    if (tabState.tabs.length >= MAX_TABS) {
      setNotice(`Up to ${MAX_TABS} tabs: close one first`);
      return;
    }
    const id = Math.max(...tabState.tabs.map((t) => t.id)) + 1;
    updateTabs({
      tabs: [...tabState.tabs, {id, url: HOME_URL}],
      active: id,
      previous: tabState.active,
    });
    navigate(HOME_URL);
  };

  const previousTab = () => {
    const prev = tabState.previous;
    if (prev === null || !tabState.tabs.some((t) => t.id === prev)) {
      setNotice('No previous tab');
      return;
    }
    switchTab(prev);
  };

  const closeTab = () => {
    if (tabState.tabs.length <= 1) {
      updateTabs({tabs: [{id: tabState.active, url: HOME_URL}], active: tabState.active, previous: null});
      navigate(HOME_URL);
      return;
    }
    const remaining = tabState.tabs.filter((t) => t.id !== tabState.active);
    const prev = tabState.previous;
    const nextActive =
      prev !== null && remaining.some((t) => t.id === prev)
        ? prev
        : remaining[remaining.length - 1].id;
    updateTabs({tabs: remaining, active: nextActive, previous: null});
    const target = remaining.find((t) => t.id === nextActive);
    navigate(target ? target.url : HOME_URL);
  };

  const openAddressBox = () => {
    stopGlide();
    setTypingMode('address');
    setTypingText(pageUrl === HOME_URL ? '' : pageUrl);
    setPanel('typing');
  };

  const toolAction = (id: ToolId) => {
    markUserAction();
    switch (id) {
      case 'back':
        webRef.current?.goBack();
        break;
      case 'forward':
        webRef.current?.goForward();
        break;
      case 'reload':
        webRef.current?.injectJavaScript(RELOAD_SCRIPT);
        break;
      case 'tabs':
        stopGlide();
        setPanel('tabs');
        break;
      case 'history':
        stopGlide();
        setPanel('history');
        break;
      case 'home':
        navigate(HOME_URL);
        break;
      case 'search':
        openAddressBox();
        break;
      case 'menu':
        openPanel();
        break;
    }
  };

  const applyScroll = (x: number, y: number) => {
    // Collect fractional scroll and send whole pixels, a few times a frame.
    scrollDebt.current.x += x;
    scrollDebt.current.y += y;
    const sx = Math.trunc(scrollDebt.current.x);
    const sy = Math.trunc(scrollDebt.current.y);
    if (sx || sy) {
      scrollDebt.current = {
        x: scrollDebt.current.x - sx,
        y: scrollDebt.current.y - sy,
      };
      webRef.current?.scrollBy(sx, sy);
    }
  };

  // Pointer position inside the page, in the page's own pixels.
  const pagePoint = () => {
    const toolbarTop = toolbarShown() ? TOOLBAR_HEIGHT : 0;
    let scale = 1;
    try {
      const viewport = webRef.current?.getVisualViewportInfo();
      if (viewport && viewport.width > 0 && webSizeRef.current.width > 0) {
        scale = viewport.width / webSizeRef.current.width;
      }
    } catch {
      scale = 1;
    }
    return {
      x: cursorRef.current.x * scale,
      y: Math.max(0, cursorRef.current.y - toolbarTop) * scale,
      scale,
    };
  };

  // Smooth scroll of the panel under the pointer, or the whole page.
  const smoothScroll = (dx: number, dy: number) => {
    const p = pagePoint();
    webRef.current?.injectJavaScript(
      smoothScrollScript(p.x, p.y, dx * p.scale, dy * p.scale),
    );
  };

  const stopGlide = () => {
    heldRef.current.clear();
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  };
  useEffect(() => stopGlide, []);

  // Runs every frame while a direction is held.
  const glideLoop = (time: number) => {
    const now = Date.now();
    const frameMs = lastFrameRef.current ? time - lastFrameRef.current : 16;
    lastFrameRef.current = time;
    const held = [...heldRef.current.entries()].filter(
      ([, since]) => now - since >= HOLD_DELAY_MS,
    );
    // Safety: a lost key-release must never leave the pointer drifting.
    for (const [dir, since] of heldRef.current) {
      if (now - since > 10000) {
        heldRef.current.delete(dir);
      }
    }
    if (held.length > 0) {
      const longest = Math.max(...held.map(([, since]) => now - since));
      const result = glideFrame(
        cursorRef.current,
        held.map(([dir]) => dir),
        frameMs,
        longest,
        areaRef.current,
        {top: toolbarShown() ? TOOLBAR_HEIGHT : 0, bottom: areaRef.current.height},
      );
      setCursor(result.pos);
      applyScroll(result.scroll.x, result.scroll.y);
    }
    if (heldRef.current.size > 0) {
      frameRef.current = requestAnimationFrame(glideLoop);
    } else {
      frameRef.current = null;
    }
  };

  const pressDirection = (direction: Direction) => {
    if (heldRef.current.has(direction)) {
      return; // key repeat: the glide loop already handles it
    }
    heldRef.current.set(direction, Date.now());
    // A quick tap nudges the pointer a small, precise step.
    const nudge = glide(cursorRef.current, [direction], TAP_STEP, areaRef.current);
    setCursor(nudge.pos);
    if (nudge.scroll.x || nudge.scroll.y) {
      // Tapping against an edge scrolls a short, smooth step.
      smoothScroll(Math.sign(nudge.scroll.x) * 140, Math.sign(nudge.scroll.y) * 140);
    }
    if (frameRef.current === null) {
      lastFrameRef.current = 0;
      frameRef.current = requestAnimationFrame(glideLoop);
    }
  };

  // Plain touch at the pointer: used when no clickable item was found.
  const touchAtPointer = () => {
    const web = webRef.current;
    if (!web) {
      return;
    }
    const p = pagePoint();
    const point = {clientX: p.x, clientY: p.y};
    web.dispatchTouchEvent(new TouchEvent('touchstart', {touches: [point]}));
    setTimeout(() => {
      webRef.current?.dispatchTouchEvent(
        new TouchEvent('touchend', {touches: [point]}),
      );
    }, 40);
    setTimeout(
      () => webRef.current?.injectJavaScript(EDITABLE_CHECK_SCRIPT),
      350,
    );
  };

  // OK on the remote: clicks what the pointer is on.
  const tap = () => {
    if (wakeCursor()) {
      return; // pointer was hidden: this press only shows it again
    }
    markUserAction();
    // Small "click" squeeze so the user sees the press.
    Animated.sequence([
      Animated.timing(pressAnim, {toValue: 0.8, duration: 60, useNativeDriver: true}),
      Animated.timing(pressAnim, {toValue: 1, duration: 110, useNativeDriver: true}),
    ]).start();
    const {x, y} = cursorRef.current;
    const toolbarTop = toolbarShown() ? TOOLBAR_HEIGHT : 0;
    // Clicks on the toolbar go to its buttons, like a real mouse.
    if (y < toolbarTop) {
      const id = hitTest(toolRects.current, {x, y}) as ToolId | null;
      if (id) {
        toolAction(id);
      }
      return;
    }
    // Snap-to-click inside the page; it answers 'miss' if nothing
    // clickable is near, and then a plain touch is sent instead.
    const p = pagePoint();
    webRef.current?.injectJavaScript(clickScript(p.x, p.y));
  };

  const onMessage = (event: WebViewMessageEvent) => {
    const data = event.nativeEvent.data || '';
    if (data === `${CLICK_PREFIX}miss`) {
      touchAtPointer();
      return;
    }
    if (data.startsWith(BOOST_PREFIX)) {
      let info: {type?: string; delayMs?: number; modes?: string} = {};
      try {
        info = JSON.parse(data.slice(BOOST_PREFIX.length));
      } catch {
        info = {type: 'error'};
      }
      console.info(`[Boost] ${data.slice(BOOST_PREFIX.length)}`);
      if (info.type === 'ok') {
        setNotice(
          boostAnyway
            ? `Louder now (boost anyway). Sound delay about ${info.delayMs ?? '?'} ms`
            : `Louder now. Sound delay about ${info.delayMs ?? '?'} ms. Set 100% for perfect sync`,
        );
      } else if (info.type === 'drift') {
        // The stick's audio started lagging: back to normal, in-sync sound.
        setBoost(1);
        webRef.current?.injectJavaScript(RELOAD_SCRIPT);
        setNotice(
          `Sound started lagging (${info.delayMs ?? '?'} ms), so the boost was turned off to keep sync`,
        );
      } else if (info.type === 'silent' || info.type === 'unsupported' || info.type === 'error') {
        // Sound does not pass through the booster here: undo it fully.
        setBoost(1);
        webRef.current?.injectJavaScript(RELOAD_SCRIPT);
        setNotice("This site's sound can't be boosted. Back to normal sound.");
      }
      return;
    }
    if (data.startsWith(CLICK_PREFIX)) {
      return;
    }
    if (data.startsWith(EDITABLE_PREFIX)) {
      // A text box was clicked: open the typing box, pointer stays on.
      stopGlide();
      setTypingMode('page');
      setTypingText(data.slice(EDITABLE_PREFIX.length));
      setPanel('typing');
    }
  };

  const finishTyping = (submit: boolean) => {
    markUserAction();
    if (typingMode === 'address') {
      // Toolbar search box: a website opens directly, anything else is
      // searched on Brave Search.
      navigate(typingText);
      return;
    }
    webRef.current?.injectJavaScript(fillTextScript(typingText, submit));
    setPanel('closed');
  };

  const SCROLL_STEP = 260;
  const scrollFor = (direction: Direction) => {
    const dx = direction === 'left' ? -SCROLL_STEP : direction === 'right' ? SCROLL_STEP : 0;
    const dy = direction === 'up' ? -SCROLL_STEP : direction === 'down' ? SCROLL_STEP : 0;
    smoothScroll(dx, dy);
  };
  const stopScrollHold = (direction: Direction) => {
    const timer = scrollTimers.current.get(direction);
    if (timer) {
      clearInterval(timer);
      scrollTimers.current.delete(direction);
    }
  };
  const stopAllScrollHolds = () => {
    for (const timer of scrollTimers.current.values()) {
      clearInterval(timer);
    }
    scrollTimers.current.clear();
  };
  useEffect(() => stopAllScrollHolds, []);
  // In scroll mode a press scrolls once; holding keeps scrolling smoothly.
  const startScrollHold = (direction: Direction) => {
    if (scrollTimers.current.has(direction)) {
      return;
    }
    scrollFor(direction);
    const started = Date.now();
    scrollTimers.current.set(
      direction,
      setInterval(() => {
        // Safety: stop if the key release was missed.
        if (Date.now() - started > 15000) {
          stopScrollHold(direction);
          return;
        }
        scrollFor(direction);
      }, 180),
    );
  };
  const toggleScrollMode = () => {
    const next = !scrollModeRef.current;
    scrollModeRef.current = next;
    setScrollMode(next);
    stopGlide();
    stopAllScrollHolds();
    setNotice(
      next
        ? 'Scroll mode: D-pad scrolls the page. Play/Pause = pointer'
        : 'Pointer mode: D-pad moves the pointer',
    );
  };

  useTVEventHandler((event) => {
    const type = event.eventType;
    const released = event.eventKeyAction === 1;
    const {panel: currentPanel, cursorOn: cursorActive} = liveRef.current;
    // Any key (except OK, which handles this itself) shows the pointer.
    if (!released && type !== 'select') {
      wakeCursor();
    }
    // Menu button opens or closes the panel.
    if ((type === 'menu' || type === 'context_menu') && !released) {
      return;
    }
    if (type === 'menu' || type === 'context_menu') {
      stopGlide();
      setPanel((current) => (current === 'closed' ? 'main' : 'closed'));
      setAddress('');
      return;
    }
    const isArrow =
      type === 'up' || type === 'down' || type === 'left' || type === 'right';
    if (isArrow && released) {
      heldRef.current.delete(type);
      stopScrollHold(type);
      return;
    }
    if (currentPanel !== 'closed') {
      stopGlide();
      stopAllScrollHolds();
      return;
    }
    if (type === 'playpause') {
      if (released) {
        toggleScrollMode();
      }
      return;
    }
    if (!cursorActive || released) {
      return;
    }
    if (type === 'skip_forward' || type === 'skip_backward') {
      const page = Math.max(200, webSizeRef.current.height * 0.85);
      smoothScroll(0, type === 'skip_forward' ? page : -page);
      return;
    }
    if (isArrow) {
      if (scrollModeRef.current) {
        startScrollHold(type);
      } else {
        pressDirection(type);
      }
    }
  });

  // Back button: close panels first, then go back in the page history.
  useEffect(() => {
    const subscription = backHandler.addEventListener(
      'hardwareBackPress',
      () => {
        if (panel === 'typing' || panel === 'tabs') {
          setPanel('closed');
          return true;
        }
        if (panel === 'bookmarks' || panel === 'history' || panel === 'sites') {
          setPanel('main');
          return true;
        }
        if (panel === 'main') {
          setPanel('closed');
          return true;
        }
        if (loading) {
          // Back always rescues a page that is stuck loading.
          clearLoadTimer();
          webRef.current?.stopLoading();
          setLoading(false);
          setNotice('Stopped loading');
          return true;
        }
        if (loadError) {
          setLoadError(null);
          if (canGoBack) {
            markUserAction();
            webRef.current?.goBack();
          }
          return true;
        }
        if (canGoBack) {
          markUserAction();
          webRef.current?.goBack();
          return true;
        }
        // First page: ask for a second press so the app is not closed by
        // accident.
        const now = Date.now();
        if (now - lastBackPress.current > 2500) {
          lastBackPress.current = now;
          setNotice('Press Back again to exit');
          return true;
        }
        return false;
      },
    );
    return () => subscription.remove();
  }, [backHandler, panel, canGoBack, loading, loadError]);

  const onNavigationState = (event: WebViewNavigationEvent) => {
    const {url, canGoBack: back, canGoForward: forward} = event.nativeEvent;
    if (url) {
      setPageUrl(url);
    }
    setCanGoBack(back);
    setCanGoForward(forward);
  };

  const onShouldStart = (request: ShouldStartLoadRequest) => {
    if (isBlocked(request.url)) {
      setBlocked((count) => count + 1);
      return false;
    }
    // Redirect guard: a page may only send you to a different website if
    // you clicked, typed or picked something in the last 2 seconds. This
    // stops pages that jump to ad or scam sites on their own.
    const userJustActed =
      Date.now() - lastUserAction.current < 2000 ||
      (userNavigation.current && loading);
    if (
      popupGuard &&
      !userJustActed &&
      /^https?:/i.test(request.url) &&
      /^https?:/i.test(pageUrl) &&
      !sameSite(request.url, pageUrl)
    ) {
      setBlocked((count) => count + 1);
      setNotice(`Blocked a redirect to ${hostOf(request.url)}`);
      return false;
    }
    return true;
  };

  const changeBoost = (direction: 1 | -1, anyway = boostAnyway) => {
    const next = stepBoost(boost, direction);
    setBoostAnyway(next > BOOST_MIN && anyway);
    if (next === boost) {
      setNotice(
        next >= BOOST_MAX
          ? 'Volume boost is at the maximum (300%)'
          : 'Volume is 100%: normal, in-sync sound',
      );
      return;
    }
    setBoost(next);
    if (next === BOOST_MIN) {
      // Reload so the sound goes back to the stick's direct, in-sync path.
      webRef.current?.injectJavaScript(RELOAD_SCRIPT);
      setNotice('Volume 100%: normal, in-sync sound');
      return;
    }
    webRef.current?.injectJavaScript(boostScript(next, !anyway));
    setNotice(
      anyway
        ? `Boost anyway ${Math.round(next * 100)}%: louder, sound may lag ~0.4 s`
        : boost === BOOST_MIN
        ? `Boost ${Math.round(next * 100)}%: checking the sound...`
        : `Boost ${Math.round(next * 100)}%`,
    );
  };

  const onLoadStart = (event: WebViewNavigationEvent) => {
    const nextUrl = event.nativeEvent.url;
    if (nextUrl && !samePage(nextUrl, mainUrlRef.current)) {
      setBoost(1);
      setBoostAnyway(false);
    }
    if (nextUrl) {
      mainUrlRef.current = nextUrl;
    }
    setLoading(true);
    setLoadError(null);
    onNavigationState(event);
    clearLoadTimer();
    // Never leave the user staring at a page that will not finish.
    loadTimer.current = setTimeout(() => {
      loadTimer.current = null;
      webRef.current?.stopLoading();
      // Many busy pages keep loading ads long after they are usable, so
      // only stop the loading bar; no error screen for a working page.
      setLoading(false);
      hideSplashScreen();
      setNotice('Stopped loading extra content after 30 seconds');
    }, 30000);
  };

  const onLoadFailed = (message: string) => {
    clearLoadTimer();
    setLoading(false);
    hideSplashScreen();
    setLoadError(message);
  };

  // The stick's web engine sometimes drops its connection when memory is
  // low. That is not an internet problem, so retry once quietly first.
  const onWebError = (event: WebViewErrorEvent) => {
    const {code, url, description} = event.nativeEvent;
    console.warn(
      `[Web] load error code=${code} url=${url} desc=${description}`,
    );
    if (url && isBlocked(url)) {
      return; // An ad we blocked on purpose.
    }
    // A broken image, script or ad inside the page is not a page failure.
    if (url && !samePage(url, mainUrlRef.current)) {
      return;
    }
    // The stick refuses insecure http:// pages: retry the secure version.
    if (
      /CLEARTEXT/i.test(description || '') &&
      url &&
      /^http:\/\//i.test(url)
    ) {
      navigate(url.replace(/^http:\/\//i, 'https://'));
      return;
    }
    if (!errorRetried.current) {
      errorRetried.current = true;
      setNotice('Reconnecting the page...');
      setTimeout(() => reopen(url || pageUrl), 1500);
      return;
    }
    const offline = /internet|network|name_not_resolved|disconnected|offline/i.test(
      description || '',
    );
    onLoadFailed(
      offline
        ? 'No internet connection. Check the Wi-Fi, then press Retry.'
        : `The page stopped loading${description ? ` (${description})` : ''}. Press Retry.`,
    );
  };

  const retry = () => {
    errorRetried.current = false;
    reopen(pageUrl);
  };

  const onLoad = (event: WebViewNavigationEvent) => {
    errorRetried.current = false;
    // From now on, the page jumping to another site needs a fresh click.
    userNavigation.current = false;
    onNavigationState(event);
    clearLoadTimer();
    setLoading(false);
    hideSplashScreen();
    const web = webRef.current;
    if (zoom !== 1) {
      web?.injectJavaScript(zoomScript(zoom));
    }
    if (dark) {
      web?.injectJavaScript(darkScript(true));
    }
    const {url} = event.nativeEvent;
    if (!privateMode && url && /^https?:/i.test(url)) {
      addHistory(url).then(setHistory);
    }
  };

  const run = (action: () => void) => () => {
    action();
    setPanel('closed');
  };

  const isBookmarked = bookmarks.some((entry) => entry.url === pageUrl);

  const togglePrivate = () => {
    const next = !privateMode;
    if (!next) {
      // Leaving private mode: drop everything the session cached, and sign
      // out of sites so logins made in private do not stay behind.
      webRef.current?.clearCache(true);
      webRef.current?.clearHistory();
      CookieManager.clearAll().catch(() => false);
    }
    setPrivateMode(next);
    setWebKey((key) => key + 1);
    setNotice(
      next
        ? 'Private mode on: sign-ins end when you turn it off'
        : 'Private mode off: data cleared, signed out of websites',
    );
  };

  // For a shared TV: removes every saved website login.
  const signOutEverywhere = async () => {
    await CookieManager.clearAll().catch(() => false);
    webRef.current?.clearCache(true);
    setWebKey((key) => key + 1);
    setNotice('Signed out of all websites');
  };

  const toggleDesktop = () => {
    const next = !desktopMode;
    setDesktopMode(next);
    persist({desktopMode: next});
    setWebKey((key) => key + 1);
    setNotice(next ? 'Desktop sites on' : 'Mobile sites on');
  };

  const clearData = async () => {
    await clearHistory();
    setHistory([]);
    webRef.current?.clearCache(true);
    webRef.current?.clearHistory();
    setNotice('History and cache cleared');
  };

  const renderList = (entries: Entry[], empty: string, prefix: string) => (
    <>
      <Item label="< Back to menu" onPress={() => setPanel('main')} preferred />
      {entries.length === 0 ? (
        <Text style={styles.empty}>{empty}</Text>
      ) : (
        entries.map((entry, index) => (
          <Item
            key={`${entry.url}-${entry.at}`}
            label={displayUrl(entry.url)}
            onPress={() => navigate(entry.url)}
            testID={`${prefix}-${index}`}
          />
        ))
      )}
    </>
  );

  return (
    <View
      style={styles.container}
      onLayout={(event) => {
        // The pointer moves over the whole screen, toolbar included.
        const {width, height} = event.nativeEvent.layout;
        areaRef.current = {width, height};
        if (cursorRef.current.x === 40 && cursorRef.current.y === 40) {
          setCursor({x: Math.round(width / 2), y: Math.round(height / 2)});
        }
      }}>
      {!fullscreen && (
        <View style={styles.toolbar} testID="toolbar">
          <ToolButton id="back" label="Back" hovered={hovered === 'back'} onPress={() => toolAction('back')} onRect={onToolRect} />
          <ToolButton id="forward" label="Fwd" hovered={hovered === 'forward'} onPress={() => toolAction('forward')} onRect={onToolRect} />
          <ToolButton id="reload" label="Reload" hovered={hovered === 'reload'} onPress={() => toolAction('reload')} onRect={onToolRect} />
          <ToolButton id="home" label="Home" hovered={hovered === 'home'} onPress={() => toolAction('home')} onRect={onToolRect} />
          <ToolButton id="history" label="History" hovered={hovered === 'history'} onPress={() => toolAction('history')} onRect={onToolRect} />
          <ToolButton id="tabs" label={`Tabs ${tabState.tabs.length}`} hovered={hovered === 'tabs'} onPress={() => toolAction('tabs')} onRect={onToolRect} />
          <ToolButton
            id="search"
            label=""
            wide
            hovered={hovered === 'search'}
            onPress={() => toolAction('search')}
            onRect={onToolRect}
            testID="toolbar-search">
            {privateMode && <Text style={styles.badge}>PRIVATE</Text>}
            <Text style={styles.searchText} numberOfLines={1} testID="status-url">
              {loading ? 'Loading... ' : ''}
              {pageUrl === HOME_URL
                ? 'Search Brave or type a website'
                : displayUrl(pageUrl)}
            </Text>
            <Text style={styles.searchHint}>
              {`${scrollMode ? 'SCROLL MODE | ' : ''}Ads blocked ${blocked}`}
            </Text>
          </ToolButton>
          <ToolButton id="menu" label="Menu" hovered={hovered === 'menu'} onPress={() => toolAction('menu')} onRect={onToolRect} testID="menu-tab" />
        </View>
      )}

      <View
        style={styles.webArea}
        onLayout={(event) => {
          const {width, height} = event.nativeEvent.layout;
          webSizeRef.current = {width, height};
        }}>
      <WebView
        key={`${webKey}-${privateMode}-${desktopMode}`}
        ref={webRef}
        style={styles.webview}
        source={{uri: source}}
        allowSystemKeyEvents
        allowsDefaultMediaControl
        domStorageEnabled
        javaScriptEnabled
        hasTVPreferredFocus={false}
        onMessage={onMessage}
        mediaPlaybackRequiresUserAction={false}
        mixedContentMode="compatibility"
        thirdPartyCookiesEnabled={false}
        userAgent={desktopMode ? DESKTOP_USER_AGENT : undefined}
        injectedJavaScriptBeforeContentLoaded={
          HIDE_ADS_SCRIPT +
          AD_GUARD_SCRIPT +
          (popupGuard ? POPUP_BLOCK_SCRIPT : '')
        }
        onShouldStartLoadWithRequest={onShouldStart}
        onLoadStart={onLoadStart}
        onLoad={onLoad}
        onError={onWebError}
      />
        {loading && <View style={styles.progress} testID="progress" />}
        {loadError !== null && panel === 'closed' && (
          <View style={styles.errorScreen} testID="error-screen">
            <Text style={styles.errorTitle}>Page problem</Text>
            <Text style={styles.errorText}>{loadError}</Text>
            <View style={styles.errorButtons}>
              <Item label="Retry" onPress={retry} preferred testID="retry" />
              <Item
                label="Home"
                onPress={() => navigate(HOME_URL)}
                testID="error-home"
              />
            </View>
          </View>
        )}
      </View>

      {cursorOn && panel === 'closed' && loadError === null && (
        <TVFocusGuideView
          style={styles.cursorLayer}
          trapFocusUp
          trapFocusDown
          trapFocusLeft
          trapFocusRight>
          <Pressable
            style={styles.fill}
            onPress={tap}
            hasTVPreferredFocus
            testID="cursor-layer"
          />
        </TVFocusGuideView>
      )}
      {cursorOn && panel === 'closed' && loadError === null && (
        // Mouse pointer over the whole screen: its tip is the click point.
        <Animated.View
          pointerEvents="none"
          style={[
            styles.cursor,
            {
              transform: [
                {translateX: cursorAnim.x},
                {translateY: cursorAnim.y},
                {scale: pressAnim},
              ],
              opacity: cursorOpacity,
            },
          ]}
          testID="cursor">
          <Image
            source={require('./assets/cursor.png')}
            style={styles.cursorImage}
          />
        </Animated.View>
      )}

      {panel === 'typing' && (
        <View style={styles.typingBackdrop} testID="typing-box">
          <View style={styles.typingCard}>
            <Text style={styles.panelTitle}>
              {typingMode === 'address'
                ? 'Search Brave or type a website'
                : 'Type here'}
            </Text>
            <TextInput
              style={styles.address}
              value={typingText}
              onChangeText={setTypingText}
              onSubmitEditing={() => finishTyping(true)}
              autoFocus
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              placeholder={
                typingMode === 'address'
                  ? 'e.g. weather today, or wikipedia.org'
                  : 'Text for the box you clicked'
              }
              placeholderTextColor="#7D8796"
              testID="typing-input"
            />
            <View style={styles.errorButtons}>
              <Item
                label="Search / Enter"
                onPress={() => finishTyping(true)}
                testID="typing-submit"
              />
              {typingMode === 'page' && (
                <Item
                  label="Fill in only"
                  onPress={() => finishTyping(false)}
                  testID="typing-fill"
                />
              )}
              <Item
                label="Cancel"
                onPress={() => setPanel('closed')}
                testID="typing-cancel"
              />
            </View>
          </View>
        </View>
      )}

      {panel !== 'closed' && panel !== 'typing' && (
        <View
          style={[styles.panel, fullscreen && styles.panelFull]}
          testID="menu-panel">
          <ScrollView contentContainerStyle={styles.panelContent}>
            {panel === 'main' && (
              <>
                <Text style={styles.panelTitle}>Open Browser</Text>
                <TextInput
                  style={styles.address}
                  value={address}
                  onChangeText={setAddress}
                  onSubmitEditing={() => navigate(address)}
                  placeholder="Search Brave or type a website"
                  placeholderTextColor="#7D8796"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="go"
                  testID="address-input"
                />
                <Item
                  label="Go"
                  onPress={() => navigate(address)}
                  testID="go"
                  preferred
                />
                <Item
                  label="History"
                  onPress={() => setPanel('history')}
                  testID="open-history"
                />
                <Item
                  label={`Tabs (${tabState.tabs.length})`}
                  onPress={() => setPanel('tabs')}
                  testID="open-tabs"
                />
                <Item
                  label={`Volume boost +10% (this video, now ${Math.round(boost * 100)}%)`}
                  onPress={() => changeBoost(1, false)}
                  testID="boost"
                />
                <Item
                  label={
                    boost > BOOST_MIN
                      ? 'Volume boost -10%'
                      : 'Volume 100% (normal, in sync)'
                  }
                  onPress={() => changeBoost(-1)}
                  disabled={boost <= BOOST_MIN}
                  testID="boost-down"
                />
                <Item
                  label={`Boost anyway +10% (music/talk, sound may lag ~0.4 s)${
                    boostAnyway ? ` now ${Math.round(boost * 100)}%` : ''
                  }`}
                  onPress={() => changeBoost(1, true)}
                  testID="boost-anyway"
                />
                <Item
                  label={fullscreen ? 'Full screen: ON' : 'Full screen: OFF'}
                  onPress={run(toggleFullscreen)}
                  testID="fullscreen"
                />
                <Item
                  label={`Zoom: ${Math.round(zoom * 100)}%`}
                  onPress={cycleZoom}
                  testID="zoom"
                />
                <Item
                  label="Back"
                  onPress={run(() => webRef.current?.goBack())}
                  disabled={!canGoBack}
                />
                <Item
                  label="Forward"
                  onPress={run(() => webRef.current?.goForward())}
                  disabled={!canGoForward}
                />
                <Item
                  label="Reload"
                  onPress={run(() =>
                    webRef.current?.injectJavaScript(RELOAD_SCRIPT),
                  )}
                />
                <Item
                  label="Home (Brave Search)"
                  onPress={() => navigate(HOME_URL)}
                  testID="home"
                />
                <Item
                  label="Quick sites"
                  onPress={() => setPanel('sites')}
                  testID="open-sites"
                />
                <Item
                  label={isBookmarked ? 'Remove bookmark' : 'Bookmark this page'}
                  onPress={async () => {
                    setBookmarks(await toggleBookmark(pageUrl));
                    setNotice(isBookmarked ? 'Bookmark removed' : 'Bookmarked');
                  }}
                  testID="bookmark"
                />
                <Item
                  label={`Bookmarks (${bookmarks.length})`}
                  onPress={() => setPanel('bookmarks')}
                  testID="open-bookmarks"
                />
                <Item
                  label={privateMode ? 'Private mode: ON' : 'Private mode: OFF'}
                  onPress={togglePrivate}
                  testID="private"
                />
                <Item
                  label={desktopMode ? 'Desktop sites: ON' : 'Desktop sites: OFF'}
                  onPress={toggleDesktop}
                />
                <Item
                  label={dark ? 'Dark websites: ON' : 'Dark websites: OFF'}
                  onPress={toggleDark}
                  testID="dark"
                />
                <Item
                  label={
                    popupGuard
                      ? 'Block pop-ups & redirects: ON'
                      : 'Block pop-ups & redirects: OFF'
                  }
                  onPress={togglePopupGuard}
                  testID="popup-guard"
                />
                <Item label="Clear history and cache" onPress={clearData} />
                <Item
                  label="Sign out of all websites"
                  onPress={signOutEverywhere}
                  testID="sign-out"
                />
                <Item label="Close menu" onPress={() => setPanel('closed')} />
              </>
            )}
            {panel === 'tabs' && (
              <>
                <Text style={styles.panelTitle}>Tabs</Text>
                <Item label="+ New tab" onPress={newTab} preferred testID="tab-new" />
                <Item
                  label="Previous tab"
                  onPress={previousTab}
                  disabled={tabState.previous === null}
                  testID="tab-previous"
                />
                {tabState.tabs.map((tab, index) => (
                  <Item
                    key={tab.id}
                    label={`${tab.id === tabState.active ? '> ' : ''}${index + 1}. ${
                      tab.url === HOME_URL ? 'Brave Search' : displayUrl(tab.url)
                    }`}
                    onPress={() => switchTab(tab.id)}
                    testID={`tab-${index}`}
                  />
                ))}
                <Item label="Close this tab" onPress={closeTab} testID="tab-close" />
              </>
            )}
            {panel === 'sites' && (
              <>
                <Item
                  label="< Back to menu"
                  onPress={() => setPanel('main')}
                  preferred
                />
                {QUICK_SITES.map((site, index) => (
                  <Item
                    key={site.url}
                    label={site.label}
                    onPress={() => navigate(site.url)}
                    testID={`site-${index}`}
                  />
                ))}
                {bookmarks.slice(0, 10).map((entry) => (
                  <Item
                    key={`bm-${entry.url}`}
                    label={`★ ${displayUrl(entry.url)}`}
                    onPress={() => navigate(entry.url)}
                  />
                ))}
              </>
            )}
            {panel === 'bookmarks' &&
              renderList(bookmarks, 'No bookmarks yet.', 'bookmark-entry')}
            {panel === 'history' &&
              renderList(
                privateMode ? [] : history,
                privateMode ? 'History is off in private mode.' : 'No history yet.',
                'history-entry',
              )}
          </ScrollView>
        </View>
      )}
      {notice !== '' && (
        <View style={styles.toast} pointerEvents="none" testID="toast">
          <Text style={styles.toastText}>{notice}</Text>
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: '#0E1116'},
  toolbar: {
    height: TOOLBAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    backgroundColor: '#171B22',
  },
  tool: {
    height: 32,
    paddingHorizontal: 12,
    marginHorizontal: 3,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#222833',
  },
  toolWide: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'flex-start',
    backgroundColor: '#0E1116',
    borderWidth: 1,
    borderColor: '#3A4352',
    borderRadius: 16,
  },
  toolHover: {backgroundColor: '#FF7A45', borderColor: '#FF7A45'},
  toolText: {color: '#FFFFFF', fontSize: 14, fontWeight: '600'},
  searchText: {flex: 1, color: '#D5DBE3', fontSize: 14},
  searchHint: {color: '#8C96A5', fontSize: 11, marginLeft: 8},
  badge: {
    color: '#0E1116',
    backgroundColor: '#B7A6FF',
    fontSize: 10,
    fontWeight: 'bold',
    paddingHorizontal: 5,
    marginRight: 8,
    borderRadius: 3,
  },
  webArea: {flex: 1},
  webview: {flex: 1, backgroundColor: '#FFFFFF'},
  cursorLayer: {position: 'absolute', top: 0, left: 0, right: 0, bottom: 0},
  fill: {flex: 1},
  progress: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 3,
    backgroundColor: '#FF7A45',
  },
  errorScreen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0E1116',
    padding: 32,
  },
  errorTitle: {color: '#FFFFFF', fontSize: 24, fontWeight: '600'},
  errorText: {
    color: '#C6D0DC',
    fontSize: 16,
    marginTop: 10,
    marginBottom: 20,
    textAlign: 'center',
  },
  errorButtons: {flexDirection: 'row', gap: 12},
  // The image's tip sits 2px in from its corner, so shift it back by 2px.
  cursor: {position: 'absolute', left: -2, top: -2, width: 24, height: 36},
  cursorImage: {width: 24, height: 36},
  typingBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
  },
  typingCard: {
    width: 560,
    padding: 18,
    borderRadius: 12,
    backgroundColor: '#171B22',
  },
  panel: {
    position: 'absolute',
    top: 30,
    right: 0,
    bottom: 0,
    width: 360,
    backgroundColor: '#171B22',
    borderLeftWidth: 1,
    borderLeftColor: '#2A313C',
  },
  panelFull: {top: 0},
  toast: {
    position: 'absolute',
    bottom: 24,
    alignSelf: 'center',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 18,
    backgroundColor: 'rgba(23, 27, 34, 0.92)',
  },
  toastText: {color: '#FFFFFF', fontSize: 15},
  panelContent: {padding: 14},
  panelTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 10,
  },
  address: {
    color: '#FFFFFF',
    backgroundColor: '#0E1116',
    borderWidth: 1,
    borderColor: '#3A4352',
    borderRadius: 8,
    fontSize: 15,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginBottom: 8,
  },
  item: {
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    marginBottom: 4,
    backgroundColor: '#222833',
  },
  itemFocused: {backgroundColor: '#FF7A45'},
  itemDisabled: {opacity: 0.4},
  itemText: {color: '#FFFFFF', fontSize: 15},
  empty: {color: '#8C96A5', fontSize: 14, marginTop: 10},
});
