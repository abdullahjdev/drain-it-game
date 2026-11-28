import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BoardCanvas } from '@/components/board/BoardCanvas';
import { ConfettiCanvas } from '@/components/board/ConfettiCanvas';
import {
  BOOSTER_ROW_H,
  BUCKET_ROW_PAD,
  bucketGeometry,
  bucketMouth,
  bucketRowHeight,
  cellAtWindowPoint,
  cellCenter,
  fitControls,
  tankGeometry,
  type Rect as BoardRect,
} from '@/components/board/geometry';
import { useBoard, type DropSpec } from '@/components/board/useBoard';

import { BoosterOfferPopup } from '@/components/popups/BoosterOfferPopup';
import { LosePopup, WinPopup, type LoseReason } from '@/components/popups/ResultPopups';
import { PausePopup } from '@/components/popups/SimplePopups';
import { ScreenBackground } from '@/components/ScreenBackground';
import { pourTimeline } from '@/config/pourTimeline';
import { ms, TUNING } from '@/config/tuning';
import {
  BOOSTER_PRICES,
  COINS_PER_BUCKET,
  continueIsFree,
  starsFor,
  winCoinsFor,
  type BoosterKind,
  type WinMultiplier,
} from '@/economy/economy';
import {
  addSlot,
  canUndo,
  createGame,
  dumpFullestBucket,
  getGroupAt,
  isBiggerTank,
  lastMoveCompletedCount,
  legalMoves,
  MAX_HISTORY,
  MAX_SLOTS,
  solve,
  tap,
  undo,
  type Cell,
  type GameState,
  type Grid,
  type Level,
  type MoveResult,
} from '@/engine';
import { useGameTimer } from '@/hooks/useGameTimer';
import { usePourPerf } from '@/hooks/usePourPerf';
import { getLevel } from '@/levels';
import { maybeShowInterstitial, showRewarded } from '@/services/ads';
import { useAdState } from '@/services/adState';
import { haptics } from '@/services/haptics';
import { setPouring } from '@/services/pourGuard';
import { isAppShown, isGameGateOpen, markScreenReady, whenAppShown, whenGameGateOpen } from '@/services/startup';
import { flushStorage } from '@/services/storage';
import { sound } from '@/services/sound';
import { usePopupQueue } from '@/state/popupQueue';
import { useProgress } from '@/state/progress';
import type { BoosterName } from '@/theme';
import { BoosterRow, type BoosterState } from './BoosterRow';
import { Coach, type CoachMsg } from './Coach';
import { DevSheet, type DevItem } from './DevSheet';
import { FxLayer, type FxHandle, type Point } from './FxLayer';
import { Hud } from './Hud';
import { LevelBanner } from './LevelBanner';
import { TimerBar } from './TimerBar';
import { Toast, type ToastMsg } from './Toast';

type Phase = 'intro' | 'playing' | 'won' | 'lost';
type Rect = { x: number; y: number; w: number; h: number };
type Poured = Extract<MoveResult, { kind: 'poured' }>;

/**
 * Solver node cap for the in-game hints (level 1 auto-hint, dev Hint). The
 * hardest authored level needs < 1000 nodes from the start; the cap keeps a
 * worst case well under a frame budget on a phone. Past it: "no hint".
 */
const HINT_NODES = 3000;
const KIND: Record<BoosterName, BoosterKind> = { bucketPlus: 'bucket', freeze: 'freeze', undo: 'undo' };
const REWARDED_PLACEMENT = { bucket: 'booster_bucket', freeze: 'booster_freeze', undo: 'booster_undo' } as const;

type DevAction = 'hint' | 'win' | 'lose' | 'next' | 'coins' | 'resetProgress' | 'resetDaily';

/** Dev "Jump to level…": unlock up to it and open it. */
function jumpToLevel(n: number) {
  useProgress.getState().devJumpTo(n);
  router.replace({ pathname: '/game', params: { level: String(n) } });
}
const DEV_ITEMS: readonly DevItem<DevAction>[] = [
  { action: 'hint', label: 'Hint', variant: 'blue' },
  { action: 'win', label: 'Win now', variant: 'green' },
  { action: 'lose', label: 'Lose now', variant: 'pink' },
  { action: 'next', label: 'Next level', variant: 'orange' },
  { action: 'coins', label: '+1000 coins', variant: 'purple' },
  { action: 'resetDaily', label: 'Reset daily', variant: 'blue' },
  { action: 'resetProgress', label: 'Reset progress', variant: 'gray' },
];

const wait = (t: number) => new Promise<void>((r) => setTimeout(r, t));

function measure(v: View | null): Promise<Rect | null> {
  return new Promise((resolve) => {
    if (!v) return resolve(null);
    v.measureInWindow((x, y, w, h) => resolve({ x, y, w, h }));
  });
}

const center = (r: Rect, root: Rect): Point => ({ x: r.x - root.x + r.w / 2, y: r.y - root.y + r.h / 2 });

export function GameScreen({ level }: { level: Level }) {
  const insets = useSafeAreaInsets();
  const total = TUNING.levelTimeOverride ?? level.time;
  // Endless: there is always a next level.
  const nextLevel = getLevel(level.id + 1);
  const cells = level.cols * level.rows;
  // "Bigger tank!" in the intro banner, the first time only (levels 6, 21, 51).
  const [biggerTank] = useState(() => isBiggerTank(level.id) && !useProgress.getState().bigTanksSeen.includes(level.id));

  // ---- saved progress ----
  // PERF: GameScreen doesn't subscribe to coins (a +5 must not re-render the whole
  // screen mid-animation); the HUD pill and the offer popup read the store themselves.
  const inventory = useProgress((s) => s.boosters);
  const addCoins = useProgress((s) => s.addCoins);

  // ---- engine + visual state ----
  const [game, setGameState] = useState<GameState>(() => createGame(level));
  const gameRef = useRef(game);
  const setGame = useCallback((s: GameState) => {
    gameRef.current = s;
    setGameState(s);
  }, []);
  // Everything on the board (blocks, buckets, droplets, fx) lives in shared
  // values drawn by <BoardCanvas> (Skia); commands below never render React.
  const board = useBoard(cells);
  useEffect(() => {
    board.setGrid(gameRef.current.grid, false);
    board.showBuckets(gameRef.current.buckets);
  }, [board]);

  // ---- flow state ----
  const [phase, setPhaseState] = useState<Phase>('intro');
  const phaseRef = useRef<Phase>('intro');
  const setPhase = useCallback((p: Phase) => {
    phaseRef.current = p;
    setPhaseState(p);
  }, []);
  const [loseReason, setLoseReason] = useState<LoseReason>('time');
  const [showLose, setShowLose] = useState(false);
  const [showWin, setShowWin] = useState(false);
  const [winKey, setWinKey] = useState(0);
  const [winStars, setWinStars] = useState(3);
  const [offer, setOffer] = useState<BoosterKind | null>(null);
  const [paused, setPaused] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  const [bannerKey, setBannerKey] = useState(0);
  // A new player's Level 1 mounts under the loading screen: the intro (and so
  // the timer) starts only once the loader fades out AND the first-launch ATT
  // prompt (services/ads.ts) was answered.
  const [appShown, setAppShown] = useState(() => isAppShown() && isGameGateOpen());
  useEffect(() => {
    if (appShown) return;
    let alive = true;
    void whenAppShown()
      .then(whenGameGateOpen)
      .then(() => alive && setAppShown(true));
    return () => {
      alive = false;
    };
  }, [appShown]);
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [coach, setCoach] = useState<CoachMsg | null>(null);
  /** The win card is the "You revealed your first photo!" one (first ever win). */
  const [firstPhoto, setFirstPhoto] = useState(false);

  const busy = useRef(false);
  const timeoutPending = useRef(false);
  const toldExposed = useRef(false);
  const timeHistory = useRef<number[]>([]);
  const usedContinue = useRef(false);
  /** A bucket completed this pour and the bucket FTUE hint is due (shown after the pour). */
  const bucketHintDue = useRef(false);
  const coachTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const interstitialDue = useRef(false);
  /** Bumped on restart/unmount so in-flight animation sequences stop. */
  const run = useRef(0);

  // ---- layout ----
  const [bucketSize, setBucketSize] = useState(70);
  /** Bucket size the screen would like (from its size); fitControls may shrink it for big tanks. */
  const [baseBucket, setBaseBucket] = useState(70);
  const [boosterH, setBoosterH] = useState(BOOSTER_ROW_H);
  const [rootSize, setRootSize] = useState({ w: 0, h: 0 });
  const [tankArea, setTankArea] = useState<BoardRect | null>(null);
  const [bucketArea, setBucketArea] = useState<BoardRect | null>(null);
  const tankGeo = useMemo(() => (tankArea ? tankGeometry(tankArea, level.cols, level.rows) : null), [tankArea, level.cols, level.rows]);
  const bucketGeo = useMemo(() => (bucketArea ? bucketGeometry(bucketArea, bucketSize) : null), [bucketArea, bucketSize]);
  const fxRootRef = useRef<View>(null);
  const coinRef = useRef<View>(null);
  const boosterRowRef = useRef<View>(null);
  const fx = useRef<FxHandle>(null);

  const perf = usePourPerf();
  const say = useCallback((text: string) => setToast({ id: Date.now(), text }), []);
  const hideToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    const r = run;
    // No auto-popups while the player is in a level.
    usePopupQueue.getState().setInLevel(true);
    return () => {
      r.current++;
      usePopupQueue.getState().setInLevel(false);
    };
  }, []);

  // ---- FTUE coach marks (never blocking; see Coach) ----
  const showCoach = useCallback((m: Omit<CoachMsg, 'id'>, hideAfter?: number) => {
    if (coachTimer.current) clearTimeout(coachTimer.current);
    coachTimer.current = hideAfter ? setTimeout(() => setCoach(null), hideAfter) : null;
    setCoach({ ...m, id: Date.now() });
  }, []);
  const hideCoach = useCallback(() => {
    if (coachTimer.current) clearTimeout(coachTimer.current);
    coachTimer.current = null;
    setCoach(null);
  }, []);
  useEffect(() => () => {
    if (coachTimer.current) clearTimeout(coachTimer.current);
  }, []);

  // ---- lose (no timer dependency, so the timer hook can call it) ----
  const lose = useCallback(
    (reason: LoseReason) => {
      const myRun = run.current;
      timeoutPending.current = false;
      setPhase('lost');
      setLoseReason(reason);
      void flushStorage();
      board.setHint(null);
      haptics.error();
      sound.play(reason === 'time' ? 'timeUp' : 'stuck');
      setTimeout(() => {
        if (run.current !== myRun) return;
        setShowLose(true);
        sound.play('lose');
      }, ms(TUNING.loseModalDelayMs));
    },
    [board, setPhase],
  );

  // ---- timer ----
  const onTimeUp = useCallback(() => {
    // Mid-animation: let the move finish first (it may even win).
    if (busy.current) timeoutPending.current = true;
    else if (phaseRef.current === 'playing') lose('time');
  }, [lose]);
  // Any ad (loading or on screen) pauses the clock.
  const adOpen = useAdState((s) => s.phase !== 'idle');
  const timerRunning = phase === 'playing' && !paused && !devOpen && offer == null && appActive && !adOpen;
  const timerState = useGameTimer({ total, running: timerRunning, onTimeUp });
  const timer = timerState.controls;
  // Freeze only shows while playing; continue/restart clear leftover freeze time.
  const freezeLeft = phase === 'playing' ? timerState.freezeSeconds : 0;
  const frozen = freezeLeft > 0;
  useEffect(() => board.setFrozen(frozen), [board, frozen]);
  useEffect(() => board.setWon(phase === 'won'), [board, phase]);

  // ---- last-10-seconds ticking (not while frozen) ----
  const tickSecond = timerState.seconds;
  useEffect(() => {
    if (phase !== 'playing' || paused || frozen || tickSecond > 10 || tickSecond <= 0) return;
    // PERF: no native calls while a pour animates; a tick or two is skipped instead.
    if (!busy.current) sound.play('timerTick', { volume: 0.6 + (10 - tickSecond) * 0.04 });
    if (tickSecond > 5) return;
    const t = setTimeout(() => !busy.current && sound.play('timerTick', { volume: 0.5 }), 500);
    return () => clearTimeout(t);
  }, [tickSecond, phase, paused, frozen]);

  // ---- win: glow → confetti → card within TUNING.winModalDelayMs ----
  const win = useCallback(() => {
    const myRun = run.current;
    setPhase('won');
    board.setHint(null);
    haptics.success();
    sound.play('win');
    const stars = starsFor(timer.get(), total, usedContinue.current);
    setWinStars(stars);
    const p = useProgress.getState();
    setFirstPhoto(Object.keys(p.stars).length === 0);
    interstitialDue.current = p.recordWin(level.id, stars).interstitialDue;
    if (level.id === 1) p.markTutorialSeen();
    void flushStorage();
    if (tankGeo) {
      const w = tankGeo.window;
      const c = { x: w.x + w.w / 2, y: w.y + w.h / 2 };
      board.sparkles(c, 22, w.w * 0.45);
      board.confetti({ x: c.x, y: c.y - w.h * 0.1 }, 36);
      setTimeout(() => run.current === myRun && board.confetti({ x: c.x, y: c.y + w.h * 0.2 }, 24), 250);
    }
    setTimeout(() => {
      if (run.current !== myRun) return;
      setWinKey((k) => k + 1);
      setShowWin(true);
      // Confetti around the card as it appears.
      board.confetti({ x: rootSize.w * 0.2, y: rootSize.h * 0.3 }, 18);
      board.confetti({ x: rootSize.w * 0.8, y: rootSize.h * 0.3 }, 18);
    }, ms(TUNING.winModalDelayMs));
  }, [board, level.id, rootSize, setPhase, tankGeo, timer, total]);

  // ---- app background → pause ----
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      const active = s === 'active';
      setAppActive(active);
      // The first-launch ATT alert also makes the app inactive: no pause while the gate is closed.
      if (!active && isGameGateOpen() && (phaseRef.current === 'playing' || phaseRef.current === 'intro')) setPaused(true);
    });
    return () => sub.remove();
  }, []);

  // ---- intro: the banner calls this when its animation ends. Restart bumps bannerKey. ----
  /** Booster spotlight: ring around the booster row + a bubble above it (4 s, or until a booster is used). */
  const spotlightBoosters = useCallback(
    async (text: string) => {
      const [row, root] = await Promise.all([measure(boosterRowRef.current), measure(fxRootRef.current)]);
      if (!row || !root) return;
      const ring = { x: row.x - root.x, y: row.y - root.y, w: row.w, h: row.h };
      showCoach({ text, ring, at: { x: ring.x + ring.w / 2, y: ring.y - 86 } }, 4000);
    },
    [showCoach],
  );

  const onIntroDone = useCallback(() => {
    if (phaseRef.current !== 'intro') return;
    setPhase('playing');
    sound.play('ready');
    if (biggerTank) useProgress.getState().markBigTankSeen(level.id);
    const p = useProgress.getState();
    // FTUE 1: ring + finger on the first move, "Tap the top blocks…" (gone on the first tap).
    if (TUNING.autoHintOnLevel1 && level.id === 1 && !p.flags.seenTutorial) {
      const s = gameRef.current;
      const sol = solve(s.grid, s.slots, HINT_NODES, s.buckets, s.cols);
      if (sol.solved && sol.path?.length) {
        board.setHint(sol.path[0]);
        if (tankGeo) {
          const c = cellCenter(tankGeo, sol.path[0]);
          showCoach({ text: 'Tap the top blocks to scoop them!', finger: c, at: { x: rootSize.w / 2, y: c.y + tankGeo.cell * 1.6 } });
        }
      }
    }
    // FTUE 3b: level 4 hands out a free +Bucket to try, with the booster spotlight.
    if (level.id === 4 && !p.flags.freeBucketGiven) {
      p.addBooster('bucket', 1);
      p.setFlag('freeBucketGiven');
      p.setFlag('seenBoosterHint');
      void spotlightBoosters("Here's a free +Bucket! Tap it when you need more room.");
    }
  }, [biggerTank, board, level.id, setPhase, tankGeo, rootSize.w, showCoach, spotlightBoosters]);

  const afterMove = useCallback(
    (s: GameState) => {
      if (s.status === 'won') return win();
      if (timeoutPending.current || timer.get() <= 0) return lose('time');
      if (s.status === 'stuck') return lose('stuck');
      const p = useProgress.getState();
      // FTUE 2: after the first bucket ever completes (shown after the pour, not during it).
      if (bucketHintDue.current) {
        bucketHintDue.current = false;
        p.setFlag('seenBucketHint');
        if (bucketGeo) showCoach({ text: 'Full buckets get carried away!', at: { x: rootSize.w / 2, y: bucketGeo.top - 100 } }, 2400);
        return;
      }
      // FTUE 3a: the first time the player is close to stuck (one move left), point at the boosters.
      if (!p.flags.seenBoosterHint && level.id > 1 && legalMoves(s.grid, s.buckets, s.cols).length <= 1) {
        p.setFlag('seenBoosterHint');
        void spotlightBoosters('Almost stuck? Boosters can help!');
      }
    },
    [bucketGeo, level.id, lose, rootSize.w, showCoach, spotlightBoosters, timer, win],
  );

  // ---- the pour sequence (Session 3 feel; don't change without playtesting) ----
  // PERF: every native call (sound, haptic) happens at tap time, except one
  // haptic at the first bucket completion. The pour's audio is one pre-rendered
  // file timed to this same timeline (src/config/pourTimeline.ts).
  const runPour = useCallback(
    async (before: GameState, after: GameState, result: Poured, group: number[]) => {
      const myRun = run.current;
      const alive = () => run.current === myRun;
      busy.current = true;
      perf.start();
      board.setHint(null);
      hideCoach();
      timeHistory.current.push(timer.get());
      if (timeHistory.current.length > MAX_HISTORY) timeHistory.current.shift();

      const drops = result.cells.length;
      const done = result.completedBuckets.length;
      const tl = pourTimeline(drops, done);

      // Commit the engine state once per pour, and the bucket colors this pour
      // uses (before the first drop lands). Nothing renders React after this.
      setGame(after);
      board.setBucketColors(before.buckets.map((b, i) => (result.plan.includes(i) ? result.color : b.color)));

      // 1. Highlight the group. The tap's native calls: one haptic, one sound file
      //    (all bloops + completion chimes inside it), then the pour window opens.
      board.highlight(group);
      haptics.light();
      sound.pour(drops, done);
      setPouring(true);
      try {
        await wait(tl.highlight);
        if (!alive() || !tankGeo || !bucketGeo) return;

        // 2. Pop + fly each poured block, topmost first (one UI command each).
        const poured = new Set(result.cells);
        const leftovers = group.filter((x) => !poured.has(x));
        board.launch(
          group,
          result.cells.map((c, j) => [c, tl.dropDelay(j) - tl.dropDelay(0)] as [number, number]),
          leftovers,
        );
        if (leftovers.length) say('Buckets full! The rest stays in the tank');

        const specs: DropSpec[] = result.cells.map((c, j) => ({
          from: cellCenter(tankGeo, c),
          to: bucketMouth(bucketGeo, result.plan[j]),
          delay: tl.dropDelay(j),
          dur: tl.flight,
          size: tankGeo.cell * 0.72,
        }));
        board.pourDrops(specs, result.color);

        // Water rises as each drop lands (UI thread only: no sound, no haptic).
        const level = before.buckets.map((b) => b.fill);
        specs.forEach((sp, j) => {
          setTimeout(() => {
            if (!alive()) return;
            const bi = result.plan[j];
            level[bi] += 1;
            board.fillTo(bi, level[bi]);
          }, sp.delay + tl.flight);
        });
        await wait(tl.settle);
        if (!alive()) return;
        board.clearCells(result.cells);

        // 3. Completed buckets lift, sparkle, fly away, reset. +5 coins each.
        if (done) {
          const gap = ms(TUNING.bucketCompleteStaggerMs);
          result.completedBuckets.forEach((bi, n) => {
            setTimeout(() => {
              if (!alive()) return;
              const m = bucketMouth(bucketGeo, bi);
              const t0 = performance.now();
              board.complete(bi);
              board.sparkles(m, 14, bucketSize * 0.7);
              board.coinPop({ x: m.x, y: m.y - bucketSize * 0.3 });
              addCoins(COINS_PER_BUCKET);
              // One haptic per pour, however many buckets complete (sound is in the pour file).
              if (n === 0) haptics.bucketDone();
              perf.mark(`complete#${bi}`, { js: performance.now() - t0 });
            }, n * gap);
          });
          if (!useProgress.getState().flags.seenBucketHint) bucketHintDue.current = true;
          await wait(tl.completionsMs);
          if (!alive()) return;
        }

        // Completed buckets have flown away: empty them instantly (UI thread only).
        for (const bi of result.completedBuckets) board.empty(bi);
      } finally {
        setPouring(false);
      }
      busy.current = false;
      perf.stop(`pour ${drops} drops${done ? `, ${done} bucket(s) done` : ''}`);
      afterMove(after);
    },
    [addCoins, afterMove, board, bucketGeo, bucketSize, hideCoach, perf, say, setGame, tankGeo, timer],
  );

  // ---- taps ----
  const onTapCell = useCallback(
    (i: number) => {
      if (busy.current || phaseRef.current !== 'playing' || paused) return;
      const s = gameRef.current;
      if (s.grid[i] < 0) return;
      const group = getGroupAt(s, i);
      const { state: next, result } = tap(s, i);
      if (result.kind === 'notExposed') {
        board.wobble(i);
        haptics.selection();
        sound.play('notExposed');
        if (!toldExposed.current) {
          toldExposed.current = true;
          say('Scoop from the top!');
        }
        return;
      }
      if (result.kind === 'noRoom') {
        board.shakeBuckets();
        haptics.error();
        sound.play('noRoom');
        say('No room for that color!');
        return;
      }
      runPour(s, next, result, group ?? [i]);
    },
    [board, paused, runPour, say],
  );

  // Taps on the tank area (the board itself is drawn by Skia, touch-transparent).
  const onTankPress = useCallback(
    (e: GestureResponderEvent) => {
      if (!tankGeo || !tankArea) return;
      // Relative to the tank area. (react-native-web has no locationX; the root sits at the
      // window origin, so page coordinates minus the area's position are equivalent.)
      const ev = e.nativeEvent;
      const lx = ev.locationX ?? ev.pageX - tankArea.x;
      const ly = ev.locationY ?? ev.pageY - tankArea.y;
      const i = cellAtWindowPoint(tankGeo, lx - (tankGeo.window.x - tankArea.x), ly - (tankGeo.window.y - tankArea.y));
      if (i >= 0) onTapCell(i);
    },
    [onTapCell, tankArea, tankGeo],
  );

  // ---- boosters: inventory → coins → offer popup (ad) ----
  const unlockSlot = useCallback(
    (s: GameState) => {
      const next = addSlot(s);
      setGame(next);
      board.showBuckets(next.buckets);
      board.unlock(next.slots - 1);
      haptics.success();
      sound.play('bucketPlus');
      return next;
    },
    [board, setGame],
  );

  /** Why a booster can't be used right now (nothing is charged), or null. */
  const blockedReason = useCallback((k: BoosterKind): string | null => {
    const s = gameRef.current;
    if (k === 'bucket' && s.slots >= MAX_SLOTS) return 'You already have 4 buckets';
    if (k === 'undo' && !canUndo(s)) return 'Nothing to undo yet';
    return null;
  }, []);

  const applyBooster = useCallback(
    (k: BoosterKind) => {
      const s = gameRef.current;
      if (k === 'bucket') {
        unlockSlot(s);
        say('Extra bucket added!');
      } else if (k === 'freeze') {
        timer.freezeFor(TUNING.freezeSeconds);
        haptics.medium();
        sound.play('freeze');
        say(`Time frozen for ${TUNING.freezeSeconds} seconds!`);
      } else {
        // Take back the +5s the undone move earned (as the engine reports).
        addCoins(-lastMoveCompletedCount(s) * COINS_PER_BUCKET);
        const prev = undo(s);
        setGame(prev);
        board.setGrid(prev.grid, true);
        board.showBuckets(prev.buckets);
        const t = timeHistory.current.pop();
        if (TUNING.undoRestoresTime && t !== undefined) timer.set(t);
        board.shakeTank();
        haptics.medium();
        sound.play('undo');
      }
    },
    [addCoins, board, say, setGame, timer, unlockSlot],
  );

  const onBooster = useCallback(
    async (b: BoosterName) => {
      if (busy.current || phaseRef.current !== 'playing') return;
      hideCoach();
      const k = KIND[b];
      const blocked = blockedReason(k);
      if (blocked) return say(blocked);
      const p = useProgress.getState();
      if (p.useBooster(k)) return applyBooster(k);
      if (p.spendCoins(BOOSTER_PRICES[k])) {
        const [row, root] = await Promise.all([measure(boosterRowRef.current), measure(fxRootRef.current)]);
        if (row && root) {
          const i = ['bucket', 'freeze', 'undo'].indexOf(k);
          fx.current?.coinPop({ x: row.x - root.x + (row.w / 3) * (i + 0.5), y: row.y - root.y }, `-${BOOSTER_PRICES[k]}`, 'spend');
        }
        return applyBooster(k);
      }
      setOffer(k);
    },
    [applyBooster, blockedReason, hideCoach, say],
  );

  const onOfferWatch = useCallback(async () => {
    const k = offer;
    if (!k) return;
    const ok = await showRewarded(REWARDED_PLACEMENT[k]);
    setOffer(null);
    if (ok && !blockedReason(k)) applyBooster(k);
  }, [applyBooster, blockedReason, offer]);
  const closeOffer = useCallback(() => setOffer(null), []);

  const boosters = useMemo<Record<BoosterName, BoosterState>>(() => {
    const live = phase === 'playing';
    const state = (b: BoosterName, usable: boolean): BoosterState => {
      const k = KIND[b];
      return {
        enabled: live && usable,
        badge: inventory[k] > 0 ? { kind: 'count', n: inventory[k] } : { kind: 'price', n: BOOSTER_PRICES[k] },
      };
    };
    const atMax = game.slots >= MAX_SLOTS;
    return {
      bucketPlus: atMax ? { enabled: false, badge: { kind: 'max' } } : state('bucketPlus', true),
      freeze: state('freeze', true),
      undo: state('undo', canUndo(game)),
    };
  }, [game, inventory, phase]);

  const onPressLocked = useCallback(() => onBooster('bucketPlus'), [onBooster]);

  // ---- restart / navigation ----
  const restart = useCallback(() => {
    run.current++;
    busy.current = false;
    timeoutPending.current = false;
    usedContinue.current = false;
    timeHistory.current = [];
    const s = createGame(level);
    setGame(s);
    board.clearFx();
    board.setGrid(s.grid, true);
    board.showBuckets(s.buckets);
    board.setHint(null);
    setShowWin(false);
    setShowLose(false);
    setPaused(false);
    setOffer(null);
    fx.current?.clear();
    timer.clearFreeze();
    timer.set(total);
    setPhase('intro');
    setBannerKey((k) => k + 1);
  }, [board, level, setGame, setPhase, timer, total]);

  const goHome = useCallback(() => {
    run.current++;
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }, []);

  // ---- win: collect (1x, or 2x/3x via a rewarded ad) ----
  const onCollect = useCallback(
    async (mult: WinMultiplier, fromView: View | null) => {
      const myRun = run.current;
      if (mult > 1) {
        const ok = await showRewarded(mult === 2 ? 'win_2x' : 'win_3x');
        if (!ok || run.current !== myRun) {
          setWinKey((k) => k + 1); // re-arm the buttons
          return;
        }
      }
      const amount = winCoinsFor(level) * mult;
      const [from, to, root] = await Promise.all([measure(fromView), measure(coinRef.current), measure(fxRootRef.current)]);
      setShowWin(false);
      if (from && to && root) fx.current?.coinFly(center(from, root), center(to, root), Math.min(16, 6 + mult * 3));
      // Credit when the first coins land so the counter ticks up with them.
      setTimeout(() => addCoins(amount), ms(TUNING.coinFlyMs) * 0.7);
      haptics.success();
      await wait(ms(TUNING.collectToHomeMs));
      if (run.current !== myRun) return;
      // Never right after a rewarded ad (ads.ts also guards this).
      if (interstitialDue.current && mult === 1) await maybeShowInterstitial(level.id);
      goHome();
    },
    [addCoins, goHome, level],
  );

  // ---- continue after a loss ----
  const onContinue = useCallback(async () => {
    // Levels 1-3: free, no ad.
    const ok = continueIsFree(level.id) || (await showRewarded('continue'));
    if (!ok) return;
    usedContinue.current = true;
    setShowLose(false);
    timer.clearFreeze();
    const s = gameRef.current;
    if (loseReason === 'time') {
      timer.set(TUNING.continueSeconds);
      say(`+${TUNING.continueSeconds} seconds!`);
      setPhase('playing');
      if (s.status === 'stuck') setTimeout(() => lose('stuck'), 600);
      return;
    }
    let next: GameState;
    if (s.slots < MAX_SLOTS) {
      next = unlockSlot(s);
      say('Extra bucket added!');
    } else {
      const r = dumpFullestBucket(s);
      next = r.state;
      setGame(next);
      board.showBuckets(next.buckets);
      say('Bucket emptied!');
    }
    setPhase('playing');
    if (next.status === 'stuck') setTimeout(() => lose('stuck'), 600);
  }, [board, level.id, lose, loseReason, say, setGame, setPhase, timer, unlockSlot]);

  const blocksLeft = useMemo(() => game.grid.filter((x) => x >= 0).length, [game.grid]);

  // ---- pause ----
  const onPause = useCallback(() => {
    if (phaseRef.current === 'won' || phaseRef.current === 'lost') return;
    setPaused(true);
  }, []);
  const onResume = useCallback(() => setPaused(false), []);

  // ---- dev ----
  const onDev = useCallback(
    (a: DevAction) => {
      setDevOpen(false);
      const p = useProgress.getState();
      if (a === 'coins') return p.addCoins(1000);
      if (a === 'resetDaily') return p.devResetDaily();
      if (a === 'resetProgress') {
        p.devResetProgress();
        return goHome();
      }
      if (a === 'next') {
        run.current++;
        if (nextLevel) return router.replace({ pathname: '/game', params: { level: String(nextLevel.id) } });
        return goHome();
      }
      if (phaseRef.current !== 'playing' || busy.current) return say('Wait until the level is running');
      if (a === 'hint') {
        const s = gameRef.current;
        // Capped so it can never freeze the UI; past the cap it just says so.
        const sol = solve(s.grid, s.slots, HINT_NODES, s.buckets, s.cols);
        if (sol.solved && sol.path?.length) board.setHint(sol.path[0]);
        else say(sol.solved === false ? 'No solution from here. Try Undo!' : 'No hint (search ran out)');
      } else if (a === 'win') {
        const empty: Grid = new Array<Cell>(cells).fill(-1);
        const s = { ...gameRef.current, grid: empty, status: 'won' as const };
        setGame(s);
        board.setGrid(empty, false);
        win();
      } else {
        timer.set(0);
        lose('time');
      }
    },
    [board, cells, goHome, lose, nextLevel, say, setGame, timer, win],
  );
  const closeDev = useCallback(() => setDevOpen(false), []);

  // ---- layout ----
  // Placeholders reserve the space; their rects (relative to the root, which is
  // also the board canvas' origin) drive the Skia layout.
  const toRect = (e: LayoutChangeEvent): BoardRect => {
    const { x, y, width, height } = e.nativeEvent.layout;
    return { x, y, w: width, h: height };
  };
  // Big tanks on small phones: shrink the booster row, then the buckets, so
  // cells stay ≥ MIN_CELL (see fitControls). Stable: the shared height doesn't
  // change when the controls do.
  const onTankArea = useCallback(
    (e: LayoutChangeEvent) => {
      const r = toRect(e);
      setTankArea(r);
      const fit = fitControls(r.h + boosterH + bucketRowHeight(bucketSize), r.w, level.cols, level.rows, baseBucket);
      if (fit.booster !== boosterH) setBoosterH(fit.booster);
      if (fit.bucket !== bucketSize) setBucketSize(fit.bucket);
    },
    [baseBucket, boosterH, bucketSize, level.cols, level.rows],
  );
  const onBucketArea = useCallback((e: LayoutChangeEvent) => setBucketArea(toRect(e)), []);
  const onRoot = useCallback((e: LayoutChangeEvent) => {
    markScreenReady(); // first screen for a brand-new player (FTUE: Level 1)
    const { width, height } = e.nativeEvent.layout;
    setRootSize({ w: width, h: height });
    const b = Math.round(Math.max(52, Math.min(84, height * 0.1, (width - 28) / 4 - 10)));
    setBaseBucket(b);
    setBucketSize((cur) => Math.min(cur, b));
  }, []);

  const hudLongPress = useMemo(() => (__DEV__ ? () => setDevOpen(true) : undefined), []);

  return (
    <ScreenBackground>
      <View style={[styles.root, { paddingTop: insets.top + 6, paddingBottom: insets.bottom + 8 }]} onLayout={onRoot}>
        <View style={styles.hud}>
          <Hud ref={coinRef} level={level.id} onPause={onPause} onLevelLongPress={hudLongPress} />
        </View>

        <TimerBar progress={timerState.progress} seconds={timerState.seconds} freeze={freezeLeft} active={phase === 'playing'} />

        <Pressable style={styles.tankArea} onLayout={onTankArea} onPress={onTankPress} accessibilityLabel="Tank" />

        <View ref={boosterRowRef} collapsable={false}>
          <BoosterRow height={boosterH} boosters={boosters} onPress={onBooster} />
        </View>

        <View style={{ height: bucketRowHeight(bucketSize) }} onLayout={onBucketArea}>
          {/* Tapping the next locked slot buys a bucket (the slot itself is drawn by the board). */}
          {bucketGeo && bucketArea && game.slots < MAX_SLOTS ? (
            <Pressable
              onPress={onPressLocked}
              accessibilityRole="button"
              accessibilityLabel="Unlock bucket"
              hitSlop={6}
              style={{
                position: 'absolute',
                left: bucketGeo.centers[game.slots] - bucketArea.x - bucketSize / 2,
                top: BUCKET_ROW_PAD,
                width: bucketSize,
                height: bucketSize,
              }}
            />
          ) : null}
        </View>
      </View>

      <BoardCanvas state={board.state} tank={tankGeo} buckets={bucketGeo} slots={game.slots} level={level} />

      {phase === 'intro' && appShown ? (
        <LevelBanner key={`banner-${bannerKey}`} level={level.id} hard={level.hard} biggerTank={biggerTank && bannerKey === 0} onDone={onIntroDone} />
      ) : null}
      <Toast msg={toast} top={insets.top + 110} onHide={hideToast} />
      <Coach msg={phase === 'playing' ? coach : null} width={rootSize.w} />

      <PausePopup visible={paused} onResume={onResume} onRestart={restart} onHome={goHome} />
      <WinPopup key={`win-${winKey}`} visible={showWin} stars={winStars} level={level} firstPhoto={firstPhoto} onCollect={onCollect} />
      <LosePopup
        visible={showLose}
        reason={loseReason}
        blocksLeft={blocksLeft}
        drainedPct={Math.round(((cells - blocksLeft) / cells) * 100)}
        canAddSlot={game.slots < MAX_SLOTS}
        freeContinue={continueIsFree(level.id)}
        onContinue={onContinue}
        onRetry={restart}
      />
      <BoosterOfferPopup booster={offer} onWatch={onOfferWatch} onClose={closeOffer} />
      {devOpen ? (
        <DevSheet items={DEV_ITEMS} onAction={onDev} onClose={closeDev} bottom={insets.bottom} showPerfToggle onJump={jumpToLevel} />
      ) : null}

      <ConfettiCanvas state={board.state} />
      {/* Coins flying to the pill and "-N" spend pops, above everything. */}
      <View ref={fxRootRef} collapsable={false} style={StyleSheet.absoluteFill} pointerEvents="none">
        <FxLayer ref={fx} />
      </View>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 14, gap: 6 },
  hud: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 50 },
  tankArea: { flex: 1, minHeight: 0 },
});
