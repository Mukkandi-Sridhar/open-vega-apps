import * as React from 'react';
import {act, fireEvent, render, waitFor} from '@testing-library/react-native';
import {App} from '../src/App';

type MockTvHandler = (e: {eventType: string; eventKeyAction: number}) => void;
let mockTvHandler: MockTvHandler | undefined;

jest.mock('@amazon-devices/webview', () => ({
  WebView: 'WebView',
  CookieManager: {clearAll: jest.fn(async () => true)},
}));

jest.mock('@amazon-devices/webview/dist/types/WebViewTypes', () => ({
  TouchEvent: jest.fn(),
}));

jest.mock(
  '@amazon-devices/react-native-async-storage__async-storage',
  () => {
    const data: Record<string, string> = {};
    return {
      __esModule: true,
      __reset: () => {
        for (const key of Object.keys(data)) {
          delete data[key];
        }
      },
      default: {
        getItem: jest.fn(async (key: string) => data[key] ?? null),
        setItem: jest.fn(async (key: string, value: string) => {
          data[key] = value;
        }),
      },
    };
  },
);

// Same approach as the template: plain host components stand in for the
// native ones, so the test exercises this app's logic only.
jest.mock('@amazon-devices/react-native-kepler', () => {
  return {
    View: 'View',
    Text: 'Text',
    TextInput: 'TextInput',
    Pressable: 'Pressable',
    Image: 'Image',
    TVFocusGuideView: 'TVFocusGuideView',
    Animated: {
      View: 'Animated.View',
      Value: class {
        value: number;
        constructor(v: number) {
          this.value = v;
        }
        setValue(v: number) {
          this.value = v;
        }
      },
      ValueXY: class {
        x: {value: number};
        y: {value: number};
        constructor(v: {x: number; y: number}) {
          this.x = {value: v.x};
          this.y = {value: v.y};
        }
        setValue(v: {x: number; y: number}) {
          this.x.value = v.x;
          this.y.value = v.y;
        }
      },
      timing: () => ({start: () => undefined}),
      sequence: () => ({start: () => undefined}),
    },
    ScrollView: 'ScrollView',
    StyleSheet: {
      create: (styles: unknown) => styles,
      flatten: (style: unknown): object =>
        Array.isArray(style)
          ? Object.assign({}, ...style.filter(Boolean))
          : (style as object) ?? {},
    },
    usePreventHideSplashScreen: jest.fn(),
    useHideSplashScreenCallback: jest.fn(() => jest.fn()),
    useTVEventHandler: jest.fn((handler: MockTvHandler) => {
      mockTvHandler = handler;
    }),
    useKeplerBackHandler: jest.fn(() => ({
      exitApp: jest.fn(),
      addEventListener: jest.fn(() => ({remove: jest.fn()})),
    })),
  };
});

type Screen = ReturnType<typeof render>;
const webUri = (screen: Screen): string =>
  (screen.UNSAFE_getByType('WebView' as never).props as {source: {uri: string}})
    .source.uri;

const remote = (eventType: string, eventKeyAction: number) =>
  mockTvHandler?.({eventType, eventKeyAction});
const press = (key: string) => {
  act(() => remote(key, 0));
  act(() => remote(key, 1));
};

describe('App', () => {
  beforeEach(() => {
    (
      jest.requireMock(
        '@amazon-devices/react-native-async-storage__async-storage',
      ) as {__reset: () => void}
    ).__reset();
  });
  it('starts on Brave Search', () => {
    const screen = render(<App />);
    expect(webUri(screen)).toBe('https://search.brave.com/');
  });

  it('searches from the menu address bar', async () => {
    const screen = render(<App />);
    fireEvent.press(screen.getByTestId('menu-tab'));
    fireEvent.changeText(screen.getByTestId('address-input'), 'cricket score');
    fireEvent.press(screen.getByTestId('go'));
    await waitFor(() =>
      expect(webUri(screen)).toBe(
        'https://search.brave.com/search?q=cricket%20score',
      ),
    );
    expect(screen.queryByTestId('menu-panel')).toBeNull();
  });

  it('turns private mode on', async () => {
    const screen = render(<App />);
    fireEvent.press(screen.getByTestId('menu-tab'));
    fireEvent.press(screen.getByTestId('private'));
    await waitFor(() => expect(screen.getByText('PRIVATE')).toBeTruthy());
  });



  it('hides the top bar in full screen', async () => {
    const screen = render(<App />);
    fireEvent.press(screen.getByTestId('menu-tab'));
    fireEvent.press(screen.getByTestId('fullscreen'));
    await waitFor(() => expect(screen.queryByTestId('status-url')).toBeNull());
  });

  type WebProps = {
    onError: (e: unknown) => void;
    onLoadStart: (e: unknown) => void;
  };
  const webProps = (screen: Screen) =>
    screen.UNSAFE_getByType('WebView' as never).props as WebProps;
  const navEvent = {
    nativeEvent: {url: 'https://slow.example/', canGoBack: false, canGoForward: false},
  };


  it('quietly stops extra loading after 30 seconds, without an error screen', () => {
    jest.useFakeTimers();
    try {
      const screen = render(<App />);
      act(() => webProps(screen).onLoadStart(navEvent));
      expect(screen.getByTestId('progress')).toBeTruthy();
      act(() => jest.advanceTimersByTime(30000));
      expect(screen.queryByTestId('progress')).toBeNull();
      expect(screen.queryByTestId('error-screen')).toBeNull();
      expect(
        screen.getByText('Stopped loading extra content after 30 seconds'),
      ).toBeTruthy();
    } finally {
      jest.useRealTimers();
    }
  });

  it('opens a quick site', async () => {
    const screen = render(<App />);
    fireEvent.press(screen.getByTestId('menu-tab'));
    fireEvent.press(screen.getByTestId('open-sites'));
    fireEvent.press(screen.getByTestId('site-2'));
    await waitFor(() =>
      expect(webUri(screen)).toBe('https://www.wikipedia.org/'),
    );
  });

  it('cycles zoom and toggles dark websites', async () => {
    const screen = render(<App />);
    fireEvent.press(screen.getByTestId('menu-tab'));
    fireEvent.press(screen.getByTestId('zoom'));
    fireEvent.press(screen.getByTestId('dark'));
    await waitFor(() => {
      expect(screen.getByText('Zoom: 125%')).toBeTruthy();
      expect(screen.getByText('Dark websites: ON')).toBeTruthy();
    });
  });


  it('keeps the mouse pointer on, even with the menu used', async () => {
    const screen = render(<App />);
    expect(screen.getByTestId('cursor')).toBeTruthy();
    expect(screen.queryByTestId('cursor-toggle')).toBeNull();
    fireEvent.press(screen.getByTestId('menu-tab'));
    expect(screen.queryByTestId('cursor')).toBeNull();
    fireEvent.press(screen.getByTestId('fullscreen'));
    await waitFor(() => expect(screen.getByTestId('cursor')).toBeTruthy());
  });

  it('opens a typing box for page text fields and keeps the pointer', () => {
    const screen = render(<App />);
    const props = screen.UNSAFE_getByType('WebView' as never).props as {
      onMessage: (e: unknown) => void;
    };
    act(() =>
      props.onMessage({
        nativeEvent: {data: 'orbit:editable:old text', url: '', canGoBack: false, canGoForward: false},
      }),
    );
    expect(screen.getByTestId('typing-box')).toBeTruthy();
    expect(screen.getByTestId('typing-input').props.value).toBe('old text');
    fireEvent.changeText(screen.getByTestId('typing-input'), 'telugu news');
    fireEvent.press(screen.getByTestId('typing-submit'));
    expect(screen.queryByTestId('typing-box')).toBeNull();
    expect(screen.getByTestId('cursor')).toBeTruthy();
  });

  it('retries a web engine error quietly once, then shows Retry and Home', () => {
    jest.useFakeTimers();
    try {
      const screen = render(<App />);
      const errorEvent = {
        nativeEvent: {code: -2, url: 'https://search.brave.com/', description: 'renderer gone', canGoBack: false, canGoForward: false},
      };
      const onError = () =>
        (screen.UNSAFE_getByType('WebView' as never).props as {
          onError: (e: unknown) => void;
        }).onError(errorEvent);
      act(() => onError());
      expect(screen.queryByTestId('error-screen')).toBeNull();
      act(() => jest.advanceTimersByTime(1500));
      act(() => onError());
      expect(screen.getByTestId('error-screen')).toBeTruthy();
      expect(screen.getByText(/stopped loading/)).toBeTruthy();
      expect(screen.queryByText(/internet/i)).toBeNull();
      fireEvent.press(screen.getByTestId('error-home'));
      expect(screen.queryByTestId('error-screen')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('blocks a surprise jump to another website, but allows it after a click', () => {
    jest.useFakeTimers();
    try {
      const screen = render(<App />);
      const props = () =>
        screen.UNSAFE_getByType('WebView' as never).props as {
          onShouldStartLoadWithRequest: (r: unknown) => boolean;
        };
      const request = (url: string) => ({url, canGoBack: false, canGoForward: false, lockIdentifier: 1});
      // The start page finishes loading first, as on the TV.
      act(() =>
        (screen.UNSAFE_getByType('WebView' as never).props as {
          onLoad: (e: unknown) => void;
        }).onLoad({
          nativeEvent: {url: 'https://search.brave.com/', canGoBack: false, canGoForward: false},
        }),
      );
      act(() => jest.advanceTimersByTime(3000));
      let allowed = true;
      act(() => {
        allowed = props().onShouldStartLoadWithRequest(request('https://scam.example/'));
      });
      expect(allowed).toBe(false);
      act(() => {
        allowed = props().onShouldStartLoadWithRequest(request('https://search.brave.com/search?q=x'));
      });
      expect(allowed).toBe(true);
      fireEvent.press(screen.getByTestId('cursor-layer'));
      act(() => {
        allowed = props().onShouldStartLoadWithRequest(request('https://en.wikipedia.org/'));
      });
      expect(allowed).toBe(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('lists history, tabs, full screen and zoom at the top of the menu', () => {
    const screen = render(<App />);
    fireEvent.press(screen.getByTestId('menu-tab'));
    const ids = screen
      .UNSAFE_getAllByType('Pressable' as never)
      .map((node) => (node.props as {testID?: string}).testID)
      .filter(Boolean);
    const goIndex = ids.indexOf('go');
    expect(ids.slice(goIndex + 1, goIndex + 8)).toEqual([
      'open-history',
      'open-tabs',
      'boost',
      'boost-down',
      'boost-anyway',
      'fullscreen',
      'zoom',
    ]);
  });

  it('searches Brave straight from the toolbar search box', async () => {
    const screen = render(<App />);
    fireEvent.press(screen.getByTestId('toolbar-search'));
    expect(screen.getByTestId('typing-box')).toBeTruthy();
    expect(screen.getByText('Search Brave or type a website')).toBeTruthy();
    expect(screen.queryByTestId('typing-fill')).toBeNull();
    fireEvent.changeText(screen.getByTestId('typing-input'), 'ipl score');
    fireEvent.press(screen.getByTestId('typing-submit'));
    await waitFor(() =>
      expect(webUri(screen)).toBe('https://search.brave.com/search?q=ipl%20score'),
    );
    expect(screen.queryByTestId('typing-box')).toBeNull();
  });

  it('opens a website typed into the toolbar search box', async () => {
    const screen = render(<App />);
    fireEvent.press(screen.getByTestId('toolbar-search'));
    fireEvent.changeText(screen.getByTestId('typing-input'), 'wikipedia.org');
    fireEvent.press(screen.getByTestId('typing-submit'));
    await waitFor(() => expect(webUri(screen)).toBe('https://wikipedia.org'));
  });

  it('runs the ad guard on every page', () => {
    const screen = render(<App />);
    const props = screen.UNSAFE_getByType('WebView' as never).props as {
      injectedJavaScriptBeforeContentLoaded: string;
    };
    expect(props.injectedJavaScriptBeforeContentLoaded).toContain('__orbitAdGuard');
    expect(props.injectedJavaScriptBeforeContentLoaded).toContain('window.open');
  });

  it('ignores a broken image inside the page', () => {
    jest.useFakeTimers();
    try {
      const screen = render(<App />);
      const onError = (screen.UNSAFE_getByType('WebView' as never).props as {
        onError: (e: unknown) => void;
      }).onError;
      act(() =>
        onError({
          nativeEvent: {code: -2, url: 'https://img.cdn.example/pic.jpg', description: 'net::ERR_FAILED', canGoBack: false, canGoForward: false},
        }),
      );
      act(() => jest.advanceTimersByTime(3000));
      expect(screen.queryByTestId('error-screen')).toBeNull();
      expect(screen.queryByText('Reconnecting the page...')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  it('opens the https version when an http page is refused', async () => {
    const screen = render(<App />);
    const props = () =>
      screen.UNSAFE_getByType('WebView' as never).props as {
        onLoadStart: (e: unknown) => void;
        onError: (e: unknown) => void;
      };
    act(() =>
      props().onLoadStart({nativeEvent: {url: 'http://old.example/', canGoBack: false, canGoForward: false}}),
    );
    act(() =>
      props().onError({
        nativeEvent: {code: -29, url: 'http://old.example/', description: 'net::ERR_CLEARTEXT_NOT_PERMITTED', canGoBack: false, canGoForward: false},
      }),
    );
    await waitFor(() => expect(webUri(screen)).toBe('https://old.example/'));
    expect(screen.queryByTestId('error-screen')).toBeNull();
  });

  it('opens History from the toolbar', () => {
    const screen = render(<App />);
    fireEvent.press(screen.getByTestId('tool-history'));
    expect(screen.getByTestId('menu-panel')).toBeTruthy();
    expect(screen.getByText('No history yet.')).toBeTruthy();
  });

  it('signs out of all websites from the menu', async () => {
    const {CookieManager} = jest.requireMock('@amazon-devices/webview') as {
      CookieManager: {clearAll: jest.Mock};
    };
    CookieManager.clearAll.mockClear();
    const screen = render(<App />);
    fireEvent.press(screen.getByTestId('menu-tab'));
    fireEvent.press(screen.getByTestId('sign-out'));
    await waitFor(() => expect(CookieManager.clearAll).toHaveBeenCalled());
  });

  it('signs out when private mode is turned off', async () => {
    const {CookieManager} = jest.requireMock('@amazon-devices/webview') as {
      CookieManager: {clearAll: jest.Mock};
    };
    CookieManager.clearAll.mockClear();
    const screen = render(<App />);
    fireEvent.press(screen.getByTestId('menu-tab'));
    fireEvent.press(screen.getByTestId('private'));
    expect(CookieManager.clearAll).not.toHaveBeenCalled();
    fireEvent.press(screen.getByTestId('private'));
    expect(CookieManager.clearAll).toHaveBeenCalled();
  });

  it('opens, switches back and closes tabs', async () => {
    const screen = render(<App />);
    await act(async () => {});
    fireEvent.press(screen.getByTestId('tool-tabs'));
    fireEvent.press(screen.getByTestId('tab-new'));
    expect(screen.getByText('Tabs 2')).toBeTruthy();
    fireEvent.press(screen.getByTestId('toolbar-search'));
    fireEvent.changeText(screen.getByTestId('typing-input'), 'wikipedia.org');
    fireEvent.press(screen.getByTestId('typing-submit'));
    await waitFor(() => expect(webUri(screen)).toBe('https://wikipedia.org'));
    fireEvent.press(screen.getByTestId('tool-tabs'));
    fireEvent.press(screen.getByTestId('tab-previous'));
    await waitFor(() => expect(webUri(screen)).toBe('https://search.brave.com/'));
    fireEvent.press(screen.getByTestId('tool-tabs'));
    fireEvent.press(screen.getByTestId('tab-close'));
    await waitFor(() => expect(screen.getByText('Tabs 1')).toBeTruthy());
    expect(webUri(screen)).toBe('https://wikipedia.org');
  });

  it('switches to scroll mode with Play/Pause', async () => {
    const screen = render(<App />);
    press('playpause');
    await waitFor(() =>
      expect(screen.getByText(/SCROLL MODE/)).toBeTruthy(),
    );
    press('playpause');
    await waitFor(() => expect(screen.queryByText(/SCROLL MODE/)).toBeNull());
  });

  it('clicks with snap-to-click and falls back to a touch on a miss', () => {
    const screen = render(<App />);
    const web = screen.UNSAFE_getByType('WebView' as never);
    const inject = jest.fn();
    const touch = jest.fn();
    // Give the page a ref-like object for the click script and fallback.
    const props = web.props as {onMessage: (e: unknown) => void};
    (screen.UNSAFE_getByType('WebView' as never) as unknown as {
      instance: unknown;
    }).instance = {injectJavaScript: inject, dispatchTouchEvent: touch};
    act(() =>
      props.onMessage({nativeEvent: {data: 'orbit:click:hit', url: '', canGoBack: false, canGoForward: false}}),
    );
    expect(screen.queryByTestId('typing-box')).toBeNull();
    act(() =>
      props.onMessage({nativeEvent: {data: 'orbit:editable:', url: '', canGoBack: false, canGoForward: false}}),
    );
    expect(screen.getByTestId('typing-box')).toBeTruthy();
  });

  it('hides the pointer after inactivity; the first OK only shows it', () => {
    jest.useFakeTimers();
    try {
      const screen = render(<App />);
      const cursor = () =>
        (screen.getByTestId('cursor').props.style as unknown[]).flat() as {
          opacity?: {value: number};
        }[];
      expect(cursor().some((st) => st && st.opacity)).toBe(true);
      act(() => jest.advanceTimersByTime(5000));
      // OK while hidden: shows the pointer, does not click anything.
      act(() => fireEvent.press(screen.getByTestId('cursor-layer')));
      expect(screen.queryByTestId('typing-box')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });
});
