import { PointerEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Clapperboard, Play, Pause, RotateCcw, Shield, SkipBack, SkipForward, Square, Trash2, UsersRound } from 'lucide-react';
import { clampPercent, createPlayers, formationNames, resetPlayersToFormation } from './formations';
import type { AnimationKeyframe, FormationName, PlayerNode, TeamSide } from './types';

// ─── Helpers ────────────────────────────────────────────────────────────────

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function interpolatePlayers(from: PlayerNode[], to: PlayerNode[], t: number): PlayerNode[] {
  return from.map((player) => {
    const target = to.find((p) => p.id === player.id);
    if (!target) return player;
    return { ...player, x: lerp(player.x, target.x, t), y: lerp(player.y, target.y, t) };
  });
}

type TutorialId = 'ball-control-1' | 'team-build-up-2';
type TutorialPlayerPositions = Partial<Record<number, { x: number; y: number }>>;
type TutorialFrame = Pick<AnimationKeyframe, 'id' | 'label' | 'ballPosition'> & {
  homePlayerPositions?: TutorialPlayerPositions;
};

// ─── App ─────────────────────────────────────────────────────────────────────

function App() {
  const pitchRef = useRef<HTMLDivElement | null>(null);

  // ── Board state ──────────────────────────────────────────────────────────
  const [homeFormation, setHomeFormation] = useState<FormationName>('4-3-3');
  const [opponentFormation, setOpponentFormation] = useState<FormationName>('4-4-2');
  const [homePlayers, setHomePlayers] = useState<PlayerNode[]>(() => createPlayers('home', '4-3-3'));
  const [opponentPlayers, setOpponentPlayers] = useState<PlayerNode[]>(() => createPlayers('opponent', '4-4-2'));
  const [opponentEnabled, setOpponentEnabled] = useState(false);
  const [ballEnabled, setBallEnabled] = useState(false);
  const [ballPosition, setBallPosition] = useState({ x: 50, y: 50 });
  const [selectedPlayerId, setSelectedPlayerId] = useState(homePlayers[9].id);

  // ── Animation state ──────────────────────────────────────────────────────
  const [keyframes, setKeyframes] = useState<AnimationKeyframe[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentFrameIndex, setCurrentFrameIndex] = useState(0);
  const [animSpeed, setAnimSpeed] = useState(1.5); // seconds per transition
  const [activeTutorial, setActiveTutorial] = useState<TutorialId | null>(null);

  // Playback internals (refs so callbacks don't go stale)
  const rafRef = useRef<number | null>(null);
  const playStateRef = useRef({ playing: false, fromIdx: 0, progress: 0, speed: animSpeed });

  const visiblePlayers = useMemo(
    () => (opponentEnabled ? [...homePlayers, ...opponentPlayers] : homePlayers),
    [homePlayers, opponentEnabled, opponentPlayers],
  );

  const selectedPlayer = visiblePlayers.find((player) => player.id === selectedPlayerId) ?? visiblePlayers[0];

  // ── Board helpers ────────────────────────────────────────────────────────

  function updatePlayer(team: TeamSide, id: string, patch: Partial<PlayerNode>) {
    const update = (players: PlayerNode[]) =>
      players.map((player) => (player.id === id ? { ...player, ...patch } : player));
    if (team === 'home') setHomePlayers(update);
    else setOpponentPlayers(update);
  }

  function movePlayer(event: PointerEvent<HTMLButtonElement>, player: PlayerNode) {
    const field = pitchRef.current;
    if (!field) return;
    const bounds = field.getBoundingClientRect();
    const x = clampPercent(((event.clientX - bounds.left) / bounds.width) * 100);
    const y = clampPercent(((event.clientY - bounds.top) / bounds.height) * 100);
    updatePlayer(player.team, player.id, { x, y });
  }

  function handlePointerDown(event: PointerEvent<HTMLButtonElement>, player: PlayerNode) {
    if (isPlaying) return; // no dragging during playback
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelectedPlayerId(player.id);
    movePlayer(event, player);
  }

  function moveBall(event: PointerEvent<HTMLButtonElement>) {
    const field = pitchRef.current;
    if (!field) return;
    const bounds = field.getBoundingClientRect();
    const x = clampPercent(((event.clientX - bounds.left) / bounds.width) * 100);
    const y = clampPercent(((event.clientY - bounds.top) / bounds.height) * 100);
    setBallPosition({ x, y });
  }

  function handleBallPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (isPlaying) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    moveBall(event);
  }

  function handleHomeFormationChange(nextFormation: FormationName) {
    setHomeFormation(nextFormation);
    setHomePlayers((players) => resetPlayersToFormation(players, nextFormation, 'home'));
  }

  function handleOpponentFormationChange(nextFormation: FormationName) {
    setOpponentFormation(nextFormation);
    setOpponentPlayers((players) => resetPlayersToFormation(players, nextFormation, 'opponent'));
  }

  function handleOpponentToggle(enabled: boolean) {
    setOpponentEnabled(enabled);
    if (enabled) {
      setOpponentPlayers(createPlayers('opponent', opponentFormation));
    } else if (selectedPlayer?.team === 'opponent') {
      setSelectedPlayerId(homePlayers[0].id);
    }
  }

  function resetBoard() {
    setHomePlayers((players) => resetPlayersToFormation(players, homeFormation, 'home'));
    if (opponentEnabled) {
      setOpponentPlayers((players) => resetPlayersToFormation(players, opponentFormation, 'opponent'));
    }
  }

  // ── Animation helpers ────────────────────────────────────────────────────

  function captureKeyframe() {
    setActiveTutorial(null);
    const newFrame: AnimationKeyframe = {
      id: crypto.randomUUID(),
      label: `Frame ${keyframes.length + 1}`,
      homePlayers: homePlayers.map((p) => ({ ...p })),
      opponentPlayers: opponentPlayers.map((p) => ({ ...p })),
      ballPosition: { ...ballPosition },
      ballEnabled,
    };
    setKeyframes((prev) => [...prev, newFrame]);
  }

  function deleteKeyframe(id: string) {
    setKeyframes((prev) => {
      const next = prev.filter((f) => f.id !== id);
      return next;
    });
  }

  function clearKeyframes() {
    stopPlayback();
    setKeyframes([]);
    setCurrentFrameIndex(0);
    setActiveTutorial(null);
  }

  function jumpToFrame(index: number) {
    if (index < 0 || index >= keyframes.length) return;
    const frame = keyframes[index];
    setCurrentFrameIndex(index);
    setHomePlayers(frame.homePlayers.map((p) => ({ ...p })));
    setOpponentPlayers(frame.opponentPlayers.map((p) => ({ ...p })));
    setBallPosition({ ...frame.ballPosition });
    setBallEnabled(frame.ballEnabled);
  }

  // ── Playback engine ──────────────────────────────────────────────────────

  const stopPlayback = useCallback(() => {
    playStateRef.current.playing = false;
    setIsPlaying(false);
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    // keep speed in sync with ref
    playStateRef.current.speed = animSpeed;
  }, [animSpeed]);

  const startPlayback = useCallback(() => {
    if (keyframes.length < 2) return;

    // Reset to frame 0 if at end
    const startIdx = currentFrameIndex >= keyframes.length - 1 ? 0 : currentFrameIndex;

    playStateRef.current = { playing: true, fromIdx: startIdx, progress: 0, speed: animSpeed };
    setIsPlaying(true);
    setCurrentFrameIndex(startIdx);

    // Apply frame 0 immediately
    const frame0 = keyframes[startIdx];
    setHomePlayers(frame0.homePlayers.map((p) => ({ ...p })));
    setOpponentPlayers(frame0.opponentPlayers.map((p) => ({ ...p })));
    setBallPosition({ ...frame0.ballPosition });
    setBallEnabled(frame0.ballEnabled);

    let lastTime = performance.now();

    function tick(now: number) {
      const state = playStateRef.current;
      if (!state.playing) return;

      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const fromIdx = state.fromIdx;
      const toIdx = fromIdx + 1;

      if (toIdx >= keyframes.length) {
        // Reached the last frame — stop
        const lastFrame = keyframes[keyframes.length - 1];
        setHomePlayers(lastFrame.homePlayers.map((p) => ({ ...p })));
        setOpponentPlayers(lastFrame.opponentPlayers.map((p) => ({ ...p })));
        setBallPosition({ ...lastFrame.ballPosition });
        setBallEnabled(lastFrame.ballEnabled);
        setCurrentFrameIndex(keyframes.length - 1);
        stopPlayback();
        return;
      }

      state.progress += dt / state.speed;

      if (state.progress >= 1) {
        // Snap to destination frame, advance
        const destFrame = keyframes[toIdx];
        setHomePlayers(destFrame.homePlayers.map((p) => ({ ...p })));
        setOpponentPlayers(destFrame.opponentPlayers.map((p) => ({ ...p })));
        setBallPosition({ ...destFrame.ballPosition });
        setBallEnabled(destFrame.ballEnabled);
        setCurrentFrameIndex(toIdx);
        state.fromIdx = toIdx;
        state.progress = 0;
      } else {
        // Interpolate positions
        const t = state.progress;
        const fromFrame = keyframes[fromIdx];
        const toFrame = keyframes[toIdx];
        setHomePlayers(interpolatePlayers(fromFrame.homePlayers, toFrame.homePlayers, t));
        if (opponentEnabled) {
          setOpponentPlayers(interpolatePlayers(fromFrame.opponentPlayers, toFrame.opponentPlayers, t));
        }
        const bx = lerp(fromFrame.ballPosition.x, toFrame.ballPosition.x, t);
        const by = lerp(fromFrame.ballPosition.y, toFrame.ballPosition.y, t);
        setBallPosition({ x: bx, y: by });
        setBallEnabled(fromFrame.ballEnabled);
      }

      rafRef.current = requestAnimationFrame(tick);
    }

    rafRef.current = requestAnimationFrame(tick);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [keyframes, currentFrameIndex, animSpeed, opponentEnabled, stopPlayback]);

  // Clean up RAF on unmount
  useEffect(() => () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); }, []);

  function togglePlayback() {
    if (isPlaying) {
      stopPlayback();
    } else {
      startPlayback();
    }
  }

  function createTutorialFrames(frames: TutorialFrame[]): AnimationKeyframe[] {
    return frames.map((frame) => ({
      id: frame.id,
      label: frame.label,
      ballPosition: frame.ballPosition,
      homePlayers: homePlayers.map((player) => ({
        ...player,
        ...(frame.homePlayerPositions?.[player.number] ?? {}),
      })),
      opponentPlayers: opponentPlayers.map((player) => ({ ...player })),
      ballEnabled: true,
    }));
  }

  function loadTutorial(tutorialId: TutorialId) {
    stopPlayback();

    const tutorialFrames = createTutorialFrames(
      tutorialId === 'ball-control-1'
        ? [
            // ── Frame 1: Ready position ──────────────────────────────────────
            {
              id: 'bc1-ready',
              label: '1 · Ready position',
              ballPosition: { x: 49, y: 51 },
              homePlayerPositions: {
                // CM holds the ball in midfield
                6:  { x: 49, y: 51 },
                // Striker (receiver) drops slightly to create space
                9:  { x: 66, y: 50 },
                // Wingers hold width
                7:  { x: 68, y: 78 },
                11: { x: 68, y: 22 },
                // Support midfielders are compact
                8:  { x: 52, y: 65 },
                10: { x: 52, y: 35 },
              },
            },
            // ── Frame 2: Pass played ─────────────────────────────────────────
            {
              id: 'bc1-pass',
              label: '2 · CM plays the pass',
              ballPosition: { x: 59, y: 51 },
              homePlayerPositions: {
                // CM follows pass with body weight
                6:  { x: 50, y: 52 },
                // Striker opens his body sideways to receive across
                9:  { x: 67, y: 50 },
                // Wingers start diagonal runs
                7:  { x: 72, y: 76 },
                11: { x: 72, y: 24 },
                // Box-to-box mid tracks up
                8:  { x: 56, y: 64 },
                10: { x: 56, y: 36 },
              },
            },
            // ── Frame 3: First touch (cushion) ───────────────────────────────
            {
              id: 'bc1-touch',
              label: '3 · Soft first touch (inside foot)',
              ballPosition: { x: 67, y: 53 },
              homePlayerPositions: {
                // CM continues run to offer return option
                6:  { x: 53, y: 52 },
                // Striker cushions ball to his weaker side — creates angle
                9:  { x: 67, y: 50 },
                // Winger accelerates run in behind
                7:  { x: 77, y: 78 },
                11: { x: 75, y: 22 },
                8:  { x: 59, y: 63 },
                10: { x: 59, y: 37 },
              },
            },
            // ── Frame 4: Shoulder drop & turn ────────────────────────────────
            {
              id: 'bc1-turn',
              label: '4 · Shoulder drop — check & turn',
              ballPosition: { x: 70, y: 49 },
              homePlayerPositions: {
                // CM overruns slightly, becomes a passing option left
                6:  { x: 55, y: 53 },
                // Striker has turned — ball tucked to strong foot
                9:  { x: 70, y: 49 },
                // Winger is now in behind the defensive line
                7:  { x: 82, y: 76 },
                11: { x: 80, y: 22 },
                8:  { x: 63, y: 62 },
                10: { x: 62, y: 38 },
              },
            },
            // ── Frame 5: Drive into space ─────────────────────────────────────
            {
              id: 'bc1-drive',
              label: '5 · Drive — play winger in behind',
              ballPosition: { x: 82, y: 76 },
              homePlayerPositions: {
                // CM is support passing option
                6:  { x: 58, y: 54 },
                // Striker has played the ball and continues run
                9:  { x: 77, y: 50 },
                // Winger receives ball in behind — goal threat
                7:  { x: 84, y: 76 },
                11: { x: 82, y: 24 },
                8:  { x: 67, y: 60 },
                10: { x: 66, y: 40 },
              },
            },
          ]
        : [
            {
              id: 'tutorial-2-gk',
              label: '1. GK starts possession',
              ballPosition: { x: 7, y: 50 },
              homePlayerPositions: {
                1: { x: 7, y: 50 },
                4: { x: 20, y: 62 },
                5: { x: 20, y: 38 },
                6: { x: 38, y: 50 },
              },
            },
            {
              id: 'tutorial-2-rcb',
              label: '2. Right defender receives',
              ballPosition: { x: 24, y: 62 },
              homePlayerPositions: {
                1: { x: 10, y: 52 },
                2: { x: 29, y: 82 },
                4: { x: 24, y: 62 },
                5: { x: 19, y: 38 },
                6: { x: 39, y: 56 },
                8: { x: 48, y: 68 },
              },
            },
            {
              id: 'tutorial-2-lcb',
              label: '3. Left defender shares',
              ballPosition: { x: 24, y: 38 },
              homePlayerPositions: {
                1: { x: 10, y: 48 },
                3: { x: 29, y: 18 },
                4: { x: 24, y: 62 },
                5: { x: 24, y: 38 },
                6: { x: 40, y: 44 },
                10: { x: 48, y: 32 },
              },
            },
            {
              id: 'tutorial-2-midfield',
              label: '4. Midfield receives',
              ballPosition: { x: 45, y: 50 },
              homePlayerPositions: {
                4: { x: 27, y: 64 },
                5: { x: 27, y: 36 },
                6: { x: 45, y: 50 },
                8: { x: 52, y: 64 },
                10: { x: 52, y: 36 },
                7: { x: 72, y: 78 },
                11: { x: 72, y: 22 },
              },
            },
            {
              id: 'tutorial-2-right-wing',
              label: '5. Right winger stretches',
              ballPosition: { x: 75, y: 78 },
              homePlayerPositions: {
                6: { x: 48, y: 56 },
                8: { x: 58, y: 68 },
                10: { x: 56, y: 40 },
                7: { x: 75, y: 78 },
                9: { x: 78, y: 55 },
                11: { x: 72, y: 24 },
              },
            },
            {
              id: 'tutorial-2-left-wing',
              label: '6. Left winger combines',
              ballPosition: { x: 75, y: 22 },
              homePlayerPositions: {
                6: { x: 48, y: 44 },
                8: { x: 56, y: 60 },
                10: { x: 58, y: 32 },
                7: { x: 74, y: 76 },
                9: { x: 78, y: 45 },
                11: { x: 75, y: 22 },
              },
            },
            {
              id: 'tutorial-2-striker',
              label: '7. Striker finish',
              ballPosition: { x: 82, y: 50 },
              homePlayerPositions: {
                6: { x: 52, y: 50 },
                8: { x: 62, y: 62 },
                10: { x: 62, y: 38 },
                7: { x: 78, y: 72 },
                9: { x: 82, y: 50 },
                11: { x: 78, y: 28 },
              },
            },
          ],
    );

    setBallEnabled(true);
    setBallPosition({ ...tutorialFrames[0].ballPosition });
    setHomePlayers(tutorialFrames[0].homePlayers.map((player) => ({ ...player })));
    setOpponentPlayers(tutorialFrames[0].opponentPlayers.map((player) => ({ ...player })));
    setKeyframes(tutorialFrames);
    setCurrentFrameIndex(0);
    setAnimSpeed(tutorialId === 'ball-control-1' ? 1.0 : 1.1);
    setActiveTutorial(tutorialId);
  }

  // ── Render ───────────────────────────────────────────────────────────────

  const modeLabel = isPlaying
    ? 'Playing ▶'
    : activeTutorial === 'ball-control-1'
      ? 'Tutorial 1'
      : activeTutorial === 'team-build-up-2'
        ? 'Tutorial 2'
        : keyframes.length > 0
          ? 'Animate'
          : 'Drag & edit';

  return (
    <main className="app-shell">
      <aside className="control-panel" aria-label="Tactics controls">
        <div className="brand-lockup">
          <div className="brand-mark">
            <Shield size={24} />
          </div>
          <div>
            <p className="eyebrow">Matchboard</p>
            <h1>Soccer Tactics Board</h1>
          </div>
        </div>

        {/* ── Formation ── */}
        <section className="panel-section">
          <div className="section-heading">
            <UsersRound size={18} />
            <h2>Formation</h2>
          </div>
          <label className="field-label" htmlFor="home-formation">
            Primary team
          </label>
          <select
            id="home-formation"
            value={homeFormation}
            onChange={(event) => handleHomeFormationChange(event.target.value as FormationName)}
          >
            {formationNames.map((formation) => (
              <option key={formation} value={formation}>
                {formation}
              </option>
            ))}
          </select>
        </section>

        {/* ── Opponent ── */}
        <section className="panel-section">
          <div className="opponent-row">
            <div className="toggle-copy">
              <h2>Opponent</h2>
              <p>Toggle the second team into the shape.</p>
            </div>
            <label className="switch">
              <input
                aria-label="Show opponent"
                type="checkbox"
                checked={opponentEnabled}
                onChange={(event) => handleOpponentToggle(event.target.checked)}
              />
              <span aria-hidden="true" />
            </label>
          </div>

          {opponentEnabled ? (
            <>
              <label className="field-label" htmlFor="opponent-formation">
                Opponent formation
              </label>
              <select
                id="opponent-formation"
                value={opponentFormation}
                onChange={(event) => handleOpponentFormationChange(event.target.value as FormationName)}
              >
                {formationNames.map((formation) => (
                  <option key={formation} value={formation}>
                    {formation}
                  </option>
                ))}
              </select>
            </>
          ) : null}
        </section>

        {/* ── Ball ── */}
        <section className="panel-section">
          <div className="opponent-row">
            <div className="toggle-copy">
              <h2>Ball</h2>
              <p>Add a movable ball to mark possession or restart points.</p>
            </div>
            <label className="switch ball-switch">
              <input
                aria-label="Show ball"
                type="checkbox"
                checked={ballEnabled}
                onChange={(event) => setBallEnabled(event.target.checked)}
              />
              <span aria-hidden="true" />
            </label>
          </div>
        </section>

        {/* ── Selected Player ── */}
        <section className="panel-section player-editor">
          <h2>Selected Player</h2>
          {selectedPlayer ? (
            <>
              <div className="selected-chip">
                <span className={`mini-disc ${selectedPlayer.team}`} />
                <strong>#{selectedPlayer.number}</strong>
                <span>{selectedPlayer.position}</span>
              </div>
              <label className="field-label" htmlFor="player-name">
                Player name
              </label>
              <input
                id="player-name"
                value={selectedPlayer.name}
                onChange={(event) =>
                  updatePlayer(selectedPlayer.team, selectedPlayer.id, { name: event.target.value })
                }
              />
            </>
          ) : (
            <p>Select a player on the board.</p>
          )}
        </section>

        {/* ── Animation ── */}
        <section className="panel-section anim-section">
          <div className="section-heading">
            <Clapperboard size={18} />
            <h2>Animation</h2>
          </div>

          <button
            className={`tutorial-btn ${activeTutorial === 'ball-control-1' ? 'active' : ''}`}
            type="button"
            onClick={() => loadTutorial('ball-control-1')}
            disabled={isPlaying}
          >
            <Play size={15} />
            Tutorial 1: First touch control
          </button>

          <button
            className={`tutorial-btn ${activeTutorial === 'team-build-up-2' ? 'active' : ''}`}
            type="button"
            onClick={() => loadTutorial('team-build-up-2')}
            disabled={isPlaying}
          >
            <Play size={15} />
            Tutorial 2: GK to striker
          </button>

          {/* Speed control */}
          <div className="anim-speed-row">
            <label className="field-label" htmlFor="anim-speed">
              Transition speed
            </label>
            <div className="speed-track">
              <input
                id="anim-speed"
                type="range"
                min="0.3"
                max="4"
                step="0.1"
                value={animSpeed}
                onChange={(e) => setAnimSpeed(Number(e.target.value))}
              />
              <span className="speed-value">{animSpeed.toFixed(1)}s</span>
            </div>
          </div>

          {/* Keyframe list */}
          {keyframes.length > 0 ? (
            <div className="keyframe-list" role="list" aria-label="Keyframes">
              {keyframes.map((frame, index) => (
                <div
                  key={frame.id}
                  role="listitem"
                  className={`keyframe-item ${index === currentFrameIndex ? 'active' : ''}`}
                  onClick={() => { if (!isPlaying) jumpToFrame(index); }}
                >
                  <span className="kf-index">{index + 1}</span>
                  <span className="kf-label">{frame.label}</span>
                  <button
                    className="kf-delete"
                    type="button"
                    aria-label={`Delete ${frame.label}`}
                    onClick={(e) => { e.stopPropagation(); deleteKeyframe(frame.id); }}
                    disabled={isPlaying}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="anim-hint">Arrange players, then capture a frame. Add more frames to animate.</p>
          )}

          {/* Progress bar */}
          {keyframes.length > 1 && (
            <div className="anim-progress" aria-label="Animation progress">
              <div
                className="anim-progress-fill"
                style={{ width: `${(currentFrameIndex / (keyframes.length - 1)) * 100}%` }}
              />
            </div>
          )}

          {/* Controls */}
          <div className="anim-controls">
            <button
              className="anim-btn"
              type="button"
              title="Previous frame"
              disabled={isPlaying || currentFrameIndex === 0 || keyframes.length < 2}
              onClick={() => jumpToFrame(currentFrameIndex - 1)}
            >
              <SkipBack size={16} />
            </button>

            <button
              className={`anim-btn play-btn ${isPlaying ? 'playing' : ''}`}
              type="button"
              title={isPlaying ? 'Pause' : 'Play'}
              disabled={keyframes.length < 2}
              onClick={togglePlayback}
            >
              {isPlaying ? <Pause size={18} /> : <Play size={18} />}
            </button>

            <button
              className="anim-btn"
              type="button"
              title="Next frame"
              disabled={isPlaying || currentFrameIndex >= keyframes.length - 1 || keyframes.length < 2}
              onClick={() => jumpToFrame(currentFrameIndex + 1)}
            >
              <SkipForward size={16} />
            </button>

            <button
              className="anim-btn stop-btn"
              type="button"
              title="Stop & reset to frame 1"
              disabled={!isPlaying && keyframes.length === 0}
              onClick={() => { stopPlayback(); if (keyframes.length > 0) jumpToFrame(0); }}
            >
              <Square size={16} />
            </button>
          </div>

          <div className="anim-capture-row">
            <button
              className="capture-btn"
              type="button"
              disabled={isPlaying}
              onClick={captureKeyframe}
            >
              + Capture Frame
            </button>
            {keyframes.length > 0 && (
              <button
                className="clear-btn"
                type="button"
                disabled={isPlaying}
                onClick={clearKeyframes}
                title="Clear all keyframes"
              >
                <Trash2 size={15} />
              </button>
            )}
          </div>
        </section>

        <button className="reset-button" type="button" onClick={resetBoard} disabled={isPlaying}>
          <RotateCcw size={18} />
          Reset selected formations
        </button>
      </aside>

      <section className="board-area" aria-label="Soccer pitch">
        <div className="score-strip">
          <div>
            <span>Primary</span>
            <strong>{homeFormation}</strong>
          </div>
          <div>
            <span>Opponent</span>
            <strong>{opponentEnabled ? opponentFormation : 'Off'}</strong>
          </div>
          <div>
            <span>Mode</span>
            <strong>{modeLabel}</strong>
          </div>
        </div>

        <div className="pitch-frame">
          <div className="pitch" ref={pitchRef}>
            <div className="pitch-line halfway" />
            <div className="pitch-line center-circle" />
            <div className="pitch-line center-spot" />
            <div className="pitch-line box left-box" />
            <div className="pitch-line box right-box" />
            <div className="pitch-line six left-six" />
            <div className="pitch-line six right-six" />
            <div className="goal left-goal" />
            <div className="goal right-goal" />

            {activeTutorial === 'ball-control-1' ? (
              <div className="tutorial-path" aria-hidden="true">
                <span className="touch-point touch-one" />
                <span className="touch-point touch-two" />
                <span className="touch-point touch-three" />
                <span className="touch-point touch-four" />
                <span className="touch-point touch-five" />
              </div>
            ) : null}

            {activeTutorial === 'team-build-up-2' ? (
              <div className="tutorial-path tutorial-path-build-up" aria-hidden="true">
                <span className="touch-point build-up-one" />
                <span className="touch-point build-up-two" />
                <span className="touch-point build-up-three" />
                <span className="touch-point build-up-four" />
                <span className="touch-point build-up-five" />
                <span className="touch-point build-up-six" />
                <span className="touch-point build-up-seven" />
              </div>
            ) : null}

            {ballEnabled ? (
              <button
                aria-label="Ball"
                className={`ball-node ${activeTutorial ? 'tutorial-ball' : ''}`}
                type="button"
                style={{ left: `${ballPosition.x}%`, top: `${ballPosition.y}%` }}
                onPointerDown={handleBallPointerDown}
                onPointerMove={(event) => {
                  if (!isPlaying && event.currentTarget.hasPointerCapture(event.pointerId)) {
                    moveBall(event);
                  }
                }}
              >
                <span aria-hidden="true" />
              </button>
            ) : null}

            {visiblePlayers.map((player) => (
              <button
                className={`player-node ${player.team} ${player.id === selectedPlayer?.id ? 'selected' : ''}`}
                key={player.id}
                type="button"
                style={{ left: `${player.x}%`, top: `${player.y}%` }}
                onPointerDown={(event) => handlePointerDown(event, player)}
                onPointerMove={(event) => {
                  if (!isPlaying && event.currentTarget.hasPointerCapture(event.pointerId)) {
                    movePlayer(event, player);
                  }
                }}
                aria-label={`${player.name}, ${player.position}`}
              >
                <span className="node-number">{player.number}</span>
                <span className="node-text">
                  <strong>{player.name || 'Unnamed'}</strong>
                  <small>{player.position}</small>
                </span>
              </button>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}

export default App;
