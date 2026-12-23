import {isBlocked} from '../src/lib/blocklist';
import {darkScript, zoomScript} from '../src/lib/inject';
import {HOME_URL, displayUrl, hostOf, toUrl} from '../src/lib/url';

describe('toUrl', () => {
  it('opens web addresses directly', () => {
    expect(toUrl('example.com')).toBe('https://example.com');
    expect(toUrl('news.example.co.uk/today')).toBe(
      'https://news.example.co.uk/today',
    );
    expect(toUrl('http://example.com/a')).toBe('https://example.com/a');
    expect(toUrl('https://example.com/b')).toBe('https://example.com/b');
  });

  it('searches Brave for anything else', () => {
    expect(toUrl('best telugu movies')).toBe(
      'https://search.brave.com/search?q=best%20telugu%20movies',
    );
    expect(toUrl('weather')).toBe('https://search.brave.com/search?q=weather');
  });

  it('goes home for empty input', () => {
    expect(toUrl('   ')).toBe(HOME_URL);
  });
});

describe('url helpers', () => {
  it('extracts hosts and short labels', () => {
    expect(hostOf('https://Sub.Example.com:8080/x?y')).toBe('sub.example.com');
    expect(hostOf('not a url')).toBe('');
    expect(displayUrl('https://example.com/')).toBe('example.com');
  });
});

describe('isBlocked', () => {
  it('blocks ad domains and their subdomains', () => {
    expect(isBlocked('https://doubleclick.net/x')).toBe(true);
    expect(isBlocked('https://ad.doubleclick.net/x')).toBe(true);
    expect(isBlocked('https://pagead2.googlesyndication.com/ads')).toBe(true);
  });

  it('allows normal sites, including lookalike names', () => {
    expect(isBlocked('https://search.brave.com/')).toBe(false);
    expect(isBlocked('https://notdoubleclick.net/')).toBe(false);
    expect(isBlocked('about:blank')).toBe(false);
  });
});

import {
  EDGE_SCROLL_SPEED,
  MAX_SPEED,
  START_SPEED,
  glide,
  glideFrame,
  speedFor,
} from '../src/lib/cursor';
import {sameSite, siteOf} from '../src/lib/url';

describe('cursor glide', () => {
  const bounds = {width: 900, height: 500};

  it('moves inside the page', () => {
    const result = glide({x: 100, y: 100}, ['right'], 20, bounds);
    expect(result.pos).toEqual({x: 120, y: 100});
    expect(result.scroll).toEqual({x: 0, y: 0});
  });

  it('keeps the same speed diagonally', () => {
    const result = glide({x: 100, y: 100}, ['right', 'down'], 20, bounds);
    expect(result.pos.x).toBeCloseTo(100 + 20 * Math.SQRT1_2);
    expect(result.pos.y).toBeCloseTo(100 + 20 * Math.SQRT1_2);
  });

  it('turns moves past the edge into page scrolling', () => {
    const result = glideFrame({x: 100, y: 498}, ['down'], 16, 500, bounds);
    expect(result.pos.y).toBe(498);
    expect(result.scroll.y).toBeCloseTo(EDGE_SCROLL_SPEED * 0.016);
  });

  it('starts gently and speeds up while held, up to a limit', () => {
    expect(speedFor(0)).toBe(START_SPEED);
    expect(speedFor(600)).toBeGreaterThan(START_SPEED);
    expect(speedFor(60000)).toBe(MAX_SPEED);
  });

  it('ignores long frame gaps so the pointer never jumps', () => {
    const result = glideFrame({x: 100, y: 100}, ['right'], 2000, 0, bounds);
    expect(result.pos.x).toBeCloseTo(100 + START_SPEED * 0.05);
  });
});

describe('sites', () => {
  it('groups hosts of the same website', () => {
    expect(siteOf('www.example.com')).toBe('example.com');
    expect(siteOf('news.bbc.co.uk')).toBe('bbc.co.uk');
    expect(sameSite('https://m.example.com/a', 'https://www.example.com/')).toBe(true);
    expect(sameSite('https://example.com/', 'https://ads.other.net/')).toBe(false);
  });
});


describe('page style scripts', () => {
  it('sets and resets zoom', () => {
    expect(zoomScript(1.5)).toContain("style.zoom = '1.5'");
    expect(zoomScript(1)).toContain("style.zoom = ''");
    expect(zoomScript(Number.NaN)).toContain("style.zoom = ''");
  });

  it('adds or removes the dark style', () => {
    expect(darkScript(true)).toContain('})(true);');
    expect(darkScript(false)).toContain('})(false);');
    expect(darkScript(true)).toContain('invert(1)');
  });
});

import {fillTextScript} from '../src/lib/inject';

describe('fillTextScript', () => {
  it('embeds the text safely and the submit flag', () => {
    const script = fillTextScript('a "quoted" </script>', true);
    expect(script).toContain('"a \\"quoted\\" </script>", true');
    expect(fillTextScript('x', false)).toContain('"x", false');
  });
});

import {BLOCKED_DOMAINS} from '../src/lib/blocklist';
import {hitTest} from '../src/lib/cursor';
import {AD_GUARD_SCRIPT} from '../src/lib/inject';

describe('toolbar hit test', () => {
  const rects = {
    back: {x: 8, y: 6, width: 50, height: 32},
    search: {x: 200, y: 6, width: 500, height: 32},
  };
  it('finds the button under the pointer tip', () => {
    expect(hitTest(rects, {x: 30, y: 20})).toBe('back');
    expect(hitTest(rects, {x: 400, y: 10})).toBe('search');
    expect(hitTest(rects, {x: 120, y: 20})).toBeNull();
  });
});

describe('ad guard', () => {
  it('carries the whole blocklist into the page', () => {
    expect(BLOCKED_DOMAINS.length).toBeGreaterThan(50);
    expect(AD_GUARD_SCRIPT).toContain('"doubleclick.net"');
    expect(AD_GUARD_SCRIPT).toContain('MutationObserver');
    expect(AD_GUARD_SCRIPT).toContain('XMLHttpRequest');
  });
});

import {smoothScrollScript} from '../src/lib/inject';
import {samePage} from '../src/lib/url';

describe('audit helpers', () => {
  it('compares page addresses ignoring slash and #fragment', () => {
    expect(samePage('https://a.com/x/', 'https://a.com/x#top')).toBe(true);
    expect(samePage('https://a.com/x', 'https://img.a.com/x.jpg')).toBe(false);
  });

  it('builds a smooth scroll for the panel under the pointer', () => {
    const script = smoothScrollScript(100.4, 200.6, 0, 300);
    expect(script).toContain('})(100, 201, 0, 300);');
    expect(script).toContain("behavior: 'smooth'");
    expect(smoothScrollScript(Number.NaN, 1, 0, 1)).toContain('})(0, 1, 0, 1);');
  });
});

import {SCROLL_ZONE} from '../src/lib/cursor';
import {clickScript} from '../src/lib/inject';

describe('scroll zones', () => {
  const bounds = {width: 900, height: 500};
  const page = {top: 44, bottom: 500};
  it('starts scrolling when moving down near the bottom of the page', () => {
    const near = glideFrame({x: 100, y: 500 - SCROLL_ZONE + 5}, ['down'], 16, 500, bounds, page);
    expect(near.scroll.y).toBeGreaterThan(0);
    const far = glideFrame({x: 100, y: 200}, ['down'], 16, 500, bounds, page);
    expect(far.scroll.y).toBe(0);
  });
  it('scrolls up near the top of the page, not inside the toolbar', () => {
    const near = glideFrame({x: 100, y: 44 + 20}, ['up'], 16, 0, bounds, page);
    expect(near.scroll.y).toBeLessThan(0);
    const toolbar = glideFrame({x: 100, y: 30}, ['up'], 16, 0, bounds, page);
    expect(toolbar.scroll.y).toBe(0);
  });
});

describe('snap-to-click script', () => {
  it('targets clickable items, searches nearby and reports hit/miss', () => {
    const script = clickScript(120.6, 80.2);
    expect(script).toContain('})(121, 80);');
    expect(script).toContain('closest(CLICKABLE)');
    expect(script).toContain('orbit:click:miss');
    expect(script).toContain('orbit:click:hit');
    expect(script).toContain('orbit:editable:');
  });
});

describe('dark mode and video', () => {
  it('pauses dark mode while a video plays', () => {
    const script = darkScript(true);
    expect(script).toContain("['play', 'playing', 'pause', 'ended']");
    expect(script).toContain('apply(on && !busy)');
  });
});

