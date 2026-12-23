---
title: Debug on a device
nav_order: 8
description: Commands and habits for debugging Vega OS apps on a Fire TV device.
---

# Debug on a device

## Useful commands

| Task | Command |
|---|---|
| List devices | `vega device list` |
| Install and open an app | `vega run-app PACKAGE.vpkg APP-ID` |
| Open an installed app | `vega device launch-app --appName com.example.app.main` |
| Watch the log | `vega device start-log-stream` |
| Run a command on the device | `vega device run-cmd --command "uname -m"` |
| Remove an app | `vega device uninstall-app --appName com.example.app.main` |

Run `vega device --help` for the full list. To work without a cable, see Amazon's guide to [connecting over Wi-Fi](https://developer.amazon.com/docs/vega/2.0/vda-over-tcpip).

## What we learned

- **Use a path without spaces.** An SDK build tool failed when the project path contained one.
- **Check the processor type.** `vega device run-cmd --command "uname -m"` returned `armv7l` on our stick, which needs the `armv7` package.
- **The build edits `manifest.toml`.** It removed our hand-written `[[needs.module]]` entry. The resulting app installed and ran.
- **"display server not available"** in the device log meant the stick had no active screen, not that the app had crashed. Connect it to a TV before launching.
- **Test the network from the stick.** This separates network problems from app problems:

  ```bash
  vega device run-cmd --command "curl -s http://COMPUTER-IP:8090/api/ping"
  ```

- **Log when requests start, not only when they finish.** A video request can stay open for minutes. Logging its start and byte range showed us what the player was really doing.

## Virtual device or real device?

Use the virtual device for layout and navigation. Use a real one for anything involving audio, video, memory or speed. In our tests, the virtual device allowed an audio call that the real stick refused.
