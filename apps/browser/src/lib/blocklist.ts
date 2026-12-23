import {hostOf} from './url';

// Well-known ad, tracker and pop-under domains. A page, frame, script or
// background request to one of these (or a subdomain) is not loaded.
export const BLOCKED_DOMAINS = [
  'adform.net',
  'admixer.net',
  'adroll.com',
  'adskeeper.com',
  'adtelligent.com',
  'advertising.com',
  'bidswitch.net',
  'clickadu.com',
  'contextweb.com',
  'demdex.net',
  'galaxyadsrv.com',
  'hilltopads.net',
  'imasdk.googleapis.com',
  'mgid.com',
  'monetag.com',
  'onclkds.com',
  'outbrainimg.com',
  'popmyads.com',
  'revcontent.com',
  'richpush.co',
  'sharethrough.com',
  'smartadserver.com',
  'spotxchange.com',
  'teads.tv',
  'tradedoubler.com',
  'undertone.com',
  'yandexadexchange.net',
  'zemanta.com',
  'doubleclick.net',
  'googlesyndication.com',
  'googleadservices.com',
  'google-analytics.com',
  'googletagservices.com',
  'adservice.google.com',
  'adnxs.com',
  'adsrvr.org',
  'amazon-adsystem.com',
  'criteo.com',
  'criteo.net',
  'taboola.com',
  'outbrain.com',
  'scorecardresearch.com',
  'quantserve.com',
  'moatads.com',
  'pubmatic.com',
  'rubiconproject.com',
  'openx.net',
  'casalemedia.com',
  'yieldmo.com',
  'media.net',
  'zedo.com',
  'popads.net',
  'popcash.net',
  'propellerads.com',
  'adsterra.com',
  'exoclick.com',
  'juicyads.com',
  'trafficjunky.net',
  'hotjar.com',
  'mixpanel.com',
  'facebook.net',
];

export const isBlocked = (url: string): boolean => {
  const host = hostOf(url);
  if (!host) {
    return false;
  }
  return BLOCKED_DOMAINS.some(
    (domain) => host === domain || host.endsWith(`.${domain}`),
  );
};
