# SridharTV

Send videos from your phone to a Fire TV Stick, and play them with a full-featured player. Built for the newer **Vega OS** sticks, which can't run Android apps.

```
Phone ──upload──►  Sridhar Send  ──stream over Wi-Fi──►  Sridhar Player
 (browser)         (your computer)                       (Fire TV Stick)
```

Nothing is copied to the stick, so a movie bigger than its free space still plays.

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
- The [Vega SDK](https://developer.amazon.com/docs/vega/2.0/install-vega-sdk.html), to build the TV app

## Set up

### 1. Start the server

On a Mac, double-click **`Start Sridhar Send.command`**. It downloads the https certificate the first time, keeps the Mac awake, and prints the address to use.

Or from a terminal:

```bash
cd sender
./get-cert.sh
node server.js
```

### 2. Install the TV app

Clone into a folder with **no spaces in its path**, or the Vega build fails. Connect the stick by USB, then:

```bash
cd player
npm install
npm run build:release
vega device install-app --packagePath build/armv7-release/sridharplayer_armv7.vpkg
```

Use the `aarch64` package instead if your device is 64-bit.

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

## Development

```bash
node --test sender/test/server.test.js   # server
cd player && npx tsc --noEmit && npm test   # TV app
```

Issues and pull requests are welcome.

## License

[MIT](LICENSE). Only send and play videos you have the right to use. This project is not affiliated with Amazon.
