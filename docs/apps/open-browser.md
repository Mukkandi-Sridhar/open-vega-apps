---
title: Open Browser
nav_order: 2
description: An open-source web browser for Vega OS Fire TV with a remote-controlled pointer.
parent: Apps
---

# Open Browser

A web browser you control with the Fire TV remote. It uses the web engine built into Vega OS and searches with Brave Search. It isn't made by or connected with Brave.

## Features

- A pointer you move with the D-pad. Press OK to click.
- Address bar, up to six tabs, bookmarks and history
- Blocks a list of common ad domains, pop-ups and unexpected redirects
- Private mode, page zoom, dark mode and desktop sites
- Optional volume boost for a video

| Button | Does |
|---|---|
| D-pad | Moves the pointer |
| OK | Clicks |
| Play/Pause | Switches between pointer and scrolling |
| Fast-forward, Rewind | Scrolls a page down or up |
| Menu | Opens options |

## Install

```bash
vega device install-app --packagePath openbrowser_armv7.vpkg
```

## What it teaches

- **One web view for all tabs.** A new web view for each page used too much memory on the stick. Only the open tab is live, and the others remember their address.
- **Pages must use https.** The stick refuses `http://`, so the app switches those addresses to `https://`.
- **Talking to a page.** The app injects small scripts for clicking, scrolling and typing, and the page replies with messages. See [inject.ts](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/apps/browser/src/lib/inject.ts).
- **Never stuck.** After 30 seconds the app stops waiting for a slow page. A page that fails gets one quiet retry, then a message with a Retry button.

## Known limits

- The ad list is short and fixed. It isn't a full ad blocker.
- The volume boost delays sound by about 0.4 seconds on our stick, so it turns itself off unless you choose **Boost anyway**.
- Protected video is enabled, but we haven't confirmed that any subscription service plays.
- Turning private mode off signs you out of every website, not only those opened in private mode.
