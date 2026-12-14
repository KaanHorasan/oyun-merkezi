import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Platform, StyleSheet, Text, View } from 'react-native';
import { colorOfCell, COLORS } from './colors';
import type { Callout, CalloutTone, EffectPlan } from './effects';
import { COLS, PIECE_TYPES, ROWS } from './logic';
import type { Cell, Popped } from './logic';

// Telefonda animasyonlar ana iş parçacığından bağımsız çalışsın; web'de desteklenmediği için kapalı.
const NATIVE = Platform.OS !== 'web';

/** Bir efektin toplam süresi (ms) */
const DURATION = 1500;

// ---------- Hareketi azalt ----------

/** İşletim sistemi/tarayıcı "hareketi azalt" diyorsa true (sallanma ve parçacıklar kapatılır). */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled()
      .then((v) => {
        if (alive) setReduce(v);
      })
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => {
      alive = false;
      sub.remove();
    };
  }, []);
  return reduce;
}

// ---------- Ekran sallanması ----------

/** Tahtayı sallamak için: style'ı Animated.View'a ver, trigger(px) ile salla. */
export function useShake() {
  const [x] = useState(() => new Animated.Value(0));
  const [y] = useState(() => new Animated.Value(0));

  const trigger = useCallback(
    (amount: number) => {
      if (amount <= 0) return;
      x.stopAnimation();
      y.stopAnimation();
      const run = (v: Animated.Value, values: number[]) =>
        Animated.sequence(
          values.map((toValue) =>
            Animated.timing(v, { toValue, duration: 42, easing: Easing.out(Easing.quad), useNativeDriver: NATIVE }),
          ),
        );
      Animated.parallel([
        run(x, [amount, -amount * 0.8, amount * 0.55, -amount * 0.35, amount * 0.15, 0]),
        run(y, [amount * 0.6, -amount * 0.5, amount * 0.3, -amount * 0.15, 0]),
      ]).start();
    },
    [x, y],
  );

  return { style: { transform: [{ translateX: x }, { translateY: y }] }, trigger };
}

// ---------- Efekt katmanı ----------

/** Bir olayın efekt isteği (id her olayda değişir) */
export type FxBurst = { id: number; rows: number[]; rowCells: Cell[][]; popped: Popped[]; plan: EffectPlan };

type Dot = {
  xs: number[];
  ys: number[];
  rot: number;
  w: number;
  h: number;
  color: string;
};

type ActiveBurst = {
  id: number;
  p: Animated.Value;
  rows: number[];
  rowCells: Cell[][];
  flash: boolean;
  sparks: Dot[];
  confetti: Dot[];
  callouts: Callout[];
};

const rand = (a: number, b: number) => a + Math.random() * (b - a);

/** Parçacık yolunu 5 örnek noktayla çıkarır (ilerleme 0, .25, .5, .75, 1). */
const STEPS = [0, 0.25, 0.5, 0.75, 1];

/** Silinen satırdan saçılan kıvılcımlar: yukarı-yanlara fırlar, yerçekimiyle düşer. */
function makeSparks(rows: number[], rowCells: Cell[][], count: number, cell: number): Dot[] {
  const dots: Dot[] = [];
  rows.forEach((r, i) => {
    const cells = rowCells[i];
    for (let k = 0; k < count; k++) {
      const x0 = rand(0, COLS * cell);
      const y0 = r * cell + cell / 2;
      const vx = rand(-1, 1) * cell * 4.5;
      const vy = -rand(0.8, 2.6) * cell * 3;
      const g = cell * 9;
      const size = rand(0.22, 0.42) * cell;
      dots.push({
        xs: STEPS.map((u) => x0 + vx * u),
        ys: STEPS.map((u) => y0 + vy * u + g * u * u),
        rot: rand(-420, 420),
        w: size,
        h: size,
        color: colorOfCell(cells[Math.floor(Math.random() * cells.length)]),
      });
    }
  });
  return dots;
}

/** Bomba/lazerle yok edilen her hücreden saçılan kıvılcımlar. */
function makeSparksAt(popped: Popped[], count: number, cell: number): Dot[] {
  const dots: Dot[] = [];
  for (const p of popped) {
    for (let k = 0; k < count; k++) {
      const x0 = p.c * cell + cell / 2;
      const y0 = p.r * cell + cell / 2;
      const angle = rand(0, Math.PI * 2);
      const speed = rand(1.5, 4.5) * cell;
      const g = cell * 9;
      const size = rand(0.2, 0.38) * cell;
      dots.push({
        xs: STEPS.map((u) => x0 + Math.cos(angle) * speed * u),
        ys: STEPS.map((u) => y0 + Math.sin(angle) * speed * u + g * u * u),
        rot: rand(-420, 420),
        w: size,
        h: size,
        color: colorOfCell(p.cell),
      });
    }
  }
  return dots;
}

/** 4'lüde tahtanın üstünden dökülen renkli konfeti. */
function makeConfetti(count: number, cell: number): Dot[] {
  // Taş renkleri + altın tonları (konfeti hem mücevher hem altın pul gibi görünsün)
  const palette = [...PIECE_TYPES.map((t) => COLORS[t]), '#e3b24d', '#ffe29a'];
  const H = ROWS * cell;
  return Array.from({ length: count }, () => {
    const x0 = rand(0, COLS * cell);
    const sway = rand(0.4, 1.1) * cell;
    const phase = rand(0, Math.PI * 2);
    const fall = (H + 4 * cell) * rand(0.8, 1.15);
    const top = -rand(1, 5) * cell; // başlangıçları farklı yüksekliklerde: dökülme etkisi
    const size = rand(0.28, 0.48) * cell;
    return {
      xs: STEPS.map((u) => x0 + Math.sin(u * Math.PI * 3 + phase) * sway),
      ys: STEPS.map((u) => top + fall * Math.pow(u, 1.2)),
      rot: rand(-900, 900),
      w: size * 0.55,
      h: size,
      color: palette[Math.floor(Math.random() * palette.length)],
    };
  });
}

const TONE_COLOR: Record<CalloutTone, string> = {
  tetris: '#ffe29a',
  line: '#f6ecd6',
  combo: '#f6c445',
  b2b: '#ff8fb0',
  level: '#7be0b0',
  power: '#ffd24d',
};

const Piece = memo(function Piece({ dot, p, range, fadeFrom }: { dot: Dot; p: Animated.Value; range: [number, number]; fadeFrom: number }) {
  const input = STEPS.map((u) => range[0] + (range[1] - range[0]) * u);
  const fade = range[0] + (range[1] - range[0]) * fadeFrom;
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: 0,
        top: 0,
        width: dot.w,
        height: dot.h,
        backgroundColor: dot.color,
        opacity: p.interpolate({ inputRange: [range[0], fade, range[1]], outputRange: [1, 1, 0], extrapolate: 'clamp' }),
        transform: [
          { translateX: p.interpolate({ inputRange: input, outputRange: dot.xs, extrapolate: 'clamp' }) },
          { translateY: p.interpolate({ inputRange: input, outputRange: dot.ys, extrapolate: 'clamp' }) },
          {
            rotate: p.interpolate({
              inputRange: [range[0], range[1]],
              outputRange: ['0deg', `${Math.round(dot.rot)}deg`],
              extrapolate: 'clamp',
            }),
          },
        ],
      }}
    />
  );
});

/** Silinen satır: önce beyaz parlar, sonra kendi renkleriyle kısa görünür ve ince bir çizgiye çöker. */
const FlashRow = memo(function FlashRow({ row, cells, cell, p }: { row: number; cells: Cell[]; cell: number; p: Animated.Value }) {
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: 0,
        top: row * cell,
        width: COLS * cell,
        height: cell,
        flexDirection: 'row',
        opacity: p.interpolate({ inputRange: [0, 0.15, 0.22], outputRange: [1, 1, 0], extrapolate: 'clamp' }),
        transform: [{ scaleY: p.interpolate({ inputRange: [0, 0.1, 0.22], outputRange: [1, 1, 0.05], extrapolate: 'clamp' }) }],
      }}
    >
      {cells.map((c, i) => (
        <View key={i} style={{ width: cell, height: cell, backgroundColor: colorOfCell(c) }} />
      ))}
      <Animated.View
        style={[
          StyleSheet.absoluteFill,
          {
            backgroundColor: '#ffffff',
            opacity: p.interpolate({ inputRange: [0, 0.07, 0.14], outputRange: [0.95, 0.8, 0], extrapolate: 'clamp' }),
          },
        ]}
      />
    </Animated.View>
  );
});

function Callouts({ callouts, cell, p }: { callouts: Callout[]; cell: number; p: Animated.Value }) {
  return (
    <Animated.View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        top: ROWS * cell * 0.26,
        alignItems: 'center',
        opacity: p.interpolate({ inputRange: [0, 0.05, 0.6, 0.85], outputRange: [0, 1, 1, 0], extrapolate: 'clamp' }),
        transform: [
          { translateY: p.interpolate({ inputRange: [0, 0.85], outputRange: [0, -cell * 1.3], extrapolate: 'clamp' }) },
          { scale: p.interpolate({ inputRange: [0, 0.07, 0.14, 1], outputRange: [0.4, 1.2, 1, 1], extrapolate: 'clamp' }) },
        ],
      }}
    >
      {callouts.slice(0, 3).map((c, i) => (
        <Text
          key={c.text}
          style={{
            color: TONE_COLOR[c.tone],
            fontSize: Math.max(i === 0 ? 20 : 14, cell * (i === 0 ? 1.1 : 0.66)),
            fontWeight: '900',
            marginTop: i === 0 ? 0 : 2,
            textAlign: 'center',
            textShadowColor: 'rgba(0,0,0,0.9)',
            textShadowRadius: 8,
            textShadowOffset: { width: 0, height: 1 },
          }}
          selectable={false}
        >
          {c.text}
        </Text>
      ))}
    </Animated.View>
  );
}

/**
 * Tahtanın üstüne biner (dokunuşları engellemez): silinen satırların parlaması, kıvılcımlar, konfeti ve yazılar.
 * `burst` her değiştiğinde yeni bir efekt başlar; efektler kendiliğinden temizlenir.
 */
export function EffectsLayer({ burst, cell }: { burst: FxBurst | null; cell: number }) {
  const [active, setActive] = useState<ActiveBurst[]>([]);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const lastId = useRef<number | null>(null);

  useEffect(() => {
    if (!burst || cell <= 0 || burst.id === lastId.current) return;
    lastId.current = burst.id;
    const { plan } = burst;
    const p = new Animated.Value(0);
    const next: ActiveBurst = {
      id: burst.id,
      p,
      rows: burst.rows,
      rowCells: burst.rowCells,
      flash: plan.flash,
      sparks: [
        ...(plan.burstPerRow > 0 ? makeSparks(burst.rows, burst.rowCells, plan.burstPerRow, cell) : []),
        ...(plan.cellBurst > 0 ? makeSparksAt(burst.popped, plan.cellBurst, cell) : []),
      ],
      confetti: plan.confetti > 0 ? makeConfetti(plan.confetti, cell) : [],
      callouts: plan.callouts,
    };
    setActive((list) => [...list.slice(-2), next]);
    Animated.timing(p, { toValue: 1, duration: DURATION, easing: Easing.linear, useNativeDriver: NATIVE }).start();
    const t = setTimeout(() => setActive((list) => list.filter((b) => b.id !== next.id)), DURATION + 100);
    timers.current.push(t);
  }, [burst, cell]);

  useEffect(
    () => () => {
      timers.current.forEach(clearTimeout);
      timers.current = [];
    },
    [],
  );

  if (active.length === 0) return null;
  return (
    <View style={[styles.layer, { pointerEvents: 'none' }]}>
      {active.map((b) => (
        <View key={b.id} style={StyleSheet.absoluteFill}>
          {b.flash && b.rows.map((r, i) => <FlashRow key={r} row={r} cells={b.rowCells[i]} cell={cell} p={b.p} />)}
          {b.sparks.map((d, i) => (
            <Piece key={'s' + i} dot={d} p={b.p} range={[0, 0.55]} fadeFrom={0.45} />
          ))}
          {b.confetti.map((d, i) => (
            <Piece key={'c' + i} dot={d} p={b.p} range={[0, 1]} fadeFrom={0.8} />
          ))}
          {b.callouts.length > 0 && <Callouts callouts={b.callouts} cell={cell} p={b.p} />}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  layer: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, overflow: 'hidden' },
});
