---
title: Build your first app
nav_order: 3
description: Create, test, build and install a small React Native app for Vega OS.
---

# Build your first app

You'll make an app with one button that counts presses. It takes a few minutes, plus download time.

## 1. Create the project

Use a folder with **no spaces in its path**.

```bash
vega project generate --template helloWorld --name myapp --packageId com.example.myapp --outputDir myapp
```

```bash
cd myapp
npm install
```

## 2. Write the screen

Replace `src/App.tsx` with:

```tsx
import React, {useState} from 'react';
import {Pressable, StyleSheet, Text, View} from 'react-native';

export const App = () => {
  const [count, setCount] = useState(0);
  const [focused, setFocused] = useState(false);

  return (
    <View style={styles.screen}>
      <Text style={styles.title} testID="count">
        {`Pressed ${count} times`}
      </Text>
      <Pressable
        testID="button"
        hasTVPreferredFocus
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onPress={() => setCount((n) => n + 1)}
        style={[styles.button, focused && styles.buttonFocused]}>
        <Text style={styles.label}>Press OK</Text>
      </Pressable>
    </View>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#10151C',
  },
  title: {color: '#FFFFFF', fontSize: 48, marginBottom: 32},
  button: {padding: 20, borderRadius: 12, backgroundColor: '#2C3644'},
  buttonFocused: {backgroundColor: '#FF6200'},
  label: {color: '#FFFFFF', fontSize: 28},
});
```

A TV has no touch screen. The remote moves **focus** from one control to the next, so the focused one must look different. `hasTVPreferredFocus` picks where focus starts.

## 3. Test it

Replace `test/App.spec.tsx` with the code below, and delete `test/Tile.spec.tsx`, which tests a part of the template you no longer use.

```tsx
import 'react-native';
import {fireEvent, render} from '@testing-library/react-native';
import * as React from 'react';

import {App} from '../src/App';

it('counts presses', () => {
  const screen = render(<App />);
  fireEvent.press(screen.getByTestId('button'));
  expect(screen.getByTestId('count').props.children).toBe('Pressed 1 times');
});
```

```bash
npm test
```

## 4. Build it

```bash
npm run build:release
```

You get one package for each processor type:

| Package | For |
|---|---|
| `build/armv7-release/myapp_armv7.vpkg` | Fire TV Stick 4K Select |
| `build/aarch64-release/myapp_aarch64.vpkg` | 64-bit ARM devices |
| `build/x86_64-release/myapp_x86_64.vpkg` | 64-bit Intel and AMD |

## 5. Run it on the TV

```bash
vega run-app build/armv7-release/myapp_armv7.vpkg com.example.myapp.main
```

Next: [Configure the manifest](manifest.md)
