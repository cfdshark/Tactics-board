import { describe, expect, it } from 'vitest';
import { clampPercent, createPlayers, resetPlayersToFormation } from './formations';

describe('formation helpers', () => {
  it('creates exactly 11 players with stable ids for a formation', () => {
    const players = createPlayers('home', '4-3-3');

    expect(players).toHaveLength(11);
    expect(players[0]).toMatchObject({ id: 'home-1', position: 'GK', x: 7, y: 50 });
    expect(new Set(players.map((player) => player.id)).size).toBe(11);
  });

  it('mirrors opponent positions to the opposite half', () => {
    const home = createPlayers('home', '4-4-2');
    const opponent = createPlayers('opponent', '4-4-2');

    expect(opponent[0].x).toBe(100 - home[0].x);
    expect(opponent[0].y).toBe(100 - home[0].y);
    expect(opponent[0].id).toBe('opponent-1');
  });

  it('resets coordinates while preserving edited names', () => {
    const moved = createPlayers('home', '4-3-3').map((player) =>
      player.number === 9 ? { ...player, name: 'Nova Nine', x: 45, y: 45 } : player,
    );

    const reset = resetPlayersToFormation(moved, '4-4-2', 'home');
    const striker = reset.find((player) => player.number === 9);

    expect(striker).toMatchObject({ name: 'Nova Nine', x: 74, y: 60 });
  });

  it('clamps drag coordinates inside the field', () => {
    expect(clampPercent(-20)).toBe(4);
    expect(clampPercent(42)).toBe(42);
    expect(clampPercent(120)).toBe(96);
  });
});
