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

  // ── Render ───────────────────────────────────────────────────────────────

  const modeLabel = isPlaying ? 'Playing ▶' : keyframes.length > 0 ? 'Animate' : 'Drag & edit';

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

            {ballEnabled ? (
              <button
                aria-label="Ball"
                className="ball-node"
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
