import { useEffect, useState } from 'react';
import { Animated } from 'react-native';
import type { ReactNode } from 'react';

function useOnce(duration: number) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.timing(t, { toValue: 1, duration, useNativeDriver: true }).start();
  }, [t, duration]);
  return t;
}

/** Yerine oturan karenin küçük zıplaması. */
export function Pop({ children }: { children: ReactNode }) {
  const t = useOnce(260);
  const scale = t.interpolate({ inputRange: [0, 0.4, 0.7, 1], outputRange: [1, 1.22, 0.94, 1] });
  return <Animated.View style={{ transform: [{ scale }] }}>{children}</Animated.View>;
}

/** Yükselip kaybolan yazı: puan ("+40") ya da büyük kombo duyurusu. */
export function FloatText({ x, y, text, big }: { x: number; y: number; text: string; big?: boolean }) {
  const t = useOnce(big ? 1200 : 800);
  return (
    <Animated.Text
      style={{
        position: 'absolute', left: x - 140, top: y - 20, width: 280, textAlign: 'center', pointerEvents: 'none',
        color: big ? '#ffd76a' : '#ffffff', fontSize: big ? 36 : 24, fontWeight: '900',
        textShadowColor: 'rgba(0,0,0,0.85)', textShadowRadius: 6, textShadowOffset: { width: 0, height: 2 },
        opacity: t.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1, 0] }),
        transform: [
          { translateY: t.interpolate({ inputRange: [0, 1], outputRange: [0, -60] }) },
          { scale: t.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.5, big ? 1.2 : 1.1, 1] }) },
        ],
      }}>
      {text}
    </Animated.Text>
  );
}

/** shake(güç) çağrılınca yatay sarsıntı; dönen değer translateX'e verilir. */
export function useShake() {
  const [x] = useState(() => new Animated.Value(0));
  const shake = (power: number) =>
    Animated.sequence(
      [1, -1, 0.6, -0.6, 0.3, 0].map((k) => Animated.timing(x, { toValue: k * power, duration: 45, useNativeDriver: true })),
    ).start();
  return [x, shake] as const;
}
