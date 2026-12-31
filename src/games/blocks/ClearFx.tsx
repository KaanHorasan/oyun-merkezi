import { useEffect, useState } from 'react';
import { Animated } from 'react-native';

type Props = { anim: string; x: number; y: number; size: number; children: React.ReactNode; delay?: number };

/** Silinen karenin yerinde oynayan tek seferlik efekt. */
export default function ClearFx({ anim, x, y, size, children, delay = 0 }: Props) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration: 550, delay, useNativeDriver: true }).start();
  }, [t, delay]);
  const range = (a: number, b: number) => t.interpolate({ inputRange: [0, 1], outputRange: [a, b] });
  const turn = (deg: number) => t.interpolate({ inputRange: [0, 1], outputRange: ['0deg', `${deg}deg`] });
  const box = { position: 'absolute', left: x, top: y, width: size, height: size, pointerEvents: 'none', opacity: range(1, 0) } as const;

  // Parçalanma: 4 küçük kopya köşelere saçılır
  if (anim === 'shatter') {
    return (
      <>
        {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dy]) => (
          <Animated.View key={`${dx}${dy}`} style={[box, { transform: [{ translateX: range(0, dx * size) }, { translateY: range(0, dy * size) }, { rotate: turn(dx * 180) }, { scale: 0.45 }] }]}>
            {children}
          </Animated.View>
        ))}
      </>
    );
  }
  if (anim === 'fade') {
    const at = (out: number[]) => t.interpolate({ inputRange: [0, 0.4, 1], outputRange: out });
    return <Animated.View style={[box, { opacity: at([1, 1, 0]), transform: [{ scale: at([1, 1.25, 0.1]) }] }]}>{children}</Animated.View>;
  }
  const transform =
    anim === 'burst' ? [{ scale: range(1, 2) }]
    : anim === 'spin' ? [{ rotate: turn(360) }, { scale: range(1, 0.1) }]
    : anim === 'rise' ? [{ translateY: range(0, -size * 2.5) }, { scale: range(1, 1.3) }]
    : anim === 'fall' ? [{ translateY: range(0, size * 3) }, { rotate: turn(100) }]
    : anim === 'flip' ? [{ perspective: 400 }, { rotateX: turn(540) }]
    : [];
  return <Animated.View style={[box, { transform }]}>{children}</Animated.View>;
}
