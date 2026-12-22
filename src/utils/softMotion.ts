import { Easing, LayoutAnimation, Platform } from 'react-native';

export const APPLE_EASE = Easing.bezier(0.22, 1, 0.36, 1);

/**
 * Triggers a silky native layout reflow animation (list reorder, accordion expand/collapse,
 * conditional form field reveal) on iOS & Android without blocking the JS thread.
 */
export function triggerSoftLayout(duration: number = 280): void {
  if (Platform.OS === 'web') return;
  LayoutAnimation.configureNext({
    duration,
    create: {
      type: LayoutAnimation.Types.easeInEaseOut,
      property: LayoutAnimation.Properties.opacity,
    },
    update: {
      type: LayoutAnimation.Types.easeInEaseOut,
    },
    delete: {
      type: LayoutAnimation.Types.easeInEaseOut,
      property: LayoutAnimation.Properties.opacity,
    },
  });
}
