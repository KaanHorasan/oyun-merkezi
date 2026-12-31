import GameOverStats from '../blocks/GameOverStats';
import { FloatText } from '../blocks/Juice';
import { addGems, THEMES, useShop } from '@/lib/shop';
import ClearFx from '../blocks/ClearFx';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { Animated, AppState, PanResponder, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import type { LayoutChangeEvent, StyleProp, ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import SettingsPanel from '@/components/SettingsPanel';
import { haptic, playSound, preloadSounds, rewindMusic, setMusic, setMusicVolume } from '@/lib/feedback';
import { useBuiltInMusicAllowed } from '@/lib/musicLibrary';
import type { HapticKind, SoundName } from '@/lib/feedback';
import { record } from '@/lib/progress/progress';
import { useSettings, useSettingsReady } from '@/lib/settings';
import { loadJSON, saveJSON } from '@/lib/storage';
import type { GameProps } from '../types';
import { COLORS, darken, glow, rgba } from './colors';
import { GemCell } from './GemCell';
import type { CellKind } from './GemCell';
import { JokerPicker, PowerBar } from './PowerUI';
import { sameVisual } from './render';
import type { PowerKind } from './powers';
import { POWER_COLOR, SERIF, UI } from './theme';
import { planEffects } from './effects';
import { EffectsLayer, useReduceMotion, useShake } from './TetrisEffects';
import type { FxBurst } from './TetrisEffects';
import {
  COLS,
  PIECE_TYPES,
  ROWS,
  getGhost,
  getShape,
  activatePower,
  hardDrop,
  holdPiece,
  markCell,
  linesPerLevel,
  moveHorizontal,
  newGame,
  pieceCells,
  rotate,
  softDrop,
  tick,
} from './logic';
import type { GameEventKind, GameMode, GameState, PieceType } from './logic';

const SIDE_WIDTH = 84;
const TICK_MS = 40;
// Rekorlar mod ve güçlendirme durumuna göre ayrı tutulur (skorlar birbirine karışmasın)
const bestKeyFor = (mode: GameMode, powerups: boolean) => 'tetris:best' + (mode === 'hardcore' ? ':hardcore' : '') + (powerups ? ':power' : '');

// Dokunmatik hareket ayarları
const FLICK_VELOCITY = 1.1; // px/ms: bundan hızlı aşağı fırlatma = hızlı düşür
const FLICK_MIN_DIST = 60; // px
const TAP_MAX_MS = 300;
const TAP_SLOP = 10; // px

// Güç kullanımının sesi planEffects içindeki ek seslerle çalınır; ayrıca temel ses yok
const SOUND_FOR: Record<GameEventKind, SoundName | null> = {
  rotate: 'rotate',
  hold: 'hold',
  lock: 'lock',
  clear: 'clear',
  tetris: 'tetris',
  levelup: 'levelup',
  gameover: 'gameover',
  power: null,
};
const HAPTIC_FOR: Record<GameEventKind, HapticKind> = {
  rotate: 'select',
  hold: 'light',
  lock: 'light',
  clear: 'medium',
  tetris: 'success',
  levelup: 'success',
  gameover: 'error',
  power: 'medium',
};

const webNoTouch: ViewStyle | undefined =
  Platform.OS === 'web' ? ({ touchAction: 'none', userSelect: 'none' } as unknown as ViewStyle) : undefined;

/**
 * Tahta + hayalet + aktif parçayı satır satır metne çevirir. Her hücre iki karakterdir:
 * 1. karakter: '.' boş · büyük harf (I O T S Z J L) yerleşmiş blok · küçük harf hayalet parça · A-G düşen (aktif) parça.
 * 2. karakter: '.' normal · b/s/l/j özel blok (bomba/yavaşlat/lazer/joker) · x bomba hazırlanmış düşen parça.
 * (Satırlar metin olduğu için değişmeyen satırlar yeniden çizilmez.)
 */
const ACTIVE_CHARS = 'ABCDEFG';
const POWER_CODE: Record<PowerKind, string> = { bomb: 'b', slow: 's', laser: 'l', joker: 'j' };
const POWER_FROM_CODE: Record<string, PowerKind> = { b: 'bomb', s: 'slow', l: 'laser', j: 'joker' };

function buildDisplay(game: GameState, showGhost: boolean): string[] {
  const grid: string[][] = game.board.map((row) => row.map((v) => (v === 0 ? '.' : PIECE_TYPES[v - 1])));
  const power: string[][] = game.marks.map((row) => row.map((m) => (m ? POWER_CODE[m] : '.')));
  if (showGhost && !game.gameOver) {
    for (const [r, c] of pieceCells(getGhost(game))) {
      if (r >= 0 && r < ROWS && grid[r][c] === '.') grid[r][c] = game.current.type.toLowerCase();
    }
  }
  const activeChar = ACTIVE_CHARS[PIECE_TYPES.indexOf(game.current.type)];
  for (const [r, c] of pieceCells(game.current)) {
    if (r >= 0 && r < ROWS) {
      grid[r][c] = activeChar;
      power[r][c] = game.armedBomb ? 'x' : '.';
    }
  }
  if (game.pmark) {
    const [mr, mc] = markCell(game.current, game.pmark);
    if (mr >= 0 && mr < ROWS && mc >= 0 && mc < COLS) power[mr][mc] = POWER_CODE[game.pmark.kind];
  }
  return grid.map((row, r) => row.map((ch, c) => ch + power[r][c]).join(''));
}

function decode(ch: string): { type: PieceType; kind: CellKind } | null {
  if (ch === '.') return null;
  const active = ACTIVE_CHARS.indexOf(ch);
  if (active >= 0) return { type: PIECE_TYPES[active], kind: 'active' };
  if (ch === ch.toLowerCase()) return { type: ch.toUpperCase() as PieceType, kind: 'ghost' };
  return { type: ch as PieceType, kind: 'locked' };
}

const BoardRow = memo(function BoardRow({ line, cell, withGlow }: { line: string; cell: number; withGlow: boolean }) {
  const cells: React.ReactNode[] = [];
  for (let i = 0; i < COLS; i++) {
    const d = decode(line[i * 2]);
    if (!d) {
      // Boş hücre: ızgara çizgisi yerine küçük bir elmas (kafes deseni)
      cells.push(
        <View key={i} style={{ width: cell, height: cell, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 4, height: 4, borderWidth: 1, borderColor: UI.goldFaint, transform: [{ rotate: '45deg' }] }} />
        </View>,
      );
      continue;
    }
    const code = line[i * 2 + 1];
    cells.push(
      <GemCell
        key={i}
        color={COLORS[d.type]}
        size={cell}
        kind={d.kind}
        withGlow={withGlow}
        power={POWER_FROM_CODE[code]}
        armed={code === 'x'}
      />,
    );
  }
  return <View style={{ flexDirection: 'row' }}>{cells}</View>;
});

/** Yan paneldeki levha: küçük bir elmas işaretli etiket + değer. */
function StatCard({ label, value, color = UI.cream, children }: { label: string; value: number | string; color?: string; children?: React.ReactNode }) {
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={styles.cardGem} />
        <Text style={styles.cardLabel}>{label}</Text>
      </View>
      <Text style={[styles.cardValue, { color }]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
        {value}
      </Text>
      {children}
    </View>
  );
}

/** Seviye ilerlemesi: her seviye için bir elmas; dolan elmaslar altın yanar. */
function LevelGems({ filled, total, color }: { filled: number; total: number; color: string }) {
  return (
    <View style={styles.levelRow}>
      {Array.from({ length: total }, (_, i) => (
        <View
          key={i}
          style={[
            styles.levelGem,
            i < filled
              ? { backgroundColor: color, borderColor: '#fff7d6', boxShadow: glow(color, 7, 0.8) }
              : { borderColor: UI.goldDim },
          ]}
        />
      ))}
    </View>
  );
}

/** Sıradaki / tutulan parça levhası: parça taşlarla çizilir. */
function PieceCard({ label, type }: { label: string; type: PieceType | null }) {
  const size = 13;
  const rows = type ? getShape(type, 0).filter((r) => r.some(Boolean)) : [];
  return (
    <View style={styles.card}>
      <View style={styles.cardHead}>
        <View style={styles.cardGem} />
        <Text style={styles.cardLabel}>{label}</Text>
      </View>
      <View style={styles.pieceBox}>
        {rows.map((row, r) => (
          <View key={r} style={{ flexDirection: 'row' }}>
            {row.map((filled, c) =>
              filled && type ? (
                <GemCell key={c} color={COLORS[type]} size={size} kind="active" withGlow={false} />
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

/** Tahta çerçevesinin köşelerindeki ve orta kenarlarındaki altın elmas süsler. */
function Ornaments({ color }: { color: string }) {
  const gem = (pos: object, size: number, key: string) => (
    <View
      key={key}
      style={[
        { position: 'absolute', width: size, height: size, backgroundColor: color, borderWidth: 1, borderColor: '#fff7d6', pointerEvents: 'none' },
        { transform: [{ rotate: '45deg' }] },
        pos,
      ]}
    />
  );
  const big = 11;
  const small = 7;
  const o = -7;
  return (
    <>
      {gem({ top: o, left: o }, big, 'tl')}
      {gem({ top: o, right: o }, big, 'tr')}
      {gem({ bottom: o, left: o }, big, 'bl')}
      {gem({ bottom: o, right: o }, big, 'br')}
      {gem({ top: -5, alignSelf: 'center' }, small, 'tm')}
      {gem({ bottom: -5, alignSelf: 'center' }, small, 'bm')}
    </>
  );
}

/** Zemindeki soluk sekiz köşeli yıldız motifi: iki üst üste kare, iki tane de yarım adım döndürülmüş. */
function StarMotif() {
  const sq = (size: number, rot: string, key: string) => (
    <View
      key={key}
      style={{
        position: 'absolute',
        width: size,
        height: size,
        left: '50%',
        marginLeft: -size / 2,
        top: 70,
        borderWidth: 1,
        borderColor: 'rgba(227,178,77,0.11)',
        transform: [{ rotate: rot }],
      }}
    />
  );
  return (
    <View style={[StyleSheet.absoluteFill, { pointerEvents: 'none' }]}>
      {sq(560, '0deg', 'a')}
      {sq(560, '45deg', 'b')}
      {sq(390, '22.5deg', 'c')}
      {sq(390, '67.5deg', 'd')}
    </View>
  );
}

function RepeatButton({
  label,
  onPress,
  repeat = false,
  accent = UI.cream,
  style,
}: {
  label: string;
  onPress: () => void;
  repeat?: boolean;
  /** Butonun vurgu rengi */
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
        {
          borderColor: rgba(accent, 0.4),
          borderBottomColor: darken(accent, 0.62),
          backgroundColor: rgba(accent, 0.09),
          backgroundImage: 'linear-gradient(180deg, rgba(255,255,255,0.1) 0%, rgba(255,255,255,0) 70%)',
        },
        style,
        // Basılınca düğme çökmüş gibi görünür (alt kenarı incelir, 2 piksel aşağı kayar)
        pressed && {
          transform: [{ translateY: 2 }],
          borderBottomWidth: 2,
          paddingBottom: 13,
          backgroundColor: rgba(accent, 0.22),
          borderColor: rgba(accent, 0.8),
          boxShadow: glow(accent, 14, 0.45),
        },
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
  // Oyun durumunun asıl kaynağı gameRef; React durumu (game) yalnızca ekranda bir şey değişince güncellenir.
  // Döngü saniyede 25 kez çalışır ama çoğu turda yalnızca iç sayaçlar ilerler; o turlarda yeniden çizim yapılmaz.
  const [game, setGameState] = useState<GameState | null>(null);
  const gameRef = useRef<GameState | null>(null);
  const shownRef = useRef<GameState | null>(null);
  const commit = useCallback((next: GameState | null) => {
    gameRef.current = next;
    shownRef.current = next;
    setGameState(next);
  }, []);
  const [paused, setPaused] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [best, setBest] = useState(0);
  const [newRecord, setNewRecord] = useState(false);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [burst, setBurst] = useState<FxBurst | null>(null);
  // Joker seçici açıkken hangi güç yuvası kullanılıyor (oyun bu sırada duraklar)
  const [jokerSlot, setJokerSlot] = useState<number | null>(null);

  const pausedRef = useRef(false);
  const settingsRef = useRef(settings);
  const levelRef = useRef(1);
  const reduceMotionRef = useRef(false);
  const sfxTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const pressPowerRef = useRef<(slot: number) => void>(() => {});
  const musicWantedRef = useRef(false);
  const bestRef = useRef(0);
  const cellRef = useRef(24);
  const lastTickRef = useRef(0);
  const gestureRef = useRef({ anchorX: 0, anchorY: 0, moved: false, start: 0 });

  // Rastgele başlangıç sunucu tarafı üretimiyle çakışmasın diye yüklendikten sonra kurulur.
  // Mod ayarı okunana kadar oyun kurulmaz (yanlış modda başlayıp sıfırlanmasın).
  const settingsReady = useSettingsReady();
  const wantMode: GameMode = settings.tetrisHardcore ? 'hardcore' : 'normal';
  const wantPowerups = settings.tetrisPowerups;
  useEffect(() => {
    if (settingsReady && !gameRef.current) commit(newGame(Math.random, wantMode, wantPowerups));
  }, [settingsReady, wantMode, wantPowerups, commit]);

  // Rekor, oynanan moda göre yüklenir
  const mode: GameMode = game?.mode ?? wantMode;
  const powerups = game?.powerups ?? wantPowerups;
  useEffect(() => {
    let alive = true;
    loadJSON<number>(bestKeyFor(mode, powerups), 0).then((v) => {
      if (!alive) return;
      bestRef.current = v;
      setBest(v);
    });
    return () => {
      alive = false;
    };
  }, [mode, powerups]);

  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);
  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);
  // Oyunda çalacak sesleri baştan hazırla; ilk çalışta yüklenip oyunu takıltmasınlar
  useEffect(() => {
    const t = setTimeout(
      () => preloadSounds(['rotate', 'hold', 'lock', 'clear', 'tetris', 'levelup', 'gameover', 'harddrop', 'combo1', 'combo2', 'combo3', 'b2b']),
      600,
    );
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!wantPowerups) return;
    const t = setTimeout(() => preloadSounds(['powerup', 'bomb', 'laser', 'slow', 'joker']), 1200);
    return () => clearTimeout(t);
  }, [wantPowerups]);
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
    const prev = gameRef.current;
    if (!prev || prev.gameOver || pausedRef.current) return;
    const next = fn(prev);
    if (next === prev) return;
    const shown = shownRef.current;
    gameRef.current = next;
    // Ekranda görünen bir şey değiştiyse çiz; yalnızca sayaçlar ilerlediyse atla
    if (!shown || !sameVisual(shown, next)) {
      shownRef.current = next;
      setGameState(next);
    }
  }, []);

  const restart = () => {
    rewindMusic('tetris');
    commit(newGame(Math.random, wantMode, wantPowerups));
    setJokerSlot(null);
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
  const shop = useShop();
  const theme = THEMES[shop.theme];
  const event = game?.event ?? null;
  const [pop, setPop] = useState({ id: 0, text: '' });
  const [runGems, setRunGems] = useState(0);
  const prevScore = useRef<number | null>(null);
  const liveScore = game?.score;
  useEffect(() => {
    if (liveScore === undefined) return;
    const gain = liveScore - (prevScore.current ?? liveScore);
    prevScore.current = liveScore;
    if (liveScore === 0) setRunGems(0);
    // Küçük düşürme puanları yazı çıkarmasın
    if (gain >= 40) setPop((p) => ({ id: p.id + 1, text: `+${gain}` }));
  }, [liveScore]);
  useEffect(() => {
    if (!event) return;
    const { sound, sfxVolume, vibration, effects } = settingsRef.current;
    const plan = planEffects(event, levelRef.current);
    if (event.rows.length) {
      const gems = event.rows.length + (event.kind === 'tetris' ? 4 : 0);
      addGems(gems);
      setRunGems((n) => n + gems);
    }

    if (sound) {
      // Sade bir hızlı düşürmede "kilit" sesi yerine ağır düşme vuruşu çalar (plan.sounds içinde)
      const base = SOUND_FOR[event.kind];
      if (base && !(event.hard && event.kind === 'lock')) playSound(base, sfxVolume);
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
      if (plan.flash || plan.callouts.length > 0 || plan.cellBurst > 0) {
        setBurst({ id: event.id, rows: event.rows, rowCells: event.rowCells, popped: event.popped, plan });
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
      saveJSON(bestKeyFor(mode, powerups), finalScore);
    }
  }, [isOver, finalScore, mode, powerups]);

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
  // Hardcore'da seviyeler çok hızlı geldiği, güçlendirmeler de oyunu kolaylaştırdığı için skor ve seviye başarımlarına yalnızca klasik normal mod sayılır.
  const countsForRecords = mode === 'normal' && !powerups;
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
      else if (k === '1' || k === '2' || k === '3') pressPowerRef.current(Number(k) - 1);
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
      ? Math.max(12, Math.min(64, Math.floor(Math.min((area.w - SIDE_WIDTH - 8 - 14) / COLS, (area.h - 8 - 14) / ROWS))))
      : 0;
  useEffect(() => {
    if (cell > 0) cellRef.current = cell;
  }, [cell]);

  const lines = game && cell > 0 ? buildDisplay(game, settings.ghost) : null;

  const openSettings = () => {
    setPaused(true);
    setSettingsOpen(true);
  };
  // Hardcore ya da Güçlendirmeler anahtarı değiştiyse oyun yeni ayarla baştan başlar (bunlar oyun boyunca sabittir).
  const closeSettings = () => {
    setSettingsOpen(false);
    if (game && (game.mode !== wantMode || game.powerups !== wantPowerups)) {
      rewindMusic('tetris');
      commit(newGame(Math.random, wantMode, wantPowerups));
      setJokerSlot(null);
      setNewRecord(false);
    }
  };
  const hardcore = mode === 'hardcore';
  const lpl = linesPerLevel(mode);

  // Güçleri kullanma: joker önce parça seçtirir (bu sırada oyun durur), diğerleri hemen çalışır
  const pressPower = (slot: number) => {
    if (!game || game.gameOver || paused) return;
    const kind = game.powers[slot];
    if (!kind) return;
    if (kind === 'joker') {
      setJokerSlot(slot);
      setPaused(true);
      return;
    }
    act((s) => activatePower(s, slot));
  };
  const chooseJoker = (type: PieceType) => {
    const slot = jokerSlot;
    setJokerSlot(null);
    setPaused(false);
    if (slot === null) return;
    const cur = gameRef.current;
    if (cur && !cur.gameOver) commit(activatePower(cur, slot, type));
  };
  const cancelJoker = () => {
    setJokerSlot(null);
    setPaused(false);
  };
  // Klavye işleyicisi her zaman en güncel pressPower'ı çağırsın
  useEffect(() => {
    pressPowerRef.current = pressPower;
  });
  // Yığın tahtanın üst 6 satırına çıkınca çerçeve kırmızıya döner (tehlike uyarısı)
  const danger = !!game && !game.gameOver && game.board.slice(0, 6).some((row) => row.some((v) => v !== 0));
  const slowSec = game ? Math.ceil(game.slowMs / 1000) : 0;
  const frameColor = danger ? UI.ruby : slowSec > 0 ? POWER_COLOR.slow : hardcore ? UI.amethyst : UI.gold;

  return (
    <SafeAreaView style={[styles.container, theme && { backgroundColor: theme.bg, backgroundImage: 'none' }]} onTouchStart={nudgeMusic}>
      <StarMotif />
      <View style={styles.header}>
        <Pressable onPress={onExit} hitSlop={10}>
          <Text style={styles.backBtn}>‹ Geri</Text>
        </Pressable>
        <View style={styles.titleCol}>
          <View style={styles.titleRow}>
            <View style={[styles.titleGem, hardcore && { backgroundColor: UI.amethyst }]} />
            <Text style={[styles.title, hardcore && styles.titleHard]}>TETRİS</Text>
            <View style={[styles.titleGem, hardcore && { backgroundColor: UI.amethyst }]} />
          </View>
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
                  boxShadow: `${glow(frameColor, danger ? 30 : 22, danger ? 0.7 : 0.26)}, inset 0 0 14px ${rgba(frameColor, 0.12)}`,
                },
                shake.style,
              ]}
            >
              <Ornaments color={frameColor} />
              <View style={[styles.boardInner, { borderColor: rgba(frameColor, 0.4) }]}>
                <View style={{ width: cell * COLS, height: cell * ROWS, backgroundColor: theme?.board ?? UI.board }}>
                  {lines.map((line, r) => (
                    <BoardRow key={r} line={line} cell={cell} withGlow={settings.effects} />
                  ))}
                  <EffectsLayer burst={burst} cell={cell} />
                  {pop.text ? <FloatText key={pop.id} x={cell * 5} y={cell * 12} text={pop.text} /> : null}
                  {shop.anim !== 'fade' &&
                    event?.rows.flatMap((r) =>
                      Array.from({ length: COLS }, (_, c) => (
                        <ClearFx key={`${event.id}-${r}-${c}`} anim={shop.anim} x={c * cell} y={r * cell} size={cell}>
                          <View style={{ flex: 1, borderRadius: 4, backgroundColor: theme?.accent ?? UI.goldLight }} />
                        </ClearFx>
                      )),
                    )}

                  {game?.gameOver && (
                    <View style={styles.overlay}>
                      <Text style={[styles.overlayTitle, { color: UI.coral, textShadowColor: rgba(UI.coral, 0.6) }]}>OYUN BİTTİ</Text>
                      <View style={styles.divider}>
                        <View style={styles.dividerLine} />
                        <View style={styles.dividerGem} />
                        <View style={styles.dividerLine} />
                      </View>
                      <Text style={styles.overlayText}>Skor {game.score}</Text>
                      <GameOverStats game="tetris" score={game.score} best={best} gems={runGems} />
                      {newRecord && <Text style={styles.record}>◆ Yeni rekor ◆</Text>}
                      <Pressable style={({ pressed }) => [styles.goldBtn, pressed && styles.goldBtnPressed]} onPress={restart}>
                        <Text style={styles.goldBtnText}>Tekrar oyna</Text>
                      </Pressable>
                    </View>
                  )}
                  {jokerSlot !== null && !game?.gameOver && <JokerPicker onChoose={chooseJoker} onCancel={cancelJoker} />}
                  {paused && !game?.gameOver && !settingsOpen && jokerSlot === null && (
                    <View style={styles.overlay}>
                      <Text style={styles.overlayTitle}>DURAKLATILDI</Text>
                      <View style={styles.divider}>
                        <View style={styles.dividerLine} />
                        <View style={styles.dividerGem} />
                        <View style={styles.dividerLine} />
                      </View>
                      <Pressable style={({ pressed }) => [styles.goldBtn, pressed && styles.goldBtnPressed]} onPress={() => setPaused(false)}>
                        <Text style={styles.goldBtnText}>Devam</Text>
                      </Pressable>
                    </View>
                  )}
                </View>
              </View>
            </Animated.View>

            <View style={styles.side}>
              <StatCard label="SKOR" value={game?.score ?? 0} color={UI.goldLight} />
              <StatCard label="REKOR" value={Math.max(best, game?.score ?? 0)} color={UI.cream} />
              <StatCard label="SATIR" value={game?.lines ?? 0} />
              <StatCard label="SEVİYE" value={game?.level ?? 1} color={hardcore ? UI.amethyst : UI.emerald}>
                <LevelGems filled={(game?.lines ?? 0) % lpl} total={lpl} color={hardcore ? UI.amethyst : UI.gold} />
              </StatCard>
              <PieceCard label="SIRADAKİ" type={game?.next ?? null} />
              <PieceCard label="TUT" type={game?.hold ?? null} />
            </View>
          </View>
        )}
      </View>

      {game?.powerups && <PowerBar powers={game.powers} armed={game.armedBomb} slowSec={slowSec} onPress={pressPower} />}

      {settings.showButtons && (
        <View style={styles.controls}>
          <View style={styles.controlRow}>
            <RepeatButton label="◀" repeat onPress={() => act((s) => moveHorizontal(s, -1))} />
            <RepeatButton label="▼" repeat onPress={() => act((s) => softDrop(s))} />
            <RepeatButton label="▶" repeat onPress={() => act((s) => moveHorizontal(s, 1))} />
          </View>
          <View style={styles.controlRow}>
            <RepeatButton label="↻ Döndür" accent={UI.amethyst} onPress={() => act((s) => rotate(s, 1))} />
            <RepeatButton label="⤓ Düşür" accent={UI.coral} onPress={() => act((s) => hardDrop(s))} />
            <RepeatButton label="⇄ Tut" accent={UI.gold} onPress={() => act((s) => holdPiece(s))} />
          </View>
        </View>
      )}
      <Text style={styles.hint}>
        {Platform.OS === 'web'
          ? 'Klavye: ← → ↓ · ↑/X döndür · Z ters · Boşluk düşür · C tut · 1-3 güç · P duraklat   |   Dokunma: kaydır, dokun = döndür, aşağı fırlat = düşür, yukarı fırlat = tut'
          : 'Kaydır: hareket · Dokun: döndür · Aşağı fırlat: düşür · Yukarı fırlat: tut · Güçler: alttaki yuvalara dokun'}
      </Text>

      {settingsOpen && <SettingsPanel ghost effects hardcore powerups buttons onClose={closeSettings} />}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: UI.bg, backgroundImage: UI.bgGradient, paddingHorizontal: 6, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 },
  headerRight: { flexDirection: 'row', gap: 10 },
  backBtn: { color: UI.dim, fontSize: 14, fontWeight: '600', letterSpacing: 0.5 },
  iconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: UI.goldDim,
    backgroundColor: UI.goldFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconText: { color: UI.goldLight, fontSize: 15 },
  titleCol: { alignItems: 'center', gap: 3 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  titleGem: { width: 7, height: 7, backgroundColor: UI.gold, transform: [{ rotate: '45deg' }] },
  title: {
    color: UI.goldLight,
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 6,
    fontFamily: SERIF,
    textShadowColor: 'rgba(227,178,77,0.55)',
    textShadowRadius: 12,
    textShadowOffset: { width: 0, height: 0 },
  },
  titleHard: { color: '#f1d6ff', textShadowColor: 'rgba(199,125,255,0.7)' },
  hardBadge: {
    borderWidth: 1,
    borderColor: UI.amethyst,
    backgroundColor: 'rgba(199,125,255,0.16)',
    borderRadius: 9,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  hardBadgeText: { color: UI.amethyst, fontSize: 9, fontWeight: '800', letterSpacing: 1.6 },
  playWrap: { flex: 1 },
  playArea: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 4 },
  boardFrame: { borderWidth: 2, borderRadius: 14, padding: 4, backgroundColor: UI.frameFill, alignSelf: 'flex-start' },
  boardInner: { borderWidth: 1, borderRadius: 9, overflow: 'hidden' },
  side: { width: SIDE_WIDTH, gap: 6 },
  card: {
    borderWidth: 1,
    borderColor: UI.goldFaint,
    backgroundColor: UI.panel,
    borderRadius: 12,
    paddingHorizontal: 6,
    paddingVertical: 6,
  },
  cardHead: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  cardGem: { width: 4, height: 4, backgroundColor: UI.gold, transform: [{ rotate: '45deg' }] },
  cardLabel: { color: UI.dim, fontSize: 9, fontWeight: '700', letterSpacing: 1.8 },
  cardValue: { fontSize: 20, fontWeight: '800', fontVariant: ['tabular-nums'], marginTop: 1 },
  levelRow: { flexDirection: 'row', gap: 7, marginTop: 6, marginBottom: 2, paddingLeft: 2 },
  levelGem: { width: 8, height: 8, borderWidth: 1, transform: [{ rotate: '45deg' }] },
  pieceBox: { height: 30, marginTop: 4, justifyContent: 'center', alignItems: 'flex-start' },
  overlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(10,6,22,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  overlayTitle: {
    color: UI.goldLight,
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: 4,
    fontFamily: SERIF,
    textShadowColor: 'rgba(227,178,77,0.6)',
    textShadowRadius: 12,
    textShadowOffset: { width: 0, height: 0 },
  },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 6, width: '60%' },
  dividerLine: { flex: 1, height: 1, backgroundColor: UI.goldDim },
  dividerGem: { width: 8, height: 8, backgroundColor: UI.gold, transform: [{ rotate: '45deg' }] },
  overlayText: { color: UI.cream, fontSize: 18, fontWeight: '700', letterSpacing: 1 },
  record: { color: UI.goldLight, fontSize: 14, fontWeight: '800', letterSpacing: 2 },
  goldBtn: {
    marginTop: 4,
    backgroundColor: UI.gold,
    backgroundImage: 'linear-gradient(180deg, #ffe29a 0%, #e3b24d 100%)',
    borderRadius: 13,
    paddingHorizontal: 28,
    paddingTop: 11,
    paddingBottom: 9,
    borderBottomWidth: 4,
    borderBottomColor: '#8a6119',
    boxShadow: '0 0 18px rgba(227,178,77,0.35)',
  },
  goldBtnPressed: { transform: [{ translateY: 2 }], borderBottomWidth: 2, paddingBottom: 11 },
  goldBtnText: { color: '#2a1a05', fontSize: 15, fontWeight: '800', letterSpacing: 1 },
  controls: { marginTop: 4, gap: 6 },
  controlRow: { flexDirection: 'row', gap: 10 },
  btn: {
    flex: 1,
    borderWidth: 1,
    borderBottomWidth: 4,
    paddingTop: 7,
    paddingBottom: 11,
    borderRadius: 14,
    alignItems: 'center',
  },
  btnText: { fontSize: 16, fontWeight: '800' },
  hint: { display: 'none', color: UI.faint, fontSize: 11, textAlign: 'center', marginTop: 8, marginBottom: 4 },
});
