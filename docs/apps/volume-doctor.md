---
title: Volume Doctor
nav_order: 3
description: A small Vega OS app that shows whether apps may read or change the system volume.
parent: Apps
---

# Volume Doctor

A small test app that asks Vega OS for the system volume, tries to change it, and shows exactly what the system answered.

**On our Fire TV Stick 4K Select, the system refused with "No Permission".** It is here as a diagnostic and a compact example, not as a way to make your TV louder. For that, see [Work with audio](../audio.md).

{: .note }
The SDK's linter asks for the `com.amazon.audio.privilege.settings.control` privilege, which this app doesn't declare, so `eslint` reports it as an error. Amazon's documentation says these calls are restricted to system apps, so we expect a refusal either way, but we haven't tested it. If you do, please tell us.

## Install

```bash
vega device install-app --packagePath volumedoctor_armv7.vpkg
```

## What it teaches

- **Check, don't assume.** After each change it reads the volume back, so the screen shows what really happened.
- **Explain errors.** Each code becomes a plain sentence.
- **Stay small.** The whole app is [one file](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/apps/volume/src/App.tsx), with tests for success, refusal and failure.

Got a different result on your device? [Tell us](https://github.com/Mukkandi-Sridhar/open-vega-apps/issues/new/choose).
