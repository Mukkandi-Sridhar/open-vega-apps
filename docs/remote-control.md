---
title: Handle the remote
nav_order: 5
description: Handle D-pad focus, remote buttons, Back and an on-screen pointer in Vega OS apps.
---

# Handle the remote

## Focus

Use `Pressable` with `onFocus` and `onBlur` for anything selectable. Make the change easy to see from across a room: a strong colour, not a thin outline.

Set `hasTVPreferredFocus` on one control per screen, so the remote always has somewhere to start.

## Other buttons

```tsx
import {useTVEventHandler} from '@amazon-devices/react-native-kepler';

useTVEventHandler((event) => {
  const released = event.eventKeyAction === 1;
  if (event.eventType === 'playpause' && released) {
    togglePlay();
  }
});
```

Each press sends an event when the button goes down and another when it comes up. **Handle only one of them**, or the action runs twice.

Names our apps use: `up`, `down`, `left`, `right`, `select`, `menu`, `playpause`, `skip_forward`, `skip_backward`.

## The Back button

Back should close the topmost thing first: a dialog, then a panel, then the screen. On the first screen, Open Browser asks for a second press so nobody leaves by accident.

## A pointer for web pages

Many websites can't be used with focus alone, so Open Browser draws a pointer that the D-pad moves. What made it feel right:

- **A tap nudges, a hold glides.** A tap moves 10 pixels. After 140 ms it starts gliding and speeds up.
- **Move it without re-rendering.** The position is an `Animated` value, so the page isn't redrawn for each step.
- **Scroll at the edges.** Pushing past the top or bottom scrolls the page.
- **Snap to nearby links.** If nothing is under the pointer, it looks up to 30 pixels around it.
- **Stop lost keys.** If a release event never arrives, movement ends after 10 seconds.

The movement code is plain functions with tests: [cursor.ts](https://github.com/Mukkandi-Sridhar/open-vega-apps/blob/main/apps/browser/src/lib/cursor.ts).

Next: [Stream video](video.md)
