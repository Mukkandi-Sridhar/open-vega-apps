# Contributing

Thanks for helping. Bug reports, device test results, documentation fixes and code are all welcome. Please be kind and respectful to everyone here.

## Good ways to help

- Try an app on another Vega OS device and tell us what happened
- Build an app on Linux and correct the guide where it falls short
- Add a photo or screenshot of an app on a TV
- Add an app or guide of your own

## Working on the code

Tests run without a TV or the Vega SDK. The server:

```bash
node --test server/test/server.test.js
```

An app, for example the player:

```bash
cd apps/player
npm ci
npx tsc --noEmit
npm test
npx eslint src test --ext .ts,.tsx --quiet
```

You need the Vega SDK only to build and install.

## Pull requests

1. For a large change or a new app, open an issue first so we can agree on the approach.
2. Keep each pull request to one topic.
3. Add a test when you fix a bug or add behaviour.
4. Say which device you tested on, or that you couldn't test on one.

Please keep the server free of npm packages. Never commit certificates, videos, personal pictures or your own network addresses. We don't accept apps that stream content without the right to do so.

## Writing guides

Say what you ran and what you saw. If something is a guess, call it one.
