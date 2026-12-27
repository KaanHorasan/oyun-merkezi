import { useEffect, useState } from 'react';
import { Animated } from 'react-native';

/** Silinen karenin yerinde oynayan tek seferlik efekt. */
export default function ClearFx({ anim, x, y, size, children }: { anim: string; x: number; y: number; size: number; children: React.ReactNode }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 450, useNativeDriver: true }).start();
  }, [t]);
  const to = (end: number) => t.interpolate({ inputRange: [0, 1], outputRange: [1, end] });
  const transform =
    anim === 'burst'
      ? [{ scale: to(2) }]
      : anim === 'spin'
        ? [{ rotate: t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] }) }, { scale: to(0.1) }]
        : [];
  return (
    <Animated.View style={{ position: 'absolute', left: x, top: y, width: size, height: size, pointerEvents: 'none', opacity: to(0), transform }}>
      {children}
    </Animated.View>
  );
}
