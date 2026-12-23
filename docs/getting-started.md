---
title: Get started
nav_order: 2
description: Set up macOS or Linux and a Fire TV device to build Vega OS apps.
---

# Get started

## What you need

- A Mac, or a computer running Ubuntu Linux
- [Node.js](https://nodejs.org) 20 or newer
- About 20 GB of free space
- A Fire TV device running **Vega OS**, or the Vega Virtual Device
- An Amazon developer account, to turn on Developer Mode

## 1. Install the Vega SDK

Follow Amazon's [install guide](https://developer.amazon.com/docs/vega/2.0/install-vega-sdk.html). It has separate steps for macOS and Ubuntu. Then check it:

```bash
source ~/vega/env
vega --version
```

{: .note }
We built these apps on macOS. The server's tests, and the type checks and tests for all three apps, also run on Ubuntu for every change. We haven't built packages or connected a device from Linux ourselves.

## 2. Turn on Developer Mode

These steps are from Amazon's [Developer Mode guide](https://developer.amazon.com/docs/vega/2.0/developer-mode).

1. On the TV, open **Settings > My Fire TV > About**.
2. Select the device name and press the centre button seven times.
3. Go back, then open **Developer options > Developer Mode** and choose **Continue**. The TV shows a six-character code.
4. On your computer, sign in and enter the code:

   ```bash
   vega devmode login
   vega devmode enable-device --code YOUR-CODE
   ```

The device restarts.

## 3. Connect the device

Connect it to your computer with a USB cable that carries data, then run:

```bash
vega device list
```

No device? Start the virtual one instead:

```bash
vega virtual-device start
```

## Which devices run Vega OS?

Check your model on Amazon's [device specifications](https://developer.amazon.com/docs/device-specs/device-specifications-fire-tv-streaming-media-player.html) page. We tested on the Fire TV Stick 4K Select.

**Alexa devices**, such as Echo Show, aren't covered here. We haven't tested any, and the Amazon setup guides we used describe only Fire TV.

Next: [Build your first app](first-app.md)
