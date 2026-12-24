<div align="center">

<img src="docs/assets/logo.svg" width="96" alt="Open Vega Apps logo">

# Open Vega Apps: open-source apps for Fire TV on Vega OS

**Install, study and build your own apps for the Fire TV Stick 4K Select and other Fire TV devices that run Vega OS.**

[![CI](https://github.com/Mukkandi-Sridhar/open-vega-apps/actions/workflows/ci.yml/badge.svg)](https://github.com/Mukkandi-Sridhar/open-vega-apps/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Mukkandi-Sridhar/open-vega-apps?include_prereleases)](https://github.com/Mukkandi-Sridhar/open-vega-apps/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Vega OS 2.0](https://img.shields.io/badge/Vega%20OS-2.0-ff8a1f.svg)](https://mukkandi-sridhar.github.io/open-vega-apps/getting-started.html)

[**Documentation**](https://mukkandi-sridhar.github.io/open-vega-apps/) · [**Download apps**](https://github.com/Mukkandi-Sridhar/open-vega-apps/releases) · [Build your first app](https://mukkandi-sridhar.github.io/open-vega-apps/first-app.html) · [Troubleshooting](https://mukkandi-sridhar.github.io/open-vega-apps/troubleshooting.html)

</div>

Vega OS is Amazon's Linux-based system for newer Fire TV devices. It isn't Android, so **APK files don't install on it** and the usual ways of sideloading Android apps don't work. Apps have to be built for Vega OS instead.

This project gives you:

- **Three working apps**: a video player, a web browser and a volume checker
- **A small media server** for macOS and Linux that streams videos from your phone to your TV
- **Step-by-step guides** for making your own Vega OS app with React Native
- **Notes from a real device**, including what didn't work

## Contents

- [Apps](#apps)
- [Install an app on your Fire TV](#install-an-app-on-your-fire-tv)
- [Send videos from your phone to Fire TV](#send-videos-from-your-phone-to-fire-tv)
- [Build your own Vega OS app](#build-your-own-vega-os-app)
- [Guides](#guides)
- [Tested devices](#tested-devices)
- [FAQ](#faq)
- [Contributing](#contributing)

## Apps

| | App | What it does |
|---|---|---|
| <img src="apps/player/assets/image/icon.png" width="44" alt="Open Player icon"> | [**Open Player**](https://mukkandi-sridhar.github.io/open-vega-apps/apps/open-player.html) | Video player for your own files, with subtitles, resume, audio tracks and volume boost up to 300% |
| <img src="apps/browser/assets/image/icon.png" width="44" alt="Open Browser icon"> | [**Open Browser**](https://mukkandi-sridhar.github.io/open-vega-apps/apps/open-browser.html) | Web browser with a pointer you move with the remote, tabs, bookmarks and basic ad blocking |
| <img src="apps/volume/assets/image/icon.png" width="44" alt="Volume Doctor icon"> | [**Volume Doctor**](https://mukkandi-sridhar.github.io/open-vega-apps/apps/volume-doctor.html) | Diagnostic app that shows whether apps may read or change the system volume |

## Install an app on your Fire TV

You need a Fire TV device running Vega OS, a computer with Amazon's free [Vega SDK](https://developer.amazon.com/docs/vega/2.0/install-vega-sdk.html), and a USB cable. An Amazon developer account is needed to turn on Developer Mode. [Get started](https://mukkandi-sridhar.github.io/open-vega-apps/getting-started.html) covers each step.

1. Turn on Developer Mode on the TV.
2. Download a `.vpkg` package from [Releases](https://github.com/Mukkandi-Sridhar/open-vega-apps/releases). The Fire TV Stick 4K Select uses `armv7`.
3. Connect the device by USB and install the package:

   ```bash
   vega device install-app --packagePath openplayer_armv7.vpkg
   ```

## Send videos from your phone to Fire TV

Open Player works with **Send to TV**, a small server that runs on your computer. Videos stream over your home Wi-Fi, so they don't use the TV's storage.

```bash
git clone https://github.com/Mukkandi-Sridhar/open-vega-apps.git
```

```bash
open-vega-apps/server/start.sh
```

Open the address it prints on your phone and choose a video. No phone app is needed.

- Converts MKV, AVI and other formats to MP4 for the TV
- Makes sound louder without lip-sync delay
- Needs [Node.js](https://nodejs.org) 20 or newer and [ffmpeg](https://ffmpeg.org), with no npm packages

The server has no password, so use it only on a home network you trust. [Full setup and settings](https://mukkandi-sridhar.github.io/open-vega-apps/apps/open-player.html)

<img src="docs/images/phone-page.png" width="300" alt="Phone web page for sending videos to a Fire TV Stick, with volume boost choices and a list of videos">

## Build your own Vega OS app

With the Vega SDK installed, create a project in a folder with no spaces in its path:

```bash
vega project generate --template helloWorld --name myapp --packageId com.example.myapp --outputDir myapp
```

Then build it:

```bash
cd myapp && npm install && npm run build:release
```

And run it on your TV:

```bash
vega run-app build/armv7-release/myapp_armv7.vpkg com.example.myapp.main
```

Vega OS apps can be written in **React Native** and TypeScript. [Build your first app](https://mukkandi-sridhar.github.io/open-vega-apps/first-app.html) explains each step, with a small example you can change.

## Guides

| Guide | What you'll learn |
|---|---|
| [Get started](https://mukkandi-sridhar.github.io/open-vega-apps/getting-started.html) | Set up macOS or Linux and turn on Developer Mode |
| [Build your first app](https://mukkandi-sridhar.github.io/open-vega-apps/first-app.html) | Create, test and install a React Native app |
| [Configure the manifest](https://mukkandi-sridhar.github.io/open-vega-apps/manifest.html) | Set the name, icon and services in `manifest.toml` |
| [Handle the remote](https://mukkandi-sridhar.github.io/open-vega-apps/remote-control.html) | Focus, buttons, Back and an on-screen pointer |
| [Stream video](https://mukkandi-sridhar.github.io/open-vega-apps/video.html) | Play local files over https, with seeking |
| [Work with audio](https://mukkandi-sridhar.github.io/open-vega-apps/audio.html) | Boost sound, and know what's off limits |
| [Debug on a device](https://mukkandi-sridhar.github.io/open-vega-apps/debugging.html) | Read logs and find the real cause of a problem |
| [Test and release](https://mukkandi-sridhar.github.io/open-vega-apps/release.html) | Run checks on GitHub and share a `.vpkg` |
| [Troubleshooting](https://mukkandi-sridhar.github.io/open-vega-apps/troubleshooting.html) | Fix common build, install and video errors |

## Tested devices

| Device or system | Status |
|---|---|
| Fire TV Stick 4K Select, Vega OS 2.0 | Earlier builds of all three apps ran on it. The current packages haven't been tried on a device yet. |
| macOS | Used to build the apps and run the server |
| Linux (Ubuntu) | Runs the automated tests for the server and all three apps. Building packages there is untested. |
| Other Fire TV devices | Untested. [Tell us how it went](https://github.com/Mukkandi-Sridhar/open-vega-apps/issues/new/choose). |

## FAQ

### Can I sideload apps on a Fire TV Stick with Vega OS?

Not Android ones. You can install apps built for Vega OS, in the `.vpkg` format, once Developer Mode is on.

### Can I install an APK on the Fire TV Stick 4K Select?

No. It runs Vega OS, which isn't based on Android.

### How do I know if my Fire TV runs Vega OS?

Find your model on Amazon's [device specifications](https://developer.amazon.com/docs/device-specs/device-specifications-fire-tv-streaming-media-player.html) page. It lists the operating system for each one.

### How do I play MKV files on a Vega OS Fire TV?

Send them through [Send to TV](https://mukkandi-sridhar.github.io/open-vega-apps/apps/open-player.html). It repackages them as MP4, and H.264 and HEVC video keeps its original quality.

### How can I make Fire TV volume louder?

Open Player can boost your own videos up to 300% and keep the sound in sync. It can't make other apps louder.

### Why won't my video play from an http address?

The Vega OS video player refuses plain `http://`. [Stream video](https://mukkandi-sridhar.github.io/open-vega-apps/video.html) shows how to serve files over https at home.

### Do these apps work on older, Android-based Fire TV Sticks?

No. They are only for Vega OS.

### Is this an official Amazon project?

No. It is an independent community project.

## Contributing

Bug reports, device test results and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md), and report security problems [privately](SECURITY.md).

If this project helped you, a star helps other Fire TV owners find it.

## License

[MIT](LICENSE). Not affiliated with or endorsed by Amazon or Brave. Fire TV and Vega are trademarks of Amazon.com, Inc. or its affiliates.
