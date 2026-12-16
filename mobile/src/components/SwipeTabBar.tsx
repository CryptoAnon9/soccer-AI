import * as Haptics from "expo-haptics";
import { BottomTabBar, type BottomTabBarProps } from "expo-router/tabs";
import { useMemo } from "react";
import { PanResponder, View } from "react-native";

/** Skipped when swiping (it opens the composer rather than a page). */
const SKIP = new Set(["post"]);

/**
 * The normal tab bar, plus: swipe left or right along it to move to the next or previous tab.
 * Taps still work as usual; the swipe only takes over once the finger moves sideways.
 */
export default function SwipeTabBar(props: BottomTabBarProps) {
  const { state, navigateToTab } = props;
  const pan = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponderCapture: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
        onPanResponderTerminationRequest: () => false,
        onPanResponderRelease: (_, g) => {
          if (Math.abs(g.dx) < 40 && Math.abs(g.vx) < 0.35) return;
          // Finger moves left -> the next tab to the right, like turning a page.
          const step = g.dx < 0 ? 1 : -1;
          let i = state.index + step;
          while (state.routes[i] && SKIP.has(state.routes[i].name)) i += step;
          const next = state.routes[i];
          if (!next) return;
          Haptics.selectionAsync().catch(() => {});
          navigateToTab(next.key);
        },
      }),
    [state, navigateToTab],
  );

  return (
    <View {...pan.panHandlers}>
      <BottomTabBar {...props} />
    </View>
  );
}
