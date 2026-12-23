export const HOME_URL = 'https://search.brave.com/';

export const QUICK_SITES = [
  {label: 'Brave Search', url: HOME_URL},
  {label: 'YouTube', url: 'https://m.youtube.com/'},
  {label: 'Wikipedia', url: 'https://www.wikipedia.org/'},
  {label: 'Google News', url: 'https://news.google.com/'},
  {label: 'Weather (Brave)', url: 'https://search.brave.com/search?q=weather'},
];
const SEARCH_URL = 'https://search.brave.com/search?q=';

// Turns whatever the user typed into a URL: a web address is opened
// directly, anything else is searched on Brave Search.
export const toUrl = (input: string): string => {
  const text = input.trim();
  if (!text) {
    return HOME_URL;
  }
  if (/^https:\/\//i.test(text)) {
    return text;
  }
  // The stick refuses insecure http:// pages, so always ask for https://.
  if (/^http:\/\//i.test(text)) {
    return text.replace(/^http:\/\//i, 'https://');
  }
  const looksLikeHost =
    !/\s/.test(text) &&
    (/^localhost(:\d+)?(\/|$)/i.test(text) ||
      /^[\w-]+(\.[\w-]+)+(:\d+)?(\/.*)?$/.test(text));
  if (looksLikeHost) {
    return `https://${text}`;
  }
  return SEARCH_URL + encodeURIComponent(text);
};

export const hostOf = (url: string): string => {
  const match = /^[a-z][a-z0-9+.-]*:\/\/([^/?#:]+)/i.exec(url);
  return match ? match[1].toLowerCase() : '';
};

// The site a host belongs to, so www.example.com and m.example.com count
// as the same site. Handles two-part endings like example.co.uk.
export const siteOf = (host: string): string => {
  const labels = host.toLowerCase().split('.').filter(Boolean);
  if (labels.length <= 2) {
    return labels.join('.');
  }
  const [second, last] = labels.slice(-2);
  const twoPart = last.length === 2 && second.length <= 3;
  return labels.slice(twoPart ? -3 : -2).join('.');
};

// Same page address, ignoring a trailing slash and the #fragment.
export const samePage = (a: string, b: string): boolean => {
  const norm = (u: string) => u.split('#')[0].replace(/\/$/, '').toLowerCase();
  return norm(a) === norm(b);
};

export const sameSite = (a: string, b: string): boolean => {
  const hostA = hostOf(a);
  const hostB = hostOf(b);
  return hostA !== '' && hostB !== '' && siteOf(hostA) === siteOf(hostB);
};

// Short label for lists and the status bar.
export const displayUrl = (url: string): string =>
  url.replace(/^https?:\/\//i, '').replace(/\/$/, '');
