---
title: Stream video
nav_order: 6
description: How to stream local video to a Vega OS Fire TV over https, support seeking, and repackage MKV to MP4.
---

# Stream video
{: .no_toc }

How to get video from a home computer onto the TV. The code is in [`server`](https://github.com/Mukkandi-Sridhar/open-vega-apps/tree/main/server) and [`apps/player`](https://github.com/Mukkandi-Sridhar/open-vega-apps/tree/main/apps/player).

1. TOC
{:toc}

## Serve https on a home network

**Symptom:** the app loaded its list with `fetch()` over `http://`, but the video stayed on "Loading". The server's log showed no request for the video or the thumbnails.

**Cause:** Vega's video player checks the address first and rejects `http://`. [Other developers report](https://community.amazondeveloper.com/t/http-raw-mpeg-ts-rejected-by-videoplayer-url-mode-is-there-a-cleartext-opt-in/29862) the device log line `Got an insecure protocol/scheme http`, and that a cleartext setting in the manifest didn't help. Thumbnails also failed over `http://` and loaded over https.

**Fix:** use a certificate the TV already trusts. [local-ip.sh](https://local-ip.sh) publishes one for `*.local-ip.sh`, and its DNS turns a name into the address written inside it:

```
https://10-0-0-5.local-ip.sh:8443  →  10.0.0.5
```

Only the name lookup uses the internet. The video stays on the local network.

The server builds this name from the address the TV used to reach it, so there is nothing to configure. The app needed no change, because the server simply returns full https links in its list. See `httpsBase` and `withBase` in [server.js](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/server/server.js).

Limits: the TV needs working internet DNS, some routers block names that point to local addresses, and the certificate must be renewed. The start script renews it when it is about to expire.

## Repackage MKV to MP4

**Symptom:** a 1080p H.264/AAC MKV played for about 10 seconds, then stalled. The network was not the limit: the stick had downloaded at 4.8 MB/s, and the movie needed about 0.35 MB/s.

**Fix:** the same picture and sound repackaged as MP4 played normally. We didn't find out why the MKV stalled, and tested only that one movie, so this is a workaround rather than an explanation.

```bash
ffmpeg -i in.mkv -map 0:v:0 -map '0:a?' -c copy -sn -movflags +faststart out.mp4
```

- `-c copy` moves the existing streams across, so there is no quality loss and a full movie takes about a minute.
- `+faststart` puts the index at the front, so playback can begin before the whole file is read.
- `-tag:v hvc1` is added for HEVC, a label that some players require.
- Audio that isn't AAC (such as AC3 or DTS) is converted to AAC. Video that isn't H.264 or HEVC is re-encoded.
- MP4 can't hold every subtitle format, so the first text subtitle track is saved separately as `.vtt`.

A video appears on the TV only once it is ready. The phone page shows its progress. See `startConvert` in [server.js](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/server/server.js).

## Support byte ranges

Seeking works by asking for part of a file. The server answers `Range: bytes=START-END` with status `206` and a matching `Content-Range`, including open-ended (`100-`) and from-the-end (`-500`) forms. See `serveFile` in [server.js](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/server/server.js).

## Design of the player

Main file: [Player.tsx](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/apps/player/src/screens/Player.tsx).

- **A new player for each source.** Changing volume level creates a fresh `VideoPlayer`, restores the position on `loadedmetadata`, and shuts the old one down with `deinitialize()`.
- **Grouped seeking.** Quick presses move a target on screen, and one real seek happens 350 ms after the last press. Holding the button raises the step from 10 to 20, 30, then 60 seconds.
- **Subtitles drawn by the app.** The media library lists `addTextTrack` as unsupported, so the app reads VTT or SRT itself and finds the current line with a binary search. Size and timing are then easy to adjust. See [vtt.ts](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/apps/player/src/lib/vtt.ts).
- **Checking that a feature really works.** The library accepts a playback speed but lists it as unsupported. After a change, the app compares video time with real time for three seconds, and returns to 1× if nothing changed.
- **Resume.** The position is saved every 5 seconds and on exit, and cleared near the end.
- **Finding the computer.** Auto-find requests `/api/ping` from every address on likely home networks, 40 at a time with a 1.2-second limit. It checks the reply's app name, so another device on the same port isn't mistaken for the server. See `scanForServer` in [api.ts](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/apps/player/src/lib/api.ts).

## Design of the server

One file of plain Node.js with no npm packages: [server.js](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/server/server.js).

- **Uploads:** the phone page sends each file as the raw request body, which avoids multipart parsing and never holds the whole file in memory. Data goes to a `.part` file that is renamed only when the size matches, so a dropped connection can't leave a broken video in the list.
- **One job at a time:** ffmpeg work goes through a promise chain, so the computer stays responsive. Progress is read from the `time=` values ffmpeg prints.
- **Atomic results:** ffmpeg writes to a temporary name, and the finished file is renamed into place.
- **Cached details:** `ffprobe` results are remembered until the file's modified time changes.
