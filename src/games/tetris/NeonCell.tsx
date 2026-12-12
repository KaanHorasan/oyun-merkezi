import { memo, useEffect, useState } from 'react';
import { Animated, Easing, Platform, Text, View } from 'react-native';
import { glow, rgba } from './colors';
import { POWER_INFO } from './powers';
import type { PowerKind } from './powers';
import { MONO, POWER_COLOR } from './theme';

export type CellKind = 'locked' | 'active' | 'ghost';

/** Özel bloğun çevresinde sürekli büyüyüp sönen halka (dikkat çeker). */
function PowerHalo({ color, size }: { color: string; size: number }) {
  const [t] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(t, { toValue: 1, duration: 1500, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
    );
    loop.start();
    return () => loop.stop();
  }, [t]);
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: size,
        height: size,
        borderRadius: size * 0.3,
        borderWidth: 2,
        borderColor: color,
        pointerEvents: 'none',
        opacity: t.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
        transform: [{ scale: t.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] }) }],
      }}
    />
  );
}

/**
 * Neon "tüp" hücre: koyu, yarı saydam iç, parlayan renkli kenar ve ortada ışıklı bir çekirdek.
 * locked: yerleşmiş blok · active: düşen parça (daha parlak, beyaz çekirdek) · ghost: iniş yeri (kesik çizgili kontur).
 * power: özel blok; çekirdek yerine güç harfi (B/Y/L/J) ve yanıp sönen halka çizilir.
 * armed: bomba hazırlanmış düşen parça; parça turuncu-kırmızı yanar.
 * withGlow=false ise ışıma (boxShadow) ve halka çizilmez; yavaş cihazlar için "Görsel efektler" ayarıyla kapanır.
 */
function NeonCellBase({
  color: baseColor,
  size,
  kind,
  withGlow,
  power,
  armed = false,
}: {
  color: string;
  size: number;
  kind: CellKind;
  withGlow: boolean;
  power?: PowerKind;
  armed?: boolean;
}) {
  const color = armed ? POWER_COLOR.bomb : baseColor;
  const pad = Math.max(1, Math.round(size * 0.06));
  const radius = Math.max(3, Math.round(size * 0.24));
  const border = Math.max(1.5, size * 0.07);
  const core = Math.round(size * 0.3);

  if (kind === 'ghost') {
    return (
      <View style={{ width: size, height: size, padding: pad }}>
        <View
          style={{
            flex: 1,
            borderRadius: radius,
            borderWidth: Math.max(1, border * 0.8),
            borderStyle: 'dashed',
            borderColor: rgba(color, 0.55),
          }}
        />
      </View>
    );
  }

  const active = kind === 'active';
  const strong = active || armed;
  const badge = Math.round(size * 0.66);
  return (
    <View style={{ width: size, height: size, padding: pad }}>
      {power && withGlow && <PowerHalo color={POWER_COLOR[power]} size={size} />}
      <View
        style={[
          {
            flex: 1,
            borderRadius: radius,
            borderWidth: border,
            borderColor: strong ? color : rgba(color, 0.92),
            backgroundColor: rgba(color, strong ? 0.32 : 0.15),
            alignItems: 'center',
            justifyContent: 'center',
          },
          withGlow
            ? {
                boxShadow: `${glow(color, size * (strong ? 0.7 : 0.4), strong ? 0.85 : 0.5)}, inset 0 0 ${Math.round(size * 0.3)}px ${rgba(color, strong ? 0.45 : 0.28)}`,
              }
            : null,
        ]}
      >
        {power ? (
          <View
            style={{
              width: badge,
              height: badge,
              borderRadius: badge / 2,
              backgroundColor: POWER_COLOR[power],
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: withGlow ? glow(POWER_COLOR[power], size * 0.5, 0.9) : undefined,
            }}
          >
            <Text
              selectable={false}
              style={{ color: '#06060f', fontSize: Math.max(8, size * 0.42), fontWeight: '900', fontFamily: MONO, lineHeight: Math.max(9, size * 0.5) }}
            >
              {POWER_INFO[power].letter}
            </Text>
          </View>
        ) : (
          <View
            style={{
              width: core,
              height: core,
              borderRadius: core / 2,
              backgroundColor: strong ? '#ffffff' : rgba(color, 0.9),
            }}
          />
        )}
      </View>
    </View>
  );
}

export const NeonCell = memo(NeonCellBase);
