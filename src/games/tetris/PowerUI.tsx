import { memo } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { COLORS, glow, rgba } from './colors';
import { NeonCell } from './NeonCell';
import { PIECE_TYPES, getShape } from './logic';
import type { PieceType } from './logic';
import { MAX_POWERS, POWER_INFO } from './powers';
import type { PowerKind } from './powers';
import { MONO, NEON, POWER_COLOR } from './theme';

function PowerBadge({ kind, size }: { kind: PowerKind; size: number }) {
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: POWER_COLOR[kind],
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: glow(POWER_COLOR[kind], size * 0.5, 0.7),
      }}
    >
      <Text selectable={false} style={{ color: '#06060f', fontSize: size * 0.5, fontWeight: '900', fontFamily: MONO }}>
        {POWER_INFO[kind].letter}
      </Text>
    </View>
  );
}

/** Tahtanın altındaki güç çantası: MAX_POWERS yuva, hazır bomba ve yavaşlatma göstergeleri. */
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
          <View style={[styles.chip, { borderColor: POWER_COLOR.bomb, backgroundColor: rgba(POWER_COLOR.bomb, 0.14) }]}>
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
                <Text style={styles.emptyText}>boş</Text>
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
                { borderColor: rgba(color, 0.75), backgroundColor: rgba(color, pressed ? 0.28 : 0.1) },
                pressed && { boxShadow: glow(color, 14, 0.7) },
              ]}
            >
              <Text style={styles.slotKey}>{i + 1}</Text>
              <PowerBadge kind={kind} size={26} />
              <Text style={[styles.slotName, { color }]} numberOfLines={1}>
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
  const size = 11;
  return (
    <View style={styles.pickerOverlay}>
      <Text style={styles.pickerTitle}>JOKER</Text>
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
                { borderColor: rgba(COLORS[type], 0.6), backgroundColor: rgba(COLORS[type], pressed ? 0.22 : 0.07) },
                pressed && { boxShadow: glow(COLORS[type], 14, 0.7) },
              ]}
            >
              {rows.map((row, r) => (
                <View key={r} style={{ flexDirection: 'row' }}>
                  {row.map((filled, c) =>
                    filled ? (
                      <NeonCell key={c} color={COLORS[type]} size={size} kind="locked" withGlow={false} />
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
        <Text style={styles.cancelText}>VAZGEÇ</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: 6, gap: 4 },
  chips: { flexDirection: 'row', gap: 8, minHeight: 18, justifyContent: 'center' },
  chip: { borderWidth: 1, borderRadius: 6, paddingHorizontal: 8, paddingVertical: 1 },
  chipText: { fontSize: 10, fontWeight: '800', letterSpacing: 1.2, fontFamily: MONO },
  slots: { flexDirection: 'row', gap: 10 },
  slot: {
    flex: 1,
    height: 46,
    borderWidth: 1.5,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 6,
  },
  slotEmpty: { borderStyle: 'dashed', borderColor: rgba(NEON.cyan, 0.18), backgroundColor: 'transparent', gap: 6 },
  slotKey: { position: 'absolute', top: 2, left: 7, color: NEON.faint, fontSize: 9, fontFamily: MONO, fontWeight: '700' },
  slotName: { fontSize: 12, fontWeight: '800', letterSpacing: 0.5, flexShrink: 1 },
  emptyText: { color: NEON.faint, fontSize: 11, letterSpacing: 1, fontFamily: MONO },
  pickerOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(3,3,12,0.97)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    padding: 10,
  },
  pickerTitle: {
    color: POWER_COLOR.joker,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 4,
    fontFamily: MONO,
    textShadowColor: rgba(POWER_COLOR.joker, 0.7),
    textShadowRadius: 14,
    textShadowOffset: { width: 0, height: 0 },
  },
  pickerHint: { color: NEON.dim, fontSize: 12, textAlign: 'center' },
  pickerGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  pieceBtn: { borderWidth: 1.5, borderRadius: 10, padding: 8, alignItems: 'center', justifyContent: 'center', minWidth: 58, minHeight: 46 },
  cancelBtn: { marginTop: 4, borderWidth: 1, borderColor: rgba(NEON.cyan, 0.4), borderRadius: 10, paddingHorizontal: 18, paddingVertical: 8 },
  cancelText: { color: NEON.cyan, fontSize: 12, fontWeight: '800', letterSpacing: 2, fontFamily: MONO },
});
