# Contributing

Thanks for helping. Bug reports, device test results, documentation fixes and code are all welcome. Please be kind and respectful to everyone here.

## Good ways to help

- Try it on another Vega OS device and tell us what happened
- Test the server on Windows or Linux
- Add a photo or screenshot of the TV app
- Fix something from [Known limits](README.md#known-limits)

## Working on the code

The server needs only Node.js 20 or newer, plus ffmpeg:

```bash
node sender/server.js
node --test sender/test/server.test.js
```

The TV app's checks run without a TV or the Vega SDK:

```bash
cd player
npm ci
npx tsc --noEmit
npm test
npx eslint src test --ext .ts,.tsx --quiet
```

You need the Vega SDK only to build and install the app.

## Pull requests

1. For a large change, open an issue first so we can agree on the approach.
2. Keep each pull request to one topic.
3. Add a test when you fix a bug or add behaviour.
4. Say which device you tested on, or that you couldn't test on one.

Please keep the server free of npm packages. Never commit certificates, videos or your own network addresses.

[Techniques](docs/TECHNIQUES.md) explains why things are built the way they are.
