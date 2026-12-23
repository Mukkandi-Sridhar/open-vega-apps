---
title: Configure the manifest
nav_order: 4
description: Set the name, icon and system services of a Vega OS app in manifest.toml.
---

# Configure the manifest

`manifest.toml` tells Vega OS what your app is called, how to start it and which system services it wants.

## The basics

```toml
schema-version = 1

[package]
title = "My App"
icon = "@image/icon.png"
version = "0.1.0"
build-number = 1
id = "com.example.myapp"

[os.version]
min = "2.0"
target = "2.0"

[components]
[[components.interactive]]
id = "com.example.myapp.main"
runtime-module = "/com.amazon.kepler.runtime.react_native_kepler_4@IReactNativeKepler_0"
launch-type = "singleton"
categories = ["com.amazon.category.main"]
```

- **`icon`**: `@image/icon.png` means the file `assets/image/icon.png`. Ours are 512 × 512.
- **Two ids:** the package id names the app. The component id, ending in `.main` here, is the one you launch. It must match `name` in `app.json`.
- **Changing the package id makes a new app.** The old one stays installed, with its own saved data.

## Request services

Add only what your app uses. These come from the apps in this project:

| Your app needs | Service ids | Example |
|---|---|---|
| Video and audio playback | `com.amazon.media.server`, `com.amazon.mediametrics.service`, `com.amazon.mediabuffer.service`, `com.amazon.mediatransform.service`, `com.amazon.audio.stream`, `com.amazon.audio.control` | [Open Player](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/apps/player/manifest.toml) |
| Web pages | `com.amazon.webview.renderer_service` | [Open Browser](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/apps/browser/manifest.toml) |
| Text input in web pages | `com.amazon.inputmethod.service` | [Open Browser](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/apps/browser/manifest.toml) |

Each one is written like this:

```toml
[[wants.service]]
id = "com.amazon.media.server"
```

{: .warning }
Being listed in the manifest doesn't guarantee access. Our volume app requested `com.amazon.audio.control`, and the stick still refused to let it read the system volume. Some calls also need a `[[needs.privilege]]` entry, and some are reserved for system apps.

Next: [Handle the remote](remote-control.md)
