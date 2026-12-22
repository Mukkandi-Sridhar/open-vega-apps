import * as React from 'react';
import {useState} from 'react';
import {Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle} from 'react-native';

export const C = {
  bg: '#0d1015',
  panel: '#161b22',
  panel2: '#1f262f',
  line: '#2b333d',
  text: '#f1f4f7',
  dim: '#9aa5b1',
  accent: '#ff8a1f',
  ok: '#3ecf8e',
  bad: '#ff5d5d',
};

interface FocusButtonProps {
  label?: string;
  sub?: string;
  onPress?: () => void;
  onFocus?: () => void;
  onBlur?: () => void;
  preferred?: boolean;
  style?: StyleProp<ViewStyle>;
  textStyle?: StyleProp<TextStyle>;
  active?: boolean;
  children?: React.ReactNode;
  testID?: string;
  disabled?: boolean;
}

/** A remote-friendly button: clear orange outline and lift when focused. */
export const FocusButton = ({
  label,
  sub,
  onPress,
  onFocus,
  onBlur,
  preferred,
  style,
  textStyle,
  active,
  children,
  testID,
  disabled,
}: FocusButtonProps) => {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      testID={testID}
      disabled={disabled}
      hasTVPreferredFocus={preferred}
      onPress={onPress}
      onFocus={() => {
        setFocused(true);
        onFocus?.();
      }}
      onBlur={() => {
        setFocused(false);
        onBlur?.();
      }}
      style={[
        s.btn,
        active && s.active,
        focused && s.focused,
        disabled && s.disabled,
        style,
      ]}>
      {children ?? (
        <View style={s.center}>
          {label ? (
            <Text style={[s.label, focused && s.labelFocused, textStyle]} numberOfLines={1}>
              {label}
            </Text>
          ) : null}
          {sub ? (
            <Text style={[s.sub, focused && s.subFocused]} numberOfLines={1}>
              {sub}
            </Text>
          ) : null}
        </View>
      )}
    </Pressable>
  );
};

export const s = StyleSheet.create({
  btn: {
    backgroundColor: C.panel2,
    borderRadius: 12,
    borderWidth: 3,
    borderColor: 'transparent',
    paddingVertical: 12,
    paddingHorizontal: 20,
    justifyContent: 'center',
  },
  active: {borderColor: C.line, backgroundColor: '#2a323c'},
  focused: {
    borderColor: C.accent,
    backgroundColor: '#3a2a1a',
    transform: [{scale: 1.06}],
  },
  disabled: {opacity: 0.4},
  center: {alignItems: 'center'},
  label: {color: C.text, fontSize: 24, fontWeight: '600'},
  labelFocused: {color: '#ffffff'},
  sub: {color: C.dim, fontSize: 18, marginTop: 2},
  subFocused: {color: '#ffd2a8'},
});
