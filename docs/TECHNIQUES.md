---
title: Techniques
description: How to stream local video to a Vega OS Fire TV Stick over https, repackage MKV to MP4, and boost volume without lip-sync delay.
---

# Techniques

How SridharTV works, and what we learned getting video from a home computer to a Fire TV Stick running Vega OS.

Findings about the stick come from one Fire TV Stick 4K Select in December 2026, with Vega SDK 2.0 and `react-native-w3cmedia` 2.3.5. Other devices and later updates may behave differently. Anything we didn't confirm is marked as such.

**Contents**

- [The short version](#the-short-version)
- [Getting video onto the TV](#getting-video-onto-the-tv)
- [Louder sound without lip-sync delay](#louder-sound-without-lip-sync-delay)
- [The server](#the-server)
- [The TV player](#the-tv-player)
- [Security](#security)
- [Building and debugging on Vega OS](#building-and-debugging-on-vega-os)
- [What didn't work](#what-didnt-work)

## The short version

| Problem | What we did |
|---|---|
| Vega OS can't run Android apps | Built a native Vega app with React Native |
| The movie is bigger than the stick's free space | Stream it from a computer |
| The player refuses `http://` | Serve video over https with a public LAN certificate |
| An MKV stalled after a few seconds | Repackage to MP4 without re-encoding the picture |
| Boosting sound on the stick delays it by 0.4 s | Make a louder copy on the computer |
| Finding the computer on the network | Try each address on the local network, in batches |

## Getting video onto the TV

### Serve https on a home network

**Symptom:** the app loaded its list with `fetch()` over `http://`, but the video stayed on "Loading". The server's log showed no request for the video or the thumbnails.

**Cause:** Vega's video player checks the address first and rejects `http://`. [Other developers report](https://community.amazondeveloper.com/t/http-raw-mpeg-ts-rejected-by-videoplayer-url-mode-is-there-a-cleartext-opt-in/29862) the device log line `Got an insecure protocol/scheme http`, and that a cleartext setting in the manifest didn't help. Thumbnails also failed over `http://` and loaded over https.

**Fix:** use a certificate the TV already trusts. [local-ip.sh](https://local-ip.sh) publishes one for `*.local-ip.sh`, and its DNS turns a name into the address written inside it:

```
https://10-0-0-5.local-ip.sh:8443  →  10.0.0.5
```

Only the name lookup uses the internet. The video stays on the local network.

The server builds this name from the address the TV used to reach it, so there is nothing to configure. The app needed no change, because the server simply returns full https links in its list. See `httpsBase` and `withBase` in [server.js](https://github.com/Mukkandi-Sridhar/SridharTV/blob/main/sender/server.js).

Limits: the TV needs working internet DNS, some routers block names that point to local addresses, and the certificate must be renewed. The start script renews it when it is about to expire.

### Repackage MKV to MP4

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

A video appears on the TV only once it is ready. The phone page shows its progress. See `startConvert` in [server.js](https://github.com/Mukkandi-Sridhar/SridharTV/blob/main/sender/server.js).

### Support byte ranges

Seeking works by asking for part of a file. The server answers `Range: bytes=START-END` with status `206` and a matching `Content-Range`, including open-ended (`100-`) and from-the-end (`-500`) forms. See `serveFile` in [server.js](https://github.com/Mukkandi-Sridhar/SridharTV/blob/main/sender/server.js).

## Louder sound without lip-sync delay

An earlier project on the same stick boosted sound live with a Web Audio `GainNode` in a web view. The stick reported **410–426 ms** of delay in four attempts in a row, easily visible on faces. One earlier reading was 122 ms, but we couldn't get that again.

The boost now happens before playback. The computer makes a copy of the video with louder audio:

```bash
ffmpeg -i in.mp4 -map '0:v?' -map '0:a?' -c:v copy \
  -af "volume=2.00,alimiter=limit=0.97:attack=5:release=60:level=disabled" \
  -c:a aac -b:a 256k -movflags +faststart louder.mp4
```

- **The picture is copied**, so only the audio takes work: about two minutes for a full movie.
- **The limiter** (`alimiter`) holds back peaks that would otherwise distort.
- **`level=disabled`** turns off the limiter's automatic gain, so 200% means 200%.

| Level | Gain |
|---|---|
| 150% | +3.5 dB |
| 200% | +6 dB |
| 300% | +9.5 dB |

These are gains before limiting, so loud passages rise by less.

**Mono trap:** forcing mono to stereo with `-ac 2` cost 3 dB, so our first "200%" copy was only +3 dB. Keeping the original channel layout gave the full +6 dB.

**Surround:** 5.1 and 7.1 are mixed to stereo with the centre channel, which usually carries dialogue, weighted highest:

```
pan=stereo|FL<FC+0.75*FL+0.5*SL+0.5*BL+0.3*LFE|FR<FC+0.75*FR+0.5*SR+0.5*BR+0.3*LFE
```

The `<` scales the mix down to avoid clipping, so a fixed `volume=2.2` brings the level back up. That number is an estimate checked with a test tone, not tuned on real movies, so surround boosts may not match the table exactly.

**Switching during playback:** the original keeps playing while the copy is made. The app checks every 2.5 seconds, then reopens the louder file at the same position, with a pause of a few seconds. Each copy takes about as much disk space as the video.

## The server

One file of plain Node.js with no npm packages: [server.js](https://github.com/Mukkandi-Sridhar/SridharTV/blob/main/sender/server.js).

- **Uploads:** the phone page sends each file as the raw request body, which avoids multipart parsing and never holds the whole file in memory. Data goes to a `.part` file that is renamed only when the size matches, so a dropped connection can't leave a broken video in the list.
- **One job at a time:** ffmpeg work goes through a promise chain, so the computer stays responsive. Progress is read from the `time=` values ffmpeg prints.
- **Atomic results:** ffmpeg writes to a temporary name, and the finished file is renamed into place.
- **Cached details:** `ffprobe` results are remembered until the file's modified time changes.

## The TV player

Main file: [Player.tsx](https://github.com/Mukkandi-Sridhar/SridharTV/blob/main/player/src/screens/Player.tsx).

- **A new player for each source.** Changing volume level creates a fresh `VideoPlayer`, restores the position on `loadedmetadata`, and shuts the old one down with `deinitialize()`.
- **Grouped seeking.** Quick presses move a target on screen, and one real seek happens 350 ms after the last press. Holding the button raises the step from 10 to 20, 30, then 60 seconds.
- **Subtitles drawn by the app.** The media library lists `addTextTrack` as unsupported, so the app reads VTT or SRT itself and finds the current line with a binary search. Size and timing are then easy to adjust. See [vtt.ts](https://github.com/Mukkandi-Sridhar/SridharTV/blob/main/player/src/lib/vtt.ts).
- **Checking that a feature really works.** The library accepts a playback speed but lists it as unsupported. After a change, the app compares video time with real time for three seconds, and returns to 1× if nothing changed.
- **Resume.** The position is saved every 5 seconds and on exit, and cleared near the end.
- **Finding the computer.** Auto-find requests `/api/ping` from every address on likely home networks, 40 at a time with a 1.2-second limit. It checks the reply's app name, so another device on the same port isn't mistaken for the server. See `scanForServer` in [api.ts](https://github.com/Mukkandi-Sridhar/SridharTV/blob/main/player/src/lib/api.ts).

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

Several of these are covered by [server.test.js](https://github.com/Mukkandi-Sridhar/SridharTV/blob/main/sender/test/server.test.js).

## Building and debugging on Vega OS

- **Use a path without spaces.** An SDK build tool failed when the project path contained one.
- **Check the processor type.** `vega device run-cmd --command "uname -m"` returned `armv7l` on our stick, which needs the `armv7` package.
- **The build edits `manifest.toml`.** It removed our hand-written `[[needs.module]]` entry. The resulting app installed and ran.
- **"display server not available"** in the device log meant the stick had no active screen, not that the app had crashed. Connect it to a TV before launching.
- **Test the network from the stick.** This separates network problems from app problems:

  ```bash
  vega device run-cmd --command "curl -s http://COMPUTER-IP:8090/api/ping"
  ```

- **Log when requests start, not only when they finish.** A video request can stay open for minutes. Logging its start and byte range showed us what the player was really doing.

## What didn't work

| Tried | Result |
|---|---|
| Installing Android apps | Vega OS isn't Android and can't run APKs |
| Copying the movie to the stick | 2.6 GB file, 2.2 GB free |
| Plain `http://` video | Refused by the player |
| Streaming MKV | Stalled after a few seconds |
| Live volume boost on the stick | About 0.4 s of audio delay |
| Setting system volume from an app | Amazon's documentation reserves it for system apps |
