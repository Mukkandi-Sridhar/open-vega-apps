---
title: Home
nav_order: 1
description: Open-source apps and practical guides for building on Vega OS, the Linux-based system on newer Fire TV devices.
permalink: /
image: /images/phone-page.png
---

# Build apps for Vega OS
{: .fs-9 }

Open-source apps and tested, plain-language guides for newer Fire TV devices.
{: .fs-6 .fw-300 }

[Get started](getting-started.md){: .btn .btn-primary .mr-2 }
[View on GitHub](https://github.com/Mukkandi-Sridhar/open-vega-apps){: .btn }

---

Vega OS is Amazon's Linux-based system for newer Fire TV devices. It doesn't run Android apps, so apps have to be built for it. This project gives you working ones to learn from, plus notes on what did and didn't work on a real device.

## Learn

| Guide | What you'll do |
|---|---|
| [Get started](getting-started.md) | Set up a Mac or Linux computer and your Fire TV |
| [Build your first app](first-app.md) | Create, test and install a small app |
| [Configure the manifest](manifest.md) | Name your app and request the services it needs |
| [Handle the remote](remote-control.md) | Focus, buttons, Back and an on-screen pointer |
| [Stream video](video.md) | Play your own files over https, with seeking |
| [Work with audio](audio.md) | Boost sound, and know what's off limits |
| [Debug on a device](debugging.md) | Read logs and tell network problems from app problems |
| [Test and release](release.md) | Run checks on GitHub and share a package |

## Apps

| App | What it does | What it teaches |
|---|---|---|
| [Open Player](apps/open-player.md) | Plays videos sent from your phone | Video, subtitles, streaming, saved settings |
| [Open Browser](apps/open-browser.md) | Browses the web with a remote-controlled pointer | WebView, remote input, page scripts |
| [Volume Doctor](apps/volume-doctor.md) | Shows whether an app may change system volume | Audio API, permissions, error handling |

## How far to trust this

Device findings come from one Fire TV Stick 4K Select running Vega OS 2.0, and each guide says when something wasn't confirmed. For the official reference, use [Amazon's Vega documentation](https://developer.amazon.com/docs/vega/2.0/setup-overview).
