import { memo } from 'react';
import { View } from 'react-native';
import { glow, rgba } from './colors';

export type CellKind = 'locked' | 'active' | 'ghost';

/**
 * Neon "tüp" hücre: koyu, yarı saydam iç, parlayan renkli kenar ve ortada ışıklı bir çekirdek.
 * locked: yerleşmiş blok · active: düşen parça (daha parlak, beyaz çekirdek) · ghost: iniş yeri (kesik çizgili kontur).
 * glow=false ise ışıma (boxShadow) çizilmez; yavaş cihazlar için "Görsel efektler" ayarıyla kapanır.
 */
function NeonCellBase({ color, size, kind, withGlow }: { color: string; size: number; kind: CellKind; withGlow: boolean }) {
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
  return (
    <View style={{ width: size, height: size, padding: pad }}>
      <View
        style={[
          {
            flex: 1,
            borderRadius: radius,
            borderWidth: border,
            borderColor: active ? color : rgba(color, 0.92),
            backgroundColor: rgba(color, active ? 0.32 : 0.15),
            alignItems: 'center',
            justifyContent: 'center',
          },
          withGlow ? { boxShadow: `${glow(color, size * (active ? 0.7 : 0.4), active ? 0.85 : 0.5)}, inset 0 0 ${Math.round(size * 0.3)}px ${rgba(color, active ? 0.45 : 0.28)}` } : null,
        ]}
      >
        <View
          style={{
            width: core,
            height: core,
            borderRadius: core / 2,
            backgroundColor: active ? '#ffffff' : rgba(color, 0.9),
          }}
        />
      </View>
    </View>
  );
}

export const NeonCell = memo(NeonCellBase);
