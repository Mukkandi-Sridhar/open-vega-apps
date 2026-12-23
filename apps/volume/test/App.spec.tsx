import 'react-native';
import {fireEvent, render, waitFor} from '@testing-library/react-native';
import * as React from 'react';

import {AudioManager} from '@amazon-devices/keplerscript-audio-lib';
import {App} from '../src/App';

jest.mock('@amazon-devices/keplerscript-audio-lib', () => ({
  AudioManager: {getVolumeAsync: jest.fn(), setVolumeAsync: jest.fn()},
  AudioStatus: {STATUS_NO_ERROR: 0, STATUS_PERMISSION_DENIED: -9},
  AudioVolumeType: {VOLUME_TYPE_MEDIA: 0},
}));

const getVolume = AudioManager.getVolumeAsync as jest.Mock;
const setVolume = AudioManager.setVolumeAsync as jest.Mock;

const text = (node: {props: {children?: unknown}}) =>
  String(node.props.children);

describe('App', () => {
  beforeEach(() => {
    jest.resetAllMocks();
  });

  it('shows the current volume', async () => {
    getVolume.mockResolvedValue(42);
    const screen = render(<App />);
    await waitFor(() =>
      expect(text(screen.getByTestId('volume-value'))).toBe('42'),
    );
  });

  it('shows No Permission when reading is denied', async () => {
    getVolume.mockResolvedValue(-9);
    const screen = render(<App />);
    await waitFor(() =>
      expect(text(screen.getByTestId('volume-status'))).toContain(
        'No Permission',
      ),
    );
  });

  it('caps at 100 and confirms the applied level', async () => {
    getVolume.mockResolvedValueOnce(95).mockResolvedValueOnce(100);
    setVolume.mockResolvedValue(0);
    const screen = render(<App />);
    await waitFor(() =>
      expect(text(screen.getByTestId('volume-value'))).toBe('95'),
    );
    fireEvent.press(screen.getByTestId('up-10'));
    await waitFor(() =>
      expect(text(screen.getByTestId('volume-status'))).toContain(
        'Volume set to 100',
      ),
    );
    expect(setVolume).toHaveBeenCalledWith(0, 100);
  });

  it('reports a change the system silently ignored', async () => {
    getVolume.mockResolvedValue(50);
    setVolume.mockResolvedValue(0);
    const screen = render(<App />);
    await waitFor(() =>
      expect(text(screen.getByTestId('volume-value'))).toBe('50'),
    );
    fireEvent.press(screen.getByTestId('up-1'));
    await waitFor(() =>
      expect(text(screen.getByTestId('volume-status'))).toContain(
        'did not apply',
      ),
    );
  });
});
