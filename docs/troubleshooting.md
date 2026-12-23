---
title: Troubleshooting
nav_order: 10
description: Fixes for common Vega OS build, install, video and network problems.
---

# Troubleshooting

| What you see | Likely cause | Try |
|---|---|---|
| `vega: command not found` | The SDK isn't on your path | Run `source ~/vega/env` |
| "No devices found" | The device is asleep, unplugged, or Developer Mode is off | Wake the TV, reconnect USB, then run `vega device list` |
| Build fails with an odd path error | A space in the project path | Move the project to a path without spaces |
| Package won't install | Wrong processor type | Check with `uname -m`, as shown in [Debug](debugging.md) |
| "display server not available" in the log | The stick has no active screen | Connect it to a TV before launching |
| Video stays on "Loading" | The address uses `http://` | Serve it over https, as shown in [Stream video](video.md) |
| Video plays for a few seconds, then stops | MKV over the network, in our case | Repackage it as MP4 |
| Web page won't open | The address uses `http://` | Use `https://` |
| System volume can't be changed | Reserved for system apps | See [Work with audio](audio.md) |

## Dead ends

Things we tried, so you don't have to.

| Tried | Result |
|---|---|
| Installing Android apps | Vega OS isn't Android and can't run APKs |
| Copying the movie to the stick | 2.6 GB file, 2.2 GB free |
| Plain `http://` video | Refused by the player |
| Streaming MKV | Stalled after a few seconds |
| Live volume boost on the stick | About 0.4 s of audio delay |
| Setting system volume from an app | Amazon's documentation reserves it for system apps |
