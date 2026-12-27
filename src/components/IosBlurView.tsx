import React from 'react';
import { View, type ViewProps } from 'react-native';

export interface IosBlurViewProps extends ViewProps {
  intensity?: number;
  tint?: string;
}

/**
 * Android & Web stub: expo-blur is excluded from Android autolinking (not used on Android)
 * so Gradle never pulls Dimezis:BlurView and Android never touches ExpoBlurView.
 */
export function IosBlurView({ style, children, ...rest }: IosBlurViewProps) {
  return (
    <View style={style} {...rest}>
      {children}
    </View>
  );
}
