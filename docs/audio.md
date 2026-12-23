---
title: Work with audio
nav_order: 7
description: What a Vega OS app can and cannot do with volume, and how to boost audio without lip-sync delay.
---

# Work with audio

## What an app can control

| Goal | Result |
|---|---|
| Change your own player's volume, up to 100% | Works |
| Read or set the system volume | Refused on our stick with "No Permission". Amazon's SDK documentation reserves it for system apps. We didn't try declaring the `com.amazon.audio.privilege.settings.control` privilege it names. |
| Make another app louder | We found no way to do this |
| Go above 100% in your own app | Works, with a trade-off described below |

[Volume Doctor](apps/volume-doctor.md) shows the system volume result on your own device. On the Vega Virtual Device, reading the volume worked and setting it failed with error -8. **Test audio on a real device**, because the two behave differently.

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
