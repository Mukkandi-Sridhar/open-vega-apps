---
title: Send videos from your phone to Fire TV
description: Send videos from your phone to a Fire TV Stick over Wi-Fi. An open-source media server and video player for Vega OS, with volume boost, subtitles and resume.
image: /images/phone-page.png
---

SridharTV plays your own video files on Fire TV devices running **Vega OS**, which can't install Android apps.

[Get it on GitHub](https://github.com/Mukkandi-Sridhar/SridharTV) · [Download](https://github.com/Mukkandi-Sridhar/SridharTV/releases) · [How it works](TECHNIQUES.md)

<img src="images/phone-page.png" width="320" alt="Send to TV page on a phone, with a file picker, volume boost choices and a list of videos on the TV">

## How it works

1. **Start the server** on your computer. It prints an address.
2. **Open that address on your phone** and choose videos to send.
3. **Open Sridhar Player on the TV**, pick a video and press OK.

Videos stream over your home Wi-Fi, so they don't use the stick's storage.

## What you get

- **No phone app.** Any phone browser on the same Wi-Fi works.
- **Louder sound, still in sync.** Choose 150%, 200% or 300%.
- **MKV and AVI support.** Files are turned into MP4 for the TV automatically.
- **Subtitles**, with adjustable size and timing.
- **Resume, repeat, auto-play next and a sleep timer.**
- **Free and open source**, under the MIT license.

## What you need

A Fire TV device running Vega OS, a computer on the same Wi-Fi, Node.js, ffmpeg and Amazon's Vega SDK. It has been tested with a Mac and a Fire TV Stick 4K Select.

[Read the setup guide](https://github.com/Mukkandi-Sridhar/SridharTV#set-up)

## For developers

[Techniques](TECHNIQUES.md) explains how to stream local video to Vega OS over https, why MKV is repackaged, how to boost audio without lip-sync delay, and what didn't work.

---

Use it only on a home network you trust, because the server has no password. Not affiliated with Amazon.
