import { useEffect, useRef, useState } from 'react';
import type { ComponentRef } from 'react';
import { Animated, PanResponder, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import SettingsPanel from '@/components/SettingsPanel';
import { record } from '@/lib/progress/progress';
import { addGems, THEMES, useShop } from '@/lib/shop';
import { haptic, playSound, preloadSounds } from '@/lib/feedback';
import { useSettings } from '@/lib/settings';
import { loadJSON, saveJSON } from '@/lib/storage';
import { colorOfCell } from '../tetris/colors';
import { GemCell } from '../tetris/GemCell';
import { UI } from '../tetris/theme';
import type { GameProps } from '../types';
import ClearFx from './ClearFx';
import GameOverStats from './GameOverStats';
import { FloatText, Pop, useShake } from './Juice';
import { canPlace, fullLines, newGame, place, SIZE, withShape } from './logic';
import type { Shape, State } from './logic';

const noTouch = Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle) : undefined;
const LIFT = 50; // parça parmağın altında kalmasın

type Drag = { slot: number; x: number; y: number; r: number; c: number };

function Gem({ color, size }: { color: number; size: number }) {
  return <GemCell color={colorOfCell(color as Parameters<typeof colorOfCell>[0])} size={size} kind="locked" withGlow={false} />;
}

function Piece({ shape, size }: { shape: Shape; size: number }) {
  return (
    <View style={{ width: shape.w * size, height: shape.h * size }}>
      {shape.cells.map(([r, c]) => (
        <View key={`${r}-${c}`} style={{ position: 'absolute', left: c * size, top: r * size }}>
          <Gem color={shape.color} size={size} />
        </View>
      ))}
    </View>
  );
}

export default function BlocksScreen({ onExit }: GameProps) {
  const [settings] = useSettings();
  const shop = useShop();
  const theme = THEMES[shop.theme];
  const [fx, setFx] = useState<{ id: number; cells: [number, number][]; placed: number[]; text: string; call: string; x: number; y: number }>({
    id: 0, cells: [], placed: [], text: '', call: '', x: 0, y: 0,
  });
  const [shakeX, shake] = useShake();
  const [earned, setEarned] = useState(0);
  const { width, height } = useWindowDimensions();
  const cell = Math.floor(Math.max(24, Math.min(80, (width - 20) / SIZE, (height - 220) / 10.6)));
  const [game, setGame] = useState<State | null>(null);
  const [best, setBest] = useState(0);
  const [drag, setDrag] = useState<Drag | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const boardRef = useRef<ComponentRef<typeof View>>(null);
  const origin = useRef({ rx: 0, ry: 0, bx: 0, by: 0 });
  const dragRef = useRef<Drag | null>(null);

  useEffect(() => {
    preloadSounds(['lock', 'clear', 'combo1', 'combo2', 'combo3', 'gameover']);
    Promise.all([loadJSON<State | null>('blocks:save', null), loadJSON<number>('blocks:best', 0)]).then(([saved, b]) => {
      setGame(saved?.board?.length === SIZE * SIZE && !saved.over ? saved : newGame());
      setBest(b);
    });
  }, []);

  const update = (next: State) => {
    setGame(next);
    saveJSON('blocks:save', next);
    if (next.score > best) {
      setBest(next.score);
      saveJSON('blocks:best', next.score);
    }
  };

  const move = (slot: number, px: number, py: number) => {
    const shape = game?.tray[slot];
    if (!shape) return;
    const o = origin.current;
    const left = px - (shape.w * cell) / 2;
    const top = py - shape.h * cell - LIFT;
    dragRef.current = { slot, x: left - o.rx, y: top - o.ry, r: Math.round((top - o.by) / cell), c: Math.round((left - o.bx) / cell) };
    setDrag(dragRef.current);
  };

  const drop = () => {
    const d = dragRef.current;
    dragRef.current = null;
    setDrag(null);
    if (!d || !game) return;
    const res = place(game, d.slot, d.r, d.c);
    if (!res) return;
    // Silinen kareleri renkleriyle sakla (efekt için)
    const shape = game.tray[d.slot]!;
    const filled = withShape(game.board, shape, d.r, d.c);
    const { combo } = res.state;
    setFx({
      id: fx.id + 1,
      cells: [...fullLines(filled).cells].map((i) => [i, filled[i]]),
      placed: shape.cells.map(([r, c]) => (d.r + r) * SIZE + d.c + c),
      text: `+${res.state.score - game.score}`,
      call: !res.lines ? '' : combo > 1 ? `Kombo x${combo}!` : res.lines > 1 ? `${res.lines} çizgi birden!` : '',
      x: (d.c + shape.w / 2) * cell,
      y: (d.r + shape.h / 2) * cell,
    });
    if (res.lines > 1 || (res.lines && combo > 2)) shake(Math.min(14, 4 + res.lines * 3));
    const gems = res.lines > 1 ? res.lines * 2 : res.lines;
    setEarned(gems);
    if (gems) addGems(gems);
    update({ ...res.state, gems: (game.gems ?? 0) + gems });
    if (res.lines) record('bl.lines', res.lines);
    record('bl.bestScore', res.state.score);
    if (res.state.over) record('bl.games', 1);
    if (settings.sound) {
      const combo = res.state.combo;
      const sound = res.state.over ? 'gameover' : !res.lines ? 'lock' : combo > 3 ? 'combo3' : combo === 3 ? 'combo2' : combo === 2 ? 'combo1' : 'clear';
      playSound(sound, settings.sfxVolume);
    }
    if (settings.vibration) haptic(res.state.over ? 'error' : res.lines ? 'success' : 'light');
  };

  // Dokunma işleyicileri bir kez kurulur; her zaman güncel fonksiyonları çağırır
  const api = useRef({ move, drop });
  useEffect(() => {
    api.current = { move, drop };
  });
  const [pans] = useState(() =>
    [0, 1, 2].map((slot) =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: (e) => {
          const { pageX, pageY } = e.nativeEvent;
          rootRef.current?.measureInWindow((rx, ry) => {
            boardRef.current?.measureInWindow((bx, by) => {
              origin.current = { rx, ry, bx, by };
              api.current.move(slot, pageX, pageY);
            });
          });
        },
        onPanResponderMove: (_e, g) => api.current.move(slot, g.moveX, g.moveY),
        onPanResponderRelease: () => api.current.drop(),
        onPanResponderTerminate: () => api.current.drop(),
      }),
    ),
  );

  // Önizleme: bırakılacak yer ve silinecek çizgiler
  const dragged = drag && game ? game.tray[drag.slot] : null;
  const preview = drag && game && dragged && canPlace(game.board, dragged, drag.r, drag.c) ? withShape(game.board, dragged, drag.r, drag.c) : null;
  const clearing = preview ? fullLines(preview).cells : null;

  return (
    <SafeAreaView style={[styles.container, theme && { backgroundColor: theme.bg }]}>
      <View ref={rootRef} collapsable={false} style={[styles.root, noTouch]}>
        <View style={styles.header}>
          <Pressable onPress={onExit} hitSlop={10}>
            <Text style={styles.link}>‹ Geri</Text>
          </Pressable>
          <Text style={styles.title}>Blok Patlatma</Text>
          <Pressable onPress={() => setSettingsOpen(true)} hitSlop={10} accessibilityLabel="Ayarlar">
            <Text style={styles.link}>⚙</Text>
          </Pressable>
        </View>
        <Text style={styles.score}>{game?.score ?? 0}</Text>
        <Text style={styles.link}>
          Rekor {best}  💎 {shop.gems}{earned ? ` (+${earned})` : ''}
          {game && game.combo > 1 ? `  Kombo x${game.combo}` : ''}
        </Text>

        <Animated.View style={[styles.frame, theme && { backgroundColor: theme.board, borderColor: theme.accent }, { transform: [{ translateX: shakeX }] }]}>
          <View ref={boardRef} collapsable={false} style={{ width: cell * SIZE, height: cell * SIZE, flexDirection: 'row', flexWrap: 'wrap' }}>
            {game?.board.map((v, i) => {
              const color = preview ? preview[i] : v;
              return (
                <View key={i} style={[{ width: cell, height: cell }, styles.cell, preview && !v && color ? { opacity: 0.55 } : null]}>
                  {color ? (
                    fx.placed.includes(i) ? (
                      <Pop key={fx.id}>
                        <Gem color={color} size={cell - 2} />
                      </Pop>
                    ) : (
                      <Gem color={color} size={cell - 2} />
                    )
                  ) : null}
                  {clearing?.has(i) ? <View style={styles.flash} /> : null}
                </View>
              );
            })}
            {fx.cells.map(([i, color]) => (
              <ClearFx key={`${fx.id}-${i}`} anim={shop.anim} x={(i % SIZE) * cell} y={Math.floor(i / SIZE) * cell} size={cell} delay={shop.anim === 'fade' ? (i % SIZE) * 30 : 0}>
                <Gem color={color} size={cell - 2} />
                {shop.anim === 'fade' ? <View style={[styles.flash, { backgroundColor: 'rgba(255,255,255,0.75)', borderRadius: 4 }]} /> : null}
              </ClearFx>
            ))}
            {fx.text ? <FloatText key={`p${fx.id}`} x={fx.x} y={fx.y} text={fx.text} /> : null}
            {fx.call ? <FloatText key={`c${fx.id}`} x={cell * 4} y={cell * 3} text={fx.call} big /> : null}
          </View>
        </Animated.View>

        <View style={styles.tray}>
          {pans.map((pan, i) => {
            const shape = game?.tray[i];
            return (
              <View key={i} style={[styles.slot, { height: cell * 2.6 }]} {...pan.panHandlers}>
                {shape && drag?.slot !== i ? <Piece shape={shape} size={Math.floor(cell * 0.5)} /> : null}
              </View>
            );
          })}
        </View>

        {drag && dragged ? (
          <View style={{ position: 'absolute', left: drag.x, top: drag.y, pointerEvents: 'none' }}>
            <Piece shape={dragged} size={cell} />
          </View>
        ) : null}

        {game?.over ? (
          <View style={styles.overlay}>
            <Text style={styles.title}>Yer kalmadı</Text>
            <Text style={styles.score}>{game.score}</Text>
            <GameOverStats game="blocks" score={game.score} best={best} gems={game.gems ?? 0} />
            <Pressable style={styles.button} onPress={() => {
              setFx({ ...fx, cells: [], placed: [], text: '', call: '' });
              update(newGame());
            }}>
              <Text style={styles.buttonText}>Tekrar oyna</Text>
            </Pressable>
            <Pressable onPress={onExit}>
              <Text style={styles.link}>Menüye dön</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
      {settingsOpen ? <SettingsPanel onClose={() => setSettingsOpen(false)} /> : null}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: UI.bg },
  root: { flex: 1, alignItems: 'center', paddingHorizontal: 4 },
  header: { alignSelf: 'stretch', paddingHorizontal: 12, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 10 },
  title: { color: UI.goldLight, fontSize: 22, fontWeight: '800' },
  link: { color: UI.dim, fontSize: 15, fontWeight: '600' },
  score: { color: UI.cream, fontSize: 40, fontWeight: '800' },
  frame: { marginTop: 12, padding: 4, borderWidth: 2, borderColor: UI.gold, borderRadius: 10, backgroundColor: UI.board },
  cell: { alignItems: 'center', justifyContent: 'center', borderWidth: 0.5, borderColor: UI.goldFaint },
  flash: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(255,226,154,0.55)' },
  tray: { alignSelf: 'stretch', flexDirection: 'row', marginTop: 16 },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  overlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', gap: 16, backgroundColor: 'rgba(10,6,22,0.93)' },
  button: { backgroundColor: UI.gold, borderRadius: 12, paddingHorizontal: 28, paddingVertical: 12 },
  buttonText: { color: '#2a1a05', fontSize: 16, fontWeight: '800' },
});
