import { PointerEvent, useMemo, useRef, useState } from 'react';
import { RotateCcw, Shield, UsersRound } from 'lucide-react';
import { clampPercent, createPlayers, formationNames, resetPlayersToFormation } from './formations';
import type { FormationName, PlayerNode, TeamSide } from './types';

function App() {
  const pitchRef = useRef<HTMLDivElement | null>(null);
  const [homeFormation, setHomeFormation] = useState<FormationName>('4-3-3');
  const [opponentFormation, setOpponentFormation] = useState<FormationName>('4-4-2');
  const [homePlayers, setHomePlayers] = useState<PlayerNode[]>(() => createPlayers('home', '4-3-3'));
  const [opponentPlayers, setOpponentPlayers] = useState<PlayerNode[]>(() => createPlayers('opponent', '4-4-2'));
  const [opponentEnabled, setOpponentEnabled] = useState(false);
  const [ballEnabled, setBallEnabled] = useState(false);
  const [ballPosition, setBallPosition] = useState({ x: 50, y: 50 });
  const [selectedPlayerId, setSelectedPlayerId] = useState(homePlayers[9].id);

  const visiblePlayers = useMemo(
    () => (opponentEnabled ? [...homePlayers, ...opponentPlayers] : homePlayers),
    [homePlayers, opponentEnabled, opponentPlayers],
  );

  const selectedPlayer = visiblePlayers.find((player) => player.id === selectedPlayerId) ?? visiblePlayers[0];

  function updatePlayer(team: TeamSide, id: string, patch: Partial<PlayerNode>) {
    const update = (players: PlayerNode[]) =>
      players.map((player) => (player.id === id ? { ...player, ...patch } : player));

    if (team === 'home') {
      setHomePlayers(update);
    } else {
      setOpponentPlayers(update);
    }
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

        <section className="panel-section">
          <div className="opponent-row">
            <div>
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

        <section className="panel-section">
          <div className="opponent-row">
            <div>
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

        <button className="reset-button" type="button" onClick={resetBoard}>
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
            <strong>Drag & edit</strong>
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
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) {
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
                  if (event.currentTarget.hasPointerCapture(event.pointerId)) {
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
