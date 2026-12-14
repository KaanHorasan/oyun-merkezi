import { memo, useEffect, useState } from 'react';
import { Animated, Easing, Platform, Text, View } from 'react-native';
import { darken, gemGradients, glow, rgba } from './colors';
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
 * Kesilmiş değerli taş hücre: ışığı yakalayan gradyan gövde, ters yönde parlayan iç "tablo" yüzeyi ve köşede küçük bir ışık yansıması.
 * locked: yerleşmiş taş (biraz mat) · active: düşen parça (parlak, çevresine ışık yayar) · ghost: iniş yeri (saydam taş izi).
 * power: özel blok; ortasında güç harfi taşıyan altın bir tılsım ve yanıp sönen halka çizilir.
 * armed: bomba hazırlanmış düşen parça; taşlar kor gibi turuncu-kırmızı yanar.
 * withGlow=false ise gölge/ışıma (boxShadow) ve halka çizilmez; yavaş cihazlar için "Görsel efektler" ayarıyla kapanır.
 */
function GemCellBase({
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
  const gap = Math.max(1, Math.round(size * 0.05));
  const radius = Math.max(3, Math.round(size * 0.2));

  if (kind === 'ghost') {
    return (
      <View style={{ width: size, height: size, padding: gap }}>
        <View
          style={{
            flex: 1,
            borderRadius: radius,
            borderWidth: Math.max(1, size * 0.06),
            borderColor: rgba(color, 0.5),
            backgroundColor: rgba(color, 0.1),
          }}
        />
      </View>
    );
  }

  const active = kind === 'active' || armed;
  // Yerleşmiş taşlar biraz mat: düşen parça aralarından net seçilsin
  const tone = active ? color : darken(color, 0.12);
  const { body, table } = gemGradients(tone);
  const inset = Math.round(size * 0.2);
  const badge = Math.round(size * 0.62);
  const shadow = !withGlow ? undefined : active ? `${glow(color, size * 0.7, 0.8)}, 0 1px 2px rgba(0,0,0,0.5)` : '0 1px 2px rgba(0,0,0,0.6)';

  return (
    <View style={{ width: size, height: size, padding: gap }}>
      {power && withGlow && <PowerHalo color={POWER_COLOR[power]} size={size} />}
      <View
        style={{
          flex: 1,
          borderRadius: radius,
          backgroundColor: tone,
          backgroundImage: body,
          borderWidth: 1,
          borderColor: 'rgba(255,255,255,0.28)',
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: shadow,
        }}
      >
        <View
          style={{
            position: 'absolute',
            left: inset,
            top: inset,
            right: inset,
            bottom: inset,
            borderRadius: Math.max(2, radius * 0.55),
            backgroundColor: tone,
            backgroundImage: table,
            borderWidth: 1,
            borderColor: 'rgba(255,255,255,0.16)',
          }}
        />
        {power ? (
          <View
            style={{
              width: badge,
              height: badge,
              borderRadius: badge / 2,
              backgroundColor: POWER_COLOR[power],
              borderWidth: Math.max(1, size * 0.05),
              borderColor: '#fff7d6',
              alignItems: 'center',
              justifyContent: 'center',
              boxShadow: withGlow ? glow(POWER_COLOR[power], size * 0.5, 0.9) : undefined,
            }}
          >
            <Text
              selectable={false}
              style={{ color: '#1a0f2e', fontSize: Math.max(8, size * 0.4), fontWeight: '900', fontFamily: MONO, lineHeight: Math.max(9, size * 0.48) }}
            >
              {POWER_INFO[power].letter}
            </Text>
          </View>
        ) : (
          <View
            style={{
              position: 'absolute',
              left: size * 0.13,
              top: size * 0.11,
              width: size * 0.17,
              height: size * 0.1,
              borderRadius: size * 0.05,
              backgroundColor: 'rgba(255,255,255,0.85)',
            }}
          />
        )}
      </View>
    </View>
  );
}

export const GemCell = memo(GemCellBase);
