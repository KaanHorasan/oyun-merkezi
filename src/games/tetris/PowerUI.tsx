import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, glow, rgba } from './colors';
import { GemCell } from './GemCell';
import { PIECE_TYPES, getShape } from './logic';
import type { PieceType } from './logic';
import { MAX_POWERS, POWER_INFO } from './powers';
import type { PowerKind } from './powers';
import { MONO, POWER_COLOR, SERIF, UI } from './theme';

function PowerBadge({ kind, size }: { kind: PowerKind; size: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: POWER_COLOR[kind],
        borderWidth: 1.5,
        borderColor: '#fff7d6',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: glow(POWER_COLOR[kind], size * 0.5, 0.6),
      }}
    >
      <Text selectable={false} style={{ color: '#1a0f2e', fontSize: size * 0.48, fontWeight: '900', fontFamily: MONO }}>
        {POWER_INFO[kind].letter}
      </Text>
    </View>
  );
}

/** Tahtanın altındaki güç çantası: MAX_POWERS tılsım yuvası, hazır bomba ve yavaşlatma göstergeleri. */
export const PowerBar = memo(function PowerBar({
  powers,
  armed,
  slowSec,
  onPress,
}: {
  powers: PowerKind[];
  armed: boolean;
  slowSec: number;
  onPress: (slot: number) => void;
}) {
  return (
    <View style={styles.wrap}>
      <View style={styles.chips}>
        {armed && (
          <View style={[styles.chip, { borderColor: POWER_COLOR.bomb, backgroundColor: rgba(POWER_COLOR.bomb, 0.16) }]}>
            <Text style={[styles.chipText, { color: POWER_COLOR.bomb }]}>BOMBA HAZIR</Text>
          </View>
        )}
        {slowSec > 0 && (
          <View style={[styles.chip, { borderColor: POWER_COLOR.slow, backgroundColor: rgba(POWER_COLOR.slow, 0.14) }]}>
            <Text style={[styles.chipText, { color: POWER_COLOR.slow }]}>YAVAŞ {slowSec} sn</Text>
          </View>
        )}
      </View>
      <View style={styles.slots}>
        {Array.from({ length: MAX_POWERS }, (_, i) => {
          const kind = powers[i];
          if (!kind) {
            return (
              <View key={i} style={[styles.slot, styles.slotEmpty]}>
                <Text style={styles.slotKey}>{i + 1}</Text>
                <View style={styles.emptyGem} />
              </View>
            );
          }
          const color = POWER_COLOR[kind];
          return (
            <Pressable
              key={i}
              onPress={() => onPress(i)}
              accessibilityRole="button"
              accessibilityLabel={`${POWER_INFO[kind].name}: ${POWER_INFO[kind].hint}`}
              style={({ pressed }) => [
                styles.slot,
                { borderColor: rgba(color, 0.7), backgroundColor: rgba(color, pressed ? 0.26 : 0.1) },
                pressed && { transform: [{ translateY: 1 }], boxShadow: glow(color, 14, 0.55) },
              ]}
            >
              <Text style={styles.slotKey}>{i + 1}</Text>
              <PowerBadge kind={kind} size={26} />
              <Text style={styles.slotName} numberOfLines={1}>
                {POWER_INFO[kind].name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

/** Joker seçici: düşen parçanın yerine hangi parçanın geleceğini seç. Tahtanın üstüne biner. */
export function JokerPicker({ onChoose, onCancel }: { onChoose: (type: PieceType) => void; onCancel: () => void }) {
  const size = 12;
  return (
    <View style={styles.pickerOverlay}>
      <Text style={styles.pickerTitle}>JOKER</Text>
      <View style={styles.divider}>
        <View style={styles.dividerLine} />
        <View style={styles.dividerGem} />
        <View style={styles.dividerLine} />
      </View>
      <Text style={styles.pickerHint}>Düşen parçanın yerine hangisi gelsin?</Text>
      <View style={styles.pickerGrid}>
        {PIECE_TYPES.map((type) => {
          const rows = getShape(type, 0).filter((r) => r.some(Boolean));
          return (
            <Pressable
              key={type}
              onPress={() => onChoose(type)}
              accessibilityRole="button"
              accessibilityLabel={`${type} parçası`}
              style={({ pressed }) => [
                styles.pieceBtn,
                { borderColor: rgba(COLORS[type], 0.6), backgroundColor: rgba(COLORS[type], pressed ? 0.24 : 0.08) },
                pressed && { transform: [{ translateY: 1 }], boxShadow: glow(COLORS[type], 14, 0.6) },
              ]}
            >
              {rows.map((row, r) => (
                <View key={r} style={{ flexDirection: 'row' }}>
                  {row.map((filled, c) =>
                    filled ? (
                      <GemCell key={c} color={COLORS[type]} size={size} kind="active" withGlow={false} />
                    ) : (
                      <View key={c} style={{ width: size, height: size }} />
                    ),
                  )}
                </View>
              ))}
            </Pressable>
          );
        })}
      </View>
      <Pressable style={styles.cancelBtn} onPress={onCancel}>
        <Text style={styles.cancelText}>Vazgeç</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 6, gap: 4 },
  chips: { flexDirection: 'row', gap: 8, minHeight: 18, justifyContent: 'center' },
  chip: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 9, paddingVertical: 1 },
  chipText: { fontSize: 10, fontWeight: '800', letterSpacing: 1.4 },
  slots: { flexDirection: 'row', gap: 10 },
  slot: {
    flex: 1,
    height: 46,
    borderWidth: 1.5,
    borderRadius: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 6,
  },
  slotEmpty: { borderColor: UI.goldFaint, backgroundColor: 'rgba(255,255,255,0.02)' },
  emptyGem: { width: 9, height: 9, borderWidth: 1, borderColor: UI.goldDim, transform: [{ rotate: '45deg' }] },
  slotKey: { position: 'absolute', top: 2, left: 8, color: UI.faint, fontSize: 9, fontWeight: '800' },
  slotName: { color: UI.cream, fontSize: 12, fontWeight: '800', letterSpacing: 0.4, flexShrink: 1 },
  pickerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(10,6,22,0.97)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 10,
  },
  pickerTitle: {
    color: UI.goldLight,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 6,
    fontFamily: SERIF,
    textShadowColor: rgba(UI.gold, 0.6),
    textShadowRadius: 12,
    textShadowOffset: { width: 0, height: 0 },
  },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 6, width: '58%' },
  dividerLine: { flex: 1, height: 1, backgroundColor: UI.goldDim },
  dividerGem: { width: 8, height: 8, backgroundColor: UI.gold, transform: [{ rotate: '45deg' }] },
  pickerHint: { color: UI.dim, fontSize: 12, textAlign: 'center' },
  pickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  pieceBtn: { borderWidth: 1.5, borderRadius: 12, padding: 8, alignItems: 'center', justifyContent: 'center', minWidth: 62, minHeight: 48 },
  cancelBtn: { marginTop: 4, borderWidth: 1, borderColor: UI.goldDim, borderRadius: 12, paddingHorizontal: 20, paddingVertical: 8 },
  cancelText: { color: UI.gold, fontSize: 13, fontWeight: '700', letterSpacing: 1 },
});
