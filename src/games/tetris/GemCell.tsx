import { useShop } from '@/lib/shop';
import { memo, useEffect } from 'react';
import { Animated, Easing, Platform, Text, View } from 'react-native';
import { darken, gemGradients, glow, rgba } from './colors';
import { POWER_INFO } from './powers';
import type { PowerKind } from './powers';
import { MONO, POWER_COLOR } from './theme';

export type CellKind = 'locked' | 'active' | 'ghost';

const HALO_FRAMES = { '0%': { opacity: 0.9, transform: 'scale(1)' }, '100%': { opacity: 0, transform: 'scale(1.55)' } };

/** Web: halka CSS animasyonuyla büyüyüp söner; tarayıcının animasyon iş parçacığında çalışır, JavaScript'i hiç meşgul etmez. */
function WebHalo({ color, size }: { color: string; size: number }) {
  const style = {
    position: 'absolute',
    left: 0,
    top: 0,
    width: size,
    height: size,
    borderRadius: size * 0.3,
    borderWidth: 2,
    borderColor: color,
    pointerEvents: 'none',
    animationKeyframes: HALO_FRAMES,
    animationDuration: '1500ms',
    animationIterationCount: 'infinite',
    animationTimingFunction: 'ease-out',
  };
  // animationKeyframes React Native'in tür tanımında yok; react-native-web bunu CSS animasyonuna çevirir
  return <View style={style as unknown as object} />;
}

// Telefon: bütün halkalar tek bir ortak değeri paylaşır; ekranda hiç halka yokken animasyon durur.
const sharedPulse = new Animated.Value(0);
let pulseUsers = 0;
let pulseLoop: Animated.CompositeAnimation | null = null;

function NativeHalo({ color, size }: { color: string; size: number }) {
  useEffect(() => {
    pulseUsers++;
    if (pulseUsers === 1) {
      pulseLoop = Animated.loop(Animated.timing(sharedPulse, { toValue: 1, duration: 1500, easing: Easing.out(Easing.quad), useNativeDriver: true }));
      pulseLoop.start();
    }
    return () => {
      pulseUsers--;
      if (pulseUsers === 0) {
        pulseLoop?.stop();
        pulseLoop = null;
      }
    };
  }, []);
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
        opacity: sharedPulse.interpolate({ inputRange: [0, 1], outputRange: [0.9, 0] }),
        transform: [{ scale: sharedPulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.55] }) }],
      }}
    />
  );
}

/** Özel bloğun çevresinde sürekli büyüyüp sönen halka (dikkat çeker). */
const PowerHalo = Platform.OS === 'web' ? WebHalo : NativeHalo;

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
  // Işıma yalnızca düşen parçada: yerleşmiş 100+ taşın her birine gölge çizmek en pahalı işti ve neredeyse görünmüyordu
  const shadow = withGlow && active ? glow(color, size * 0.7, 0.8) : undefined;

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

// Mağazadan seçilen görünüm; güç blokları ve hayalet parça her zaman varsayılan çizilir
function SkinnedCell({ skin, ...props }: Parameters<typeof GemCellBase>[0] & { skin?: string }) {
  const shop = useShop();
  const look = skin ?? shop.skin;
  if (look === 'gem' || props.power || props.armed || props.kind === 'ghost') return <GemCellBase {...props} />;
  const { size, color } = props;
  const lit = 'rgba(255,255,255,0.55)';
  const shade = 'rgba(0,0,0,0.35)';
  const face =
    look === 'glass'
      ? { backgroundColor: color + '66', borderColor: lit, borderWidth: 1.5, borderRadius: size * 0.25 }
      : look === 'pixel'
        ? { backgroundColor: color, borderWidth: size * 0.16, borderTopColor: lit, borderLeftColor: lit, borderRightColor: shade, borderBottomColor: shade }
        : look === 'gold'
          ? { backgroundColor: color, borderColor: '#ffd76a', borderWidth: size * 0.13, borderRadius: size * 0.18 }
          : look === 'neon'
      ? { backgroundColor: color + '33', borderColor: color, borderWidth: 2, borderRadius: 3 }
      : { backgroundColor: color, borderColor: 'rgba(255,255,255,0.55)', borderTopWidth: size * 0.14, borderRadius: size * 0.35 };
  return <View style={[{ width: size, height: size }, face]} />;
}

export const GemCell = memo(SkinnedCell);
