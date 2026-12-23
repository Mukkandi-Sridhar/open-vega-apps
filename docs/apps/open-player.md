---
title: Open Player
nav_order: 1
description: Send videos from your phone to a Vega OS Fire TV and play them with volume boost, subtitles and resume.
parent: Apps
---

# Open Player and Send to TV

Send videos from your phone, then watch them on the TV. Files stream from your computer, so they don't use the TV's storage.

<img src="{{ site.baseurl }}/images/phone-page.png" width="320" alt="Send to TV page on a phone, with a file picker, volume boost choices and a list of videos">

## Features

- Send from any phone browser on the same Wi-Fi
- Volume boost to 150%, 200% or 300% without lip-sync delay
- MKV, AVI and other formats turned into MP4 for you
- Subtitles with adjustable size and timing
- Resume, repeat, auto-play next, sleep timer and audio track switching

## Set up

**1. Start the server.** You need Node.js 20 or newer and ffmpeg. Use `brew install ffmpeg` on a Mac, or `sudo apt install ffmpeg` on Ubuntu.

```bash
git clone https://github.com/Mukkandi-Sridhar/open-vega-apps.git
```

```bash
open-vega-apps/server/start.sh
```

It downloads an https certificate the first time and keeps the computer awake while it runs. On a Mac you can double-click **Start Server.command** instead.

**2. Install the TV app.** Download the package from [Releases](https://github.com/Mukkandi-Sridhar/open-vega-apps/releases), then run:

```bash
vega device install-app --packagePath openplayer_armv7.vpkg
```

**3. Watch.** On your phone, open the address the server prints and send a video. On the TV, open Open Player and enter the same address, or choose **Auto-find**.

## Settings

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8090` | Web page and API. The TV app always looks for `8090`. |
| `HTTPS_PORT` | `8443` | Video streaming to the TV |
| `MEDIA_DIR` | `~/Movies/SendToTV`, or `~/Videos/SendToTV` on Linux | Where videos are kept |

## Security

The server has no password, so it is for trusted home networks only. These measures protect against websites and bad requests, not against people on your Wi-Fi.

| Risk | Protection |
|---|---|
| A website you visit sends commands to the server | Requests with another site's `Origin` are refused |
| DNS rebinding, where a site's name is pointed at your computer | Unknown `Host` names are refused |
| A file name that escapes the media folder | Names are reduced to a plain file name and checked |
| Unwanted file types | Only video, audio and subtitle extensions are accepted |
| A malformed address or failed read crashing the server | Both are handled for that request alone |

The local-ip.sh private key is public. It satisfies the TV's https check but gives no real secrecy. It is downloaded during setup and never committed.

Several of these are covered by [server.test.js](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/server/test/server.test.js).

## Known limits

- Playback speed is in the menu, but the stick may ignore it. The app detects that and returns to normal speed.
- Converted originals stay in `.send-to-tv/originals` inside the media folder. Delete them when you need the space.
- The computer must stay on and awake while you watch.

How it works: [Stream video](../video.md) and [Work with audio](../audio.md).
