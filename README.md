<div align="center">

<img src="player/assets/image/icon.png" width="96" alt="SridharTV app icon">

# SridharTV

**Send videos from your phone to a Fire TV Stick over Wi-Fi, and play them with louder sound, subtitles and resume.**

An open-source media server and video player for Fire TV devices running **Vega OS**.

[![CI](https://github.com/Mukkandi-Sridhar/SridharTV/actions/workflows/ci.yml/badge.svg)](https://github.com/Mukkandi-Sridhar/SridharTV/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Mukkandi-Sridhar/SridharTV?include_prereleases)](https://github.com/Mukkandi-Sridhar/SridharTV/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[Website](https://mukkandi-sridhar.github.io/SridharTV/) · [Set up](#set-up) · [FAQ](#faq) · [Techniques](docs/TECHNIQUES.md) · [Contributing](CONTRIBUTING.md)

<img src="docs/images/phone-page.png" width="320" alt="Send to TV page on a phone, with a file picker, volume boost choices and a list of videos on the TV">

</div>

## What it does

Newer Fire TV Sticks run Vega OS, which can't install Android apps. SridharTV gives them a way to play your own video files:

```
Phone ──upload──►  Sridhar Send  ──stream over Wi-Fi──►  Sridhar Player
 (browser)         (your computer)                       (Fire TV Stick)
```

Videos stream from your computer, so a movie bigger than the stick's free space still plays.

| Folder | What it is |
|---|---|
| [`sender/`](sender) | **Sridhar Send**, a small Node.js server with no npm packages. It receives files from your phone and streams them to the TV. |
| [`player/`](player) | **Sridhar Player**, the Vega OS app (React Native) for the TV. |

## Features

**Sending**
- Upload from any phone browser on the same Wi-Fi. No phone app needed.
- MKV, AVI and other formats are turned into MP4 automatically, because the stick's player stalled on MKV over the network. H.264 and HEVC video is copied, not re-encoded, so quality stays the same.
- Text subtitles inside a file are kept. You can also send `.srt`, `.vtt` or `.ass` files; give them the same name as the video.

**Playing**
- Volume boost to 150%, 200% or 300% without lip-sync delay
- Resume, next/previous, repeat, auto-play next, sleep timer
- Hold ◀ ▶ to seek faster
- Fit, fill, stretch or original size
- Subtitle size and timing
- Audio track switching
- Remove videos with the remote; they go to the Mac's Trash

## Requirements

- A Fire TV device running **Vega OS**, with Developer Mode on
- A computer on the same Wi-Fi. Developed on macOS; the server is plain Node.js, but other systems are untested.
- [Node.js](https://nodejs.org) 20 or newer
- [ffmpeg](https://ffmpeg.org) (`brew install ffmpeg`)
- The [Vega SDK](https://developer.amazon.com/docs/vega/2.0/install-vega-sdk.html), to install the TV app

## Set up

### 1. Start the server

```bash
git clone https://github.com/Mukkandi-Sridhar/SridharTV.git
```

On a Mac, double-click **`Start Sridhar Send.command`**. It downloads the https certificate the first time, keeps the Mac awake, and prints the address to use.

Or from a terminal:

```bash
cd sender
./get-cert.sh
node server.js
```

### 2. Install the TV app

Download the package from [Releases](https://github.com/Mukkandi-Sridhar/SridharTV/releases) and connect the stick to your computer by USB. Then:

```bash
vega device install-app --packagePath sridharplayer_armv7.vpkg
```

The Fire TV Stick 4K Select uses `armv7`. For a 64-bit device, use `aarch64`.

<details>
<summary>Or build it yourself</summary>

Clone into a folder with **no spaces in its path**, or the Vega build fails.

```bash
cd player
npm install
npm run build:release
vega device install-app --packagePath build/armv7-release/sridharplayer_armv7.vpkg
```

</details>

### 3. Watch

1. On your phone, open the address the server printed, such as `http://192.168.1.20:8090`, and send a video.
2. On the TV, open **Sridhar Player**. The first time, type the same address or choose **Auto-find**.
3. Pick a video and press OK.

## Settings

Set these as environment variables when starting the server.

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `8090` | Web page and API. The TV app always looks for `8090`. |
| `HTTPS_PORT` | `8443` | Video streaming to the TV |
| `MEDIA_DIR` | `~/Movies/SridharTV` | Where videos are kept |

## How it works

For the full story, including what didn't work, read **[Techniques](docs/TECHNIQUES.md)**.

**Why https?** Vega's video player refuses plain `http://` addresses. A home computer can't normally get a trusted certificate, so the server uses the public one from [local-ip.sh](https://local-ip.sh): `10-0-0-5.local-ip.sh` resolves to `10.0.0.5`, so video stays on your own network.

**Why make louder copies?** Boosting sound live on the stick delayed it by about 0.4 seconds. The computer makes a copy with louder audio and a limiter instead, and the player switches to it at the same point in the video. The first time takes a minute or two for a full movie.

## Security

Use this only on a home network you trust.

- **There is no password.** Anyone on your Wi-Fi can view, add and remove videos.
- **The local-ip.sh private key is public**, by design. It satisfies the TV's https requirement but doesn't keep traffic secret from others on your network.
- Never forward these ports to the internet.

## Known limits

- Tested on one device, a Fire TV Stick 4K Select.
- Playback speed is in the menu, but the stick may ignore it. The app detects that and returns to normal speed.
- Converted originals stay in `MEDIA_DIR/.sridhar/originals`. Delete them when you need the space.
- The computer must stay on and awake while you watch.

## FAQ

**Can I install Android APKs on a Vega OS Fire TV Stick?**
No. Vega OS isn't based on Android. Apps have to be built for Vega, as this one is.

**Does the movie get copied to the Fire TV Stick?**
No. It streams from your computer, which must stay on and on the same Wi-Fi.

**Do I need an app on my phone?**
No. Open the server's address in your phone's browser and choose your videos.

**Can it play MKV files?**
Yes. The server repackages them as MP4 first. H.264 and HEVC video keeps its original quality.

**How can I make Fire TV volume louder?**
Choose 150%, 200% or 300% when you send a video, or while watching. The louder copy is made on your computer, so sound stays in sync.

**Does it work on older, Android-based Fire TV Sticks?**
No. The TV app is only for Vega OS.

**Why does the video stay on "Loading"?**
Check that the server printed `https for the TV player: on`. If not, run `sender/get-cert.sh` and restart it.

## Development

```bash
node --test sender/test/server.test.js   # server
cd player && npx tsc --noEmit && npm test   # TV app
```

Issues and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). Only send and play videos you have the right to use. This project is not affiliated with Amazon. Fire TV and Vega are trademarks of Amazon.com, Inc. or its affiliates.
