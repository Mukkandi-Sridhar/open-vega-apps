<div align="center">

<img src="docs/assets/logo.svg" width="96" alt="Open Vega Apps logo">

# Open Vega Apps

**Open-source apps and practical guides for building on Vega OS, the Linux-based system on newer Fire TV devices.**

[![CI](https://github.com/Mukkandi-Sridhar/open-vega-apps/actions/workflows/ci.yml/badge.svg)](https://github.com/Mukkandi-Sridhar/open-vega-apps/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/Mukkandi-Sridhar/open-vega-apps?include_prereleases)](https://github.com/Mukkandi-Sridhar/open-vega-apps/releases)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

[**Documentation**](https://mukkandi-sridhar.github.io/open-vega-apps/) · [Get started](https://mukkandi-sridhar.github.io/open-vega-apps/getting-started.html) · [Download](https://github.com/Mukkandi-Sridhar/open-vega-apps/releases) · [Contributing](CONTRIBUTING.md)

</div>

Vega OS doesn't run Android apps, so apps have to be built for it. This project has working ones to use and learn from, along with guides that say what did and didn't work on a real device.

## Apps

| | App | What it does |
|---|---|---|
| <img src="apps/player/assets/image/icon.png" width="40" alt=""> | [**Open Player**](apps/player) | Plays videos sent from your phone, with volume boost, subtitles and resume |
| <img src="apps/browser/assets/image/icon.png" width="40" alt=""> | [**Open Browser**](apps/browser) | Browses the web with a pointer you move with the remote |
| <img src="apps/volume/assets/image/icon.png" width="40" alt=""> | [**Volume Doctor**](apps/volume) | Shows whether an app may read or change the system volume |
| | [**Send to TV**](server) | The macOS and Linux server that streams to Open Player. No npm packages. |

<img src="docs/images/phone-page.png" width="300" alt="Send to TV page on a phone, with a file picker, volume boost choices and a list of videos">

## Install an app

You need a Fire TV device running **Vega OS** in Developer Mode, and Amazon's [Vega SDK](https://developer.amazon.com/docs/vega/2.0/install-vega-sdk.html). [Get started](https://mukkandi-sridhar.github.io/open-vega-apps/getting-started.html) covers both.

Download a package from [Releases](https://github.com/Mukkandi-Sridhar/open-vega-apps/releases), connect the device by USB, then run:

```bash
vega device install-app --packagePath openplayer_armv7.vpkg
```

Open Player also needs the [server](https://mukkandi-sridhar.github.io/open-vega-apps/apps/open-player.html) running on your computer.

## Build your own app

1. [Set up your computer and TV](https://mukkandi-sridhar.github.io/open-vega-apps/getting-started.html)
2. [Build your first app](https://mukkandi-sridhar.github.io/open-vega-apps/first-app.html)
3. [Configure the manifest](https://mukkandi-sridhar.github.io/open-vega-apps/manifest.html)
4. [Handle the remote](https://mukkandi-sridhar.github.io/open-vega-apps/remote-control.html)
5. [Stream video](https://mukkandi-sridhar.github.io/open-vega-apps/video.html) and [work with audio](https://mukkandi-sridhar.github.io/open-vega-apps/audio.html)
6. [Debug](https://mukkandi-sridhar.github.io/open-vega-apps/debugging.html), then [test and release](https://mukkandi-sridhar.github.io/open-vega-apps/release.html)

## What has been tested

| | Status |
|---|---|
| Fire TV Stick 4K Select, Vega OS 2.0 | Earlier builds of all three apps ran on it |
| macOS | Used to build the apps and run the server |
| Linux | Server tests, and app type checks and tests, run on Ubuntu for every change. Building packages there is untested. |
| Other Fire TV devices, Alexa devices | Untested |

## FAQ

**Can I install Android APKs on a Vega OS Fire TV Stick?**
No. Vega OS isn't based on Android, so apps have to be built for it.

**How can I make Fire TV volume louder?**
Open Player can boost your own videos up to 300% and keep the sound in sync. No app here can make other apps louder.

**Do these apps work on older, Android-based Fire TV Sticks?**
No. They are only for Vega OS.

**Is this an official Amazon project?**
No. It is an independent community project.

## Contributing

Bug reports, device test results and pull requests are welcome. Start with [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems [privately](SECURITY.md).

## License

[MIT](LICENSE). Not affiliated with or endorsed by Amazon or Brave. Fire TV, Alexa and Vega are trademarks of Amazon.com, Inc. or its affiliates.
