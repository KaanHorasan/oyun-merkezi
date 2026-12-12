import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import SettingsPanel from '@/components/SettingsPanel';
import { haptic, playSound, rewindMusic, setMusic, setMusicVolume } from '@/lib/feedback';
import { useBuiltInMusicAllowed } from '@/lib/musicLibrary';
import type { HapticKind, SoundName } from '@/lib/feedback';
import { record } from '@/lib/progress/progress';
import { useSettings, useSettingsReady } from '@/lib/settings';
import { loadJSON, saveJSON } from '@/lib/storage';
import type { GameProps } from '../types';
import { COLORS, glow, rgba } from './colors';
import { NeonCell } from './NeonCell';
import type { CellKind } from './NeonCell';
import { MONO, NEON } from './theme';
import { planEffects } from './effects';
import { EffectsLayer, useReduceMotion, useShake } from './TetrisEffects';
import type { FxBurst } from './TetrisEffects';
import {
  COLS,
  PIECE_TYPES,
  ROWS,
  getGhost,
  getShape,
  hardDrop,
  holdPiece,
  linesPerLevel,
  moveHorizontal,
  newGame,
  pieceCells,
  rotate,
  softDrop,
  tick,
} from './logic';
import type { GameEventKind, GameMode, GameState, PieceType } from './logic';

const SIDE_WIDTH = 104;
const TICK_MS = 40;
// Rekorlar moda göre ayrı tutulur (hardcore'da seviyeler hızlı geldiği için skorlar karışmasın)
const bestKeyFor = (mode: GameMode) => (mode === 'hardcore' ? 'tetris:best:hardcore' : 'tetris:best');

// Dokunmatik hareket ayarları
const FLICK_VELOCITY = 1.1; // px/ms: bundan hızlı aşağı fırlatma = hızlı düşür
const FLICK_MIN_DIST = 60; // px
const TAP_MAX_MS = 300;
const TAP_SLOP = 10; // px

const SOUND_FOR: Record<GameEventKind, SoundName> = {
  rotate: 'rotate',
  hold: 'hold',
  lock: 'lock',
  clear: 'clear',
  tetris: 'tetris',
  levelup: 'levelup',
  gameover: 'gameover',
};
const HAPTIC_FOR: Record<GameEventKind, HapticKind> = {
  rotate: 'select',
  hold: 'light',
  lock: 'light',
  clear: 'medium',
  tetris: 'success',
  levelup: 'success',
  gameover: 'error',
};

const webNoTouch: ViewStyle | undefined =
  Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle) : undefined;

/**
 * Tahta + hayalet + aktif parçayı satır satır metne çevirir:
 * '.' boş · büyük harf (I O T S Z J L) yerleşmiş blok · küçük harf hayalet parça · A-G düşen (aktif) parça.
 * (Satırlar metin olduğu için değişmeyen satırlar yeniden çizilmez.)
 */
const ACTIVE_CHARS = 'ABCDEFG';

function buildDisplay(game: GameState, showGhost: boolean): string[] {
  const grid: string[][] = game.board.map((row) => row.map((v) => (v === 0 ? '.' : PIECE_TYPES[v - 1])));
  if (showGhost && !game.gameOver) {
    for (const [r, c] of pieceCells(getGhost(game))) {
      if (r >= 0 && r < ROWS && grid[r][c] === '.') grid[r][c] = game.current.type.toLowerCase();
    }
  }
  const activeChar = ACTIVE_CHARS[PIECE_TYPES.indexOf(game.current.type)];
  for (const [r, c] of pieceCells(game.current)) {
    if (r >= 0 && r < ROWS) grid[r][c] = activeChar;
  }
  return grid.map((row) => row.join(''));
}

function decode(ch: string): { type: PieceType; kind: CellKind } | null {
  if (ch === '.') return null;
  const active = ACTIVE_CHARS.indexOf(ch);
  if (active >= 0) return { type: PIECE_TYPES[active], kind: 'active' };
  if (ch === ch.toLowerCase()) return { type: ch.toUpperCase() as PieceType, kind: 'ghost' };
  return { type: ch as PieceType, kind: 'locked' };
}

const BoardRow = memo(function BoardRow({ line, cell, withGlow }: { line: string; cell: number; withGlow: boolean }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      {line.split('').map((ch, i) => {
        const d = decode(ch);
        if (!d) {
          // Boş hücre: ızgara çizgisi yerine küçük bir nokta (nokta matris ekran havası)
          return (
            <View key={i} style={{ width: cell, height: cell, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 2, height: 2, borderRadius: 1, backgroundColor: NEON.dot }} />
            </View>
          );
        }
        return <NeonCell key={i} color={COLORS[d.type]} size={cell} kind={d.kind} withGlow={withGlow} />;
      })}
    </View>
  );
});

/** Yan paneldeki ışıklı bilgi kartı (etiket + değer). */
function StatCard({ label, value, color = NEON.text, children }: { label: string; value: number | string; color?: string; children?: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>{label}</Text>
      <Text
        style={[styles.cardValue, { color, textShadowColor: rgba(color, 0.55) }]}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
      >
        {value}
      </Text>
      {children}
    </View>
  );
}

/** Sıradaki / tutulan parça kartı: parça neon hücrelerle çizilir. */
function PieceCard({ label, type, withGlow }: { label: string; type: PieceType | null; withGlow: boolean }) {
  const size = 13;
  const rows = type ? getShape(type, 0).filter((r) => r.some(Boolean)) : [];
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>{label}</Text>
      <View style={styles.pieceBox}>
        {rows.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row' }}>
            {row.map((filled, c) =>
              filled && type ? (
                <NeonCell key={c} color={COLORS[type]} size={size} kind="locked" withGlow={withGlow} />
              ) : (
                <View key={c} style={{ width: size, height: size }} />
              ),
            )}
          </View>
        ))}
      </View>
    </View>
  );
}

/** Tahtanın dört köşesindeki ışıklı "HUD" köşelikleri. */
function Corners({ color }: { color: string }) {
  const base = { position: 'absolute', width: 14, height: 14, borderColor: color, pointerEvents: 'none' } as const;
  const w = 2;
  const o = -4;
  return (
    <>
      <View style={[base, { top: o, left: o, borderTopWidth: w, borderLeftWidth: w, borderTopLeftRadius: 8 }]} />
      <View style={[base, { top: o, right: o, borderTopWidth: w, borderRightWidth: w, borderTopRightRadius: 8 }]} />
      <View style={[base, { bottom: o, left: o, borderBottomWidth: w, borderLeftWidth: w, borderBottomLeftRadius: 8 }]} />
      <View style={[base, { bottom: o, right: o, borderBottomWidth: w, borderRightWidth: w, borderBottomRightRadius: 8 }]} />
    </>
  );
}

function RepeatButton({
  label,
  onPress,
  repeat = false,
  accent = NEON.cyan,
  style,
}: {
  label: string;
  onPress: () => void;
  repeat?: boolean;
  /** Butonun neon rengi */
  accent?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const delayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeatTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  const stop = useCallback(() => {
    if (delayTimer.current) clearTimeout(delayTimer.current);
    if (repeatTimer.current) clearInterval(repeatTimer.current);
    delayTimer.current = null;
    repeatTimer.current = null;
  }, []);

  useEffect(() => stop, [stop]);

  const start = () => {
    stop();
    onPress();
    if (!repeat) return;
    delayTimer.current = setTimeout(() => {
      repeatTimer.current = setInterval(onPress, 70);
    }, 180);
  };

  return (
    <Pressable
      onPressIn={start}
      onPressOut={stop}
      style={({ pressed }) => [
        styles.btn,
        { borderColor: rgba(accent, 0.5), backgroundColor: rgba(accent, 0.07) },
        style,
        pressed && { backgroundColor: rgba(accent, 0.24), borderColor: accent, boxShadow: glow(accent, 16, 0.6) },
      ]}
    >
      <Text style={[styles.btnText, { color: accent }]} selectable={false}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function TetrisScreen({ onExit }: GameProps) {
  const [settings] = useSettings();
  const [game, setGame] = useState<GameState | null>(null);
  const [paused, setPaused] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [best, setBest] = useState(0);
  const [newRecord, setNewRecord] = useState(false);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [burst, setBurst] = useState<FxBurst | null>(null);

  const pausedRef = useRef(false);
  const settingsRef = useRef(settings);
  const levelRef = useRef(1);
  const reduceMotionRef = useRef(false);
  const sfxTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const musicWantedRef = useRef(false);
  const bestRef = useRef(0);
  const cellRef = useRef(24);
  const lastTickRef = useRef(0);
  const gestureRef = useRef({ anchorX: 0, anchorY: 0, moved: false, start: 0 });

  // Rastgele başlangıç sunucu tarafı üretimiyle çakışmasın diye yüklendikten sonra kurulur.
  // Mod ayarı okunana kadar oyun kurulmaz (yanlış modda başlayıp sıfırlanmasın).
  const settingsReady = useSettingsReady();
  const wantMode: GameMode = settings.tetrisHardcore ? 'hardcore' : 'normal';
  useEffect(() => {
    if (settingsReady) setGame((g) => g ?? newGame(Math.random, wantMode));
  }, [settingsReady, wantMode]);

  // Rekor, oynanan moda göre yüklenir
  const mode: GameMode = game?.mode ?? wantMode;
  useEffect(() => {
    let alive = true;
    loadJSON<number>(bestKeyFor(mode), 0).then((v) => {
      if (!alive) return;
      bestRef.current = v;
      setBest(v);
    });
    return () => {
      alive = false;
    };
  }, [mode]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  const shake = useShake();
  const reduceMotion = useReduceMotion();
  useEffect(() => {
    reduceMotionRef.current = reduceMotion;
  }, [reduceMotion]);
  const currentLevel = game?.level ?? 1;
  useEffect(() => {
    levelRef.current = currentLevel;
  }, [currentLevel]);
  useEffect(
    () => () => {
      sfxTimers.current.forEach(clearTimeout);
      sfxTimers.current = [];
    },
    [],
  );

  const act = useCallback((fn: (s: GameState) => GameState) => {
    setGame((prev) => (!prev || prev.gameOver || pausedRef.current ? prev : fn(prev)));
  }, []);

  const restart = () => {
    rewindMusic('tetris');
    setGame(newGame(Math.random, wantMode));
    setPaused(false);
    setNewRecord(false);
  };

  // Zaman ilerletme (yerçekimi + kilit gecikmesi)
  const running = !!game && !game.gameOver && !paused;
  useEffect(() => {
    if (!running) return;
    lastTickRef.current = Date.now();
    const id = setInterval(() => {
      const now = Date.now();
      const dt = Math.min(now - lastTickRef.current, 100);
      lastTickRef.current = now;
      act((s) => tick(s, dt));
    }, TICK_MS);
    return () => clearInterval(id);
  }, [running, act]);

  // Müzik: oyun çalışırken ve ayar açıkken çalar; duraklatınca, oyun bitince ve ekrandan çıkınca durur.
  // Ayarlar açıkken (oyun duraklamışken) de çalar ki ses düzeyini ayarlarken duyulsun.
  // Kullanıcı kendi müziğini seçtiyse (BackgroundMusicHost çalıyor) Tetris'in kendi melodisi susar.
  const builtInMusicAllowed = useBuiltInMusicAllowed();
  const musicOn = settings.music && builtInMusicAllowed && (running || settingsOpen);
  const { musicVolume } = settings;
  useEffect(() => {
    setMusicVolume('tetris', musicVolume);
  }, [musicVolume]);
  useEffect(() => {
    musicWantedRef.current = musicOn;
    setMusic('tetris', musicOn);
  }, [musicOn]);
  useEffect(() => () => setMusic('tetris', false), []);
  // Tarayıcılar sesi ilk dokunuştan önce engelleyebilir; dokunuş/tuşta tekrar dene.
  const nudgeMusic = useCallback(() => {
    if (musicWantedRef.current) setMusic('tetris', true);
  }, []);

  // Ses ve titreşim
  const event = game?.event ?? null;
  useEffect(() => {
    if (!event) return;
    const { sound, sfxVolume, vibration, effects } = settingsRef.current;
    const plan = planEffects(event, levelRef.current);

    if (sound) {
      // Sade bir hızlı düşürmede "kilit" sesi yerine ağır düşme vuruşu çalar (plan.sounds içinde)
      if (!(event.hard && event.kind === 'lock')) playSound(SOUND_FOR[event.kind], sfxVolume);
      for (const extra of plan.sounds) {
        if (extra.delayMs <= 0) {
          playSound(extra.name, sfxVolume);
        } else {
          const t = setTimeout(() => {
            const cur = settingsRef.current;
            if (cur.sound) playSound(extra.name, cur.sfxVolume);
          }, extra.delayMs);
          sfxTimers.current.push(t);
        }
      }
    }
    if (vibration) haptic(HAPTIC_FOR[event.kind]);

    // Görsel efektler: ayar açıkken ve cihaz "hareketi azalt" demiyorsa
    if (effects && !reduceMotionRef.current) {
      shake.trigger(plan.shake);
      if (plan.flash || plan.callouts.length > 0) {
        setBurst({ id: event.id, rows: event.rows, rowCells: event.rowCells, plan });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- shake.trigger kararlıdır; yalnızca olay değişince çalışmalı
  }, [event]);

  // Rekor
  const isOver = game?.gameOver ?? false;
  const finalScore = game?.score ?? 0;
  useEffect(() => {
    if (isOver && finalScore > bestRef.current) {
      bestRef.current = finalScore;
      setBest(finalScore);
      setNewRecord(true);
      saveJSON(bestKeyFor(mode), finalScore);
    }
  }, [isOver, finalScore, mode]);

  // Görev ve başarımlar için istatistikler (oyundaki kesin sayaçların farkları bildirilir)
  const statLines = game?.lines ?? 0;
  const statTetrises = game?.tetrises ?? 0;
  const statScore = game?.score ?? 0;
  const statLevel = game?.level ?? 1;
  const prevStats = useRef({ lines: 0, tetrises: 0 });
  useEffect(() => {
    const d = statLines - prevStats.current.lines;
    if (d > 0) record('tt.lines', d);
    prevStats.current.lines = statLines; // yeni oyunda 0'a döner
  }, [statLines]);
  useEffect(() => {
    const d = statTetrises - prevStats.current.tetrises;
    if (d > 0) record('tt.tetrises', d);
    prevStats.current.tetrises = statTetrises;
  }, [statTetrises]);
  // Hardcore'da seviyeler çok hızlı geldiği için skor ve seviye başarımlarına yalnızca normal mod sayılır.
  const countsForRecords = mode === 'normal';
  useEffect(() => {
    if (countsForRecords && statScore > 0) record('tt.bestScore', statScore);
  }, [statScore, countsForRecords]);
  useEffect(() => {
    if (countsForRecords && statLevel > 1) record('tt.maxLevel', statLevel);
  }, [statLevel, countsForRecords]);
  useEffect(() => {
    if (isOver) record('tt.games', 1);
  }, [isOver]);

  // Uygulama arka plana geçince otomatik duraklat
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state !== 'active') setPaused(true);
    });
    return () => sub.remove();
  }, []);

  // Klavye (web)
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      const k = e.key;
      nudgeMusic();
      if (k === 'ArrowLeft') act((s) => moveHorizontal(s, -1));
      else if (k === 'ArrowRight') act((s) => moveHorizontal(s, 1));
      else if (k === 'ArrowDown') act((s) => softDrop(s));
      else if (k === 'ArrowUp' || k === 'x' || k === 'X') act((s) => rotate(s, 1));
      else if (k === 'z' || k === 'Z') act((s) => rotate(s, -1));
      else if (k === ' ') act((s) => hardDrop(s));
      else if (k === 'c' || k === 'C') act((s) => holdPiece(s));
      else if (k === 'p' || k === 'P') setPaused((p) => !p);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [act, nudgeMusic]);

  // Dokunmatik hareketler:
  //  - sağa/sola sürükle: parçayı kaydır (parmağı hücre hızıyla takip eder)
  //  - aşağı sürükle: yumuşak düşür
  //  - kısa dokunuş: döndür
  //  - hızlı aşağı fırlat: hızlı düşür
  //  - hızlı yukarı fırlat: parçayı sakla (hold)
  const [pan] = useState(() =>
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: () => {
        nudgeMusic();
        const g = gestureRef.current;
        g.anchorX = 0;
        g.anchorY = 0;
        g.moved = false;
        g.start = Date.now();
      },
      onPanResponderMove: (_e, gs) => {
        const g = gestureRef.current;
        const stepX = cellRef.current * 0.9;
        const stepY = cellRef.current * 0.8;
        while (gs.dx - g.anchorX >= stepX) {
          act((s) => moveHorizontal(s, 1));
          g.anchorX += stepX;
          g.moved = true;
        }
        while (gs.dx - g.anchorX <= -stepX) {
          act((s) => moveHorizontal(s, -1));
          g.anchorX -= stepX;
          g.moved = true;
        }
        while (gs.dy - g.anchorY >= stepY) {
          act((s) => softDrop(s));
          g.anchorY += stepY;
          g.moved = true;
        }
        if (Math.abs(gs.dx) > TAP_SLOP || Math.abs(gs.dy) > TAP_SLOP) g.moved = true;
      },
      onPanResponderRelease: (_e, gs) => {
        const g = gestureRef.current;
        const elapsed = Date.now() - g.start;
        const vertical = Math.abs(gs.dy) > Math.abs(gs.dx);
        if (!g.moved && elapsed < TAP_MAX_MS) {
          act((s) => rotate(s, 1));
        } else if (vertical && gs.dy > FLICK_MIN_DIST && gs.vy > FLICK_VELOCITY) {
          act((s) => hardDrop(s));
        } else if (vertical && gs.dy < -FLICK_MIN_DIST && gs.vy < -FLICK_VELOCITY * 0.6) {
          act((s) => holdPiece(s));
        }
      },
    }),
  );

  const onAreaLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setArea({ w: width, h: height });
  };

  const cell =
    area.w > 0
      ? Math.max(12, Math.min(36, Math.floor(Math.min((area.w - SIDE_WIDTH - 12 - 4) / COLS, (area.h - 8 - 4) / ROWS))))
      : 0;
  useEffect(() => {
    if (cell > 0) cellRef.current = cell;
  }, [cell]);

  const lines = game && cell > 0 ? buildDisplay(game, settings.ghost) : null;

  const openSettings = () => {
    setPaused(true);
    setSettingsOpen(true);
  };
  // Hardcore anahtarı değiştiyse oyun yeni modda baştan başlar (mod oyun boyunca sabittir).
  const closeSettings = () => {
    setSettingsOpen(false);
    if (game && game.mode !== wantMode) {
      rewindMusic('tetris');
      setGame(newGame(Math.random, wantMode));
      setNewRecord(false);
    }
  };
  const hardcore = mode === 'hardcore';
  const lpl = linesPerLevel(mode);
  // Yığın tahtanın üst 6 satırına çıkınca çerçeve kırmızıya döner (tehlike uyarısı)
  const danger = !!game && !game.gameOver && game.board.slice(0, 6).some((row) => row.some((v) => v !== 0));
  const frameColor = danger ? NEON.danger : hardcore ? NEON.magenta : NEON.cyan;

  return (
    <SafeAreaView style={styles.container} onTouchStart={nudgeMusic}>
      <View style={styles.header}>
        <Pressable onPress={onExit} hitSlop={10}>
          <Text style={styles.backBtn}>‹ GERİ</Text>
        </Pressable>
        <View style={styles.titleRow}>
          <Text style={[styles.title, hardcore && styles.titleHard]}>TETRİS</Text>
          {hardcore && (
            <View style={styles.hardBadge}>
              <Text style={styles.hardBadgeText}>HARDCORE</Text>
            </View>
          )}
        </View>
        <View style={styles.headerRight}>
          <Pressable
            style={styles.iconBtn}
            onPress={() => setPaused((p) => !p)}
            hitSlop={6}
            disabled={!game || game.gameOver}
          >
            <Text style={styles.iconText}>{paused ? '▶' : '⏸'}</Text>
          </Pressable>
          <Pressable style={styles.iconBtn} onPress={openSettings} hitSlop={6}>
            <Text style={styles.iconText}>⚙</Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.playWrap, webNoTouch]} onLayout={onAreaLayout} {...pan.panHandlers}>
        {lines && (
          <View style={styles.playArea}>
            <Animated.View
              style={[
                styles.boardFrame,
                {
                  borderColor: frameColor,
                  boxShadow: `${glow(frameColor, danger ? 30 : 22, danger ? 0.75 : 0.42)}, inset 0 0 18px ${rgba(frameColor, 0.14)}`,
                },
                shake.style,
              ]}
            >
              <Corners color={frameColor} />
              <View style={{ width: cell * COLS, height: cell * ROWS, backgroundColor: NEON.board, borderRadius: 7, overflow: 'hidden' }}>
                {lines.map((line, r) => (
                  <BoardRow key={r} line={line} cell={cell} withGlow={settings.effects} />
                ))}
                <EffectsLayer burst={burst} cell={cell} />

                {game?.gameOver && (
                  <View style={styles.overlay}>
                    <Text style={[styles.overlayTitle, { color: NEON.pink, textShadowColor: rgba(NEON.pink, 0.7) }]}>OYUN BİTTİ</Text>
                    <Text style={styles.overlayText}>SKOR {game.score}</Text>
                    {newRecord && <Text style={styles.record}>★ YENİ REKOR ★</Text>}
                    <Pressable style={styles.overlayBtn} onPress={restart}>
                      <Text style={styles.overlayBtnText}>TEKRAR OYNA</Text>
                    </Pressable>
                  </View>
                )}
                {paused && !game?.gameOver && !settingsOpen && (
                  <View style={styles.overlay}>
                    <Text style={styles.overlayTitle}>DURAKLATILDI</Text>
                    <Pressable style={styles.overlayBtn} onPress={() => setPaused(false)}>
                      <Text style={styles.overlayBtnText}>DEVAM</Text>
                    </Pressable>
                  </View>
                )}
              </View>
            </Animated.View>

            <View style={styles.side}>
              <StatCard label="SKOR" value={game?.score ?? 0} color={NEON.cyan} />
              <StatCard label="REKOR" value={Math.max(best, game?.score ?? 0)} color={NEON.amber} />
              <StatCard label="SATIR" value={game?.lines ?? 0} />
              <StatCard label="SEVİYE" value={game?.level ?? 1} color={hardcore ? NEON.magenta : NEON.green}>
                <View style={styles.levelTrack}>
                  <View
                    style={[
                      styles.levelFill,
                      {
                        width: `${((game?.lines ?? 0) % lpl) * (100 / lpl)}%`,
                        backgroundColor: hardcore ? NEON.magenta : NEON.green,
                        boxShadow: glow(hardcore ? NEON.magenta : NEON.green, 8, 0.9),
                      },
                    ]}
                  />
                </View>
              </StatCard>
              <PieceCard label="SIRADAKİ" type={game?.next ?? null} withGlow={settings.effects} />
              <PieceCard label="TUT" type={game?.hold ?? null} withGlow={settings.effects} />
            </View>
          </View>
        )}
      </View>

      {settings.showButtons && (
        <View style={styles.controls}>
          <View style={styles.controlRow}>
            <RepeatButton label="◀" repeat onPress={() => act((s) => moveHorizontal(s, -1))} />
            <RepeatButton label="▼" repeat onPress={() => act((s) => softDrop(s))} />
            <RepeatButton label="▶" repeat onPress={() => act((s) => moveHorizontal(s, 1))} />
          </View>
          <View style={styles.controlRow}>
            <RepeatButton label="↻ Döndür" accent={NEON.violet} onPress={() => act((s) => rotate(s, 1))} />
            <RepeatButton label="⤓ Düşür" accent={NEON.pink} onPress={() => act((s) => hardDrop(s))} />
            <RepeatButton label="⇄ Tut" accent={NEON.amber} onPress={() => act((s) => holdPiece(s))} />
          </View>
        </View>
      )}
      <Text style={styles.hint}>
        {Platform.OS === 'web'
          ? 'Klavye: ← → ↓ · ↑/X döndür · Z ters · Boşluk düşür · C tut · P duraklat   |   Dokunma: kaydır, dokun = döndür, aşağı fırlat = düşür, yukarı fırlat = tut'
          : 'Kaydır: hareket · Dokun: döndür · Aşağı fırlat: düşür · Yukarı fırlat: tut'}
      </Text>

      {settingsOpen && <SettingsPanel ghost effects hardcore buttons onClose={closeSettings} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: NEON.bg, backgroundImage: NEON.bgGradient, paddingHorizontal: 20 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 },
  headerRight: { flexDirection: 'row', gap: 10 },
  backBtn: { color: NEON.dim, fontSize: 13, fontWeight: '700', letterSpacing: 1.5, fontFamily: MONO },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: rgba(NEON.cyan, 0.35),
    backgroundColor: rgba(NEON.cyan, 0.06),
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { color: NEON.cyan, fontSize: 16 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  title: {
    color: NEON.cyan,
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: 5,
    fontFamily: MONO,
    textShadowColor: rgba(NEON.cyan, 0.8),
    textShadowRadius: 12,
    textShadowOffset: { width: 0, height: 0 },
  },
  titleHard: { color: NEON.magenta, textShadowColor: rgba(NEON.magenta, 0.8) },
  hardBadge: {
    borderWidth: 1,
    borderColor: NEON.magenta,
    backgroundColor: rgba(NEON.magenta, 0.14),
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  hardBadgeText: { color: NEON.magenta, fontSize: 9, fontWeight: '800', letterSpacing: 1.2, fontFamily: MONO },
  playWrap: { flex: 1 },
  playArea: { flexDirection: 'row', justifyContent: 'center', gap: 14, marginTop: 6 },
  boardFrame: { borderWidth: 1.5, borderRadius: 10, padding: 3, backgroundColor: NEON.board },
  side: { width: SIDE_WIDTH, gap: 6 },
  card: {
    borderWidth: 1,
    borderColor: rgba(NEON.cyan, 0.2),
    backgroundColor: NEON.panel,
    borderRadius: 10,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  cardLabel: { color: NEON.dim, fontSize: 9, fontWeight: '700', letterSpacing: 1.6, fontFamily: MONO },
  cardValue: {
    fontSize: 18,
    fontWeight: '800',
    fontFamily: MONO,
    marginTop: 1,
    textShadowRadius: 9,
    textShadowOffset: { width: 0, height: 0 },
  },
  levelTrack: { height: 4, borderRadius: 2, backgroundColor: rgba(NEON.cyan, 0.12), marginTop: 5, overflow: 'visible' },
  levelFill: { height: 4, borderRadius: 2 },
  pieceBox: { height: 30, marginTop: 4, justifyContent: 'center', alignItems: 'flex-start' },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(3,3,12,0.86)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  overlayTitle: {
    color: NEON.cyan,
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 3,
    fontFamily: MONO,
    textShadowColor: rgba(NEON.cyan, 0.7),
    textShadowRadius: 14,
    textShadowOffset: { width: 0, height: 0 },
  },
  overlayText: { color: NEON.text, fontSize: 16, letterSpacing: 2, fontFamily: MONO },
  record: {
    color: NEON.amber,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 2,
    fontFamily: MONO,
    textShadowColor: rgba(NEON.amber, 0.7),
    textShadowRadius: 10,
    textShadowOffset: { width: 0, height: 0 },
  },
  overlayBtn: {
    borderWidth: 1.5,
    borderColor: NEON.cyan,
    backgroundColor: rgba(NEON.cyan, 0.12),
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 12,
    boxShadow: glow(NEON.cyan, 16, 0.4),
  },
  overlayBtnText: { color: NEON.cyan, fontSize: 14, fontWeight: '800', letterSpacing: 2, fontFamily: MONO },
  controls: { marginTop: 8, gap: 10 },
  controlRow: { flexDirection: 'row', gap: 10 },
  btn: { flex: 1, borderWidth: 1.5, paddingVertical: 15, borderRadius: 14, alignItems: 'center' },
  btnText: { fontSize: 16, fontWeight: '700' },
  hint: { color: NEON.faint, fontSize: 11, textAlign: 'center', marginTop: 8, marginBottom: 4 },
});
