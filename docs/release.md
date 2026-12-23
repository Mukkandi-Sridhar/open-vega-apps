---
title: Test and release
nav_order: 9
description: Test Vega OS apps on GitHub, build packages safely and share them.
---

# Test and release

## Test without a TV

The type checker and Jest tests need only Node.js, so they run on any computer and on GitHub's Linux machines. Each of our apps is checked for every change. See [ci.yml](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/.github/workflows/ci.yml).

```bash
npx tsc --noEmit
npm test
```

Replace device features, such as the video player or volume service, with stand-ins that also **fail**. The failures are what users will meet.

## Before you share a package

1. **Build from a neutral folder.** The compiled app contains the full path it was built in, which can include your name. We build in a temporary folder and search the package for our own paths.
2. **Raise `build-number`** in the manifest.
3. **Look inside.** The package is a compressed archive:

   ```bash
   mkdir check
   tar xf build/armv7-release/myapp_armv7.vpkg -C check
   ```

4. **Check for private details:** addresses, keys, account names and personal pictures, including the icon.
5. **Publish a checksum** so people can confirm their download:

   ```bash
   shasum -a 256 *.vpkg > SHA256SUMS.txt
   ```

## How people install it

A package shared on GitHub can be installed only on a device in Developer Mode:

```bash
vega device install-app --packagePath myapp_armv7.vpkg
```

To reach everyone else, submit it to the Amazon Appstore. We haven't done this, so follow Amazon's documentation for that step.
