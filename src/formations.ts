import type { Formation, FormationName, FormationSlot, PlayerNode, TeamSide } from './types';

const homeSlots: Record<FormationName, FormationSlot[]> = {
  '4-3-3': [
    { number: 1, position: 'GK', x: 7, y: 50 },
    { number: 2, position: 'RB', x: 22, y: 82 },
    { number: 4, position: 'RCB', x: 20, y: 60 },
    { number: 5, position: 'LCB', x: 20, y: 40 },
    { number: 3, position: 'LB', x: 22, y: 18 },
    { number: 6, position: 'DM', x: 40, y: 50 },
    { number: 8, position: 'RCM', x: 49, y: 67 },
    { number: 10, position: 'LCM', x: 49, y: 33 },
    { number: 7, position: 'RW', x: 72, y: 82 },
    { number: 9, position: 'ST', x: 80, y: 50 },
    { number: 11, position: 'LW', x: 72, y: 18 },
  ],
  '4-4-2': [
    { number: 1, position: 'GK', x: 7, y: 50 },
    { number: 2, position: 'RB', x: 22, y: 82 },
    { number: 4, position: 'RCB', x: 20, y: 60 },
    { number: 5, position: 'LCB', x: 20, y: 40 },
    { number: 3, position: 'LB', x: 22, y: 18 },
    { number: 7, position: 'RM', x: 48, y: 80 },
    { number: 6, position: 'RCM', x: 45, y: 58 },
    { number: 8, position: 'LCM', x: 45, y: 42 },
    { number: 11, position: 'LM', x: 48, y: 20 },
    { number: 9, position: 'RST', x: 74, y: 60 },
    { number: 10, position: 'LST', x: 74, y: 40 },
  ],
  '3-5-2': [
    { number: 1, position: 'GK', x: 7, y: 50 },
    { number: 4, position: 'RCB', x: 22, y: 66 },
    { number: 5, position: 'CB', x: 19, y: 50 },
    { number: 3, position: 'LCB', x: 22, y: 34 },
    { number: 2, position: 'RWB', x: 48, y: 84 },
    { number: 6, position: 'DM', x: 40, y: 50 },
    { number: 8, position: 'RCM', x: 53, y: 64 },
    { number: 10, position: 'LCM', x: 53, y: 36 },
    { number: 11, position: 'LWB', x: 48, y: 16 },
    { number: 9, position: 'RST', x: 76, y: 60 },
    { number: 7, position: 'LST', x: 76, y: 40 },
  ],
  '4-2-3-1': [
    { number: 1, position: 'GK', x: 7, y: 50 },
    { number: 2, position: 'RB', x: 22, y: 82 },
    { number: 4, position: 'RCB', x: 20, y: 60 },
    { number: 5, position: 'LCB', x: 20, y: 40 },
    { number: 3, position: 'LB', x: 22, y: 18 },
    { number: 6, position: 'RDM', x: 40, y: 58 },
    { number: 8, position: 'LDM', x: 40, y: 42 },
    { number: 7, position: 'RAM', x: 62, y: 76 },
    { number: 10, position: 'CAM', x: 66, y: 50 },
    { number: 11, position: 'LAM', x: 62, y: 24 },
    { number: 9, position: 'ST', x: 80, y: 50 },
  ],
};

export const formations: Record<FormationName, Formation> = Object.fromEntries(
  Object.entries(homeSlots).map(([label, slots]) => [label, { label, slots }]),
) as Record<FormationName, Formation>;

export const formationNames = Object.keys(formations) as FormationName[];

const baseNames = ['Keeper', 'Back', 'Stopper', 'Anchor', 'Wing', 'Screen', 'Runner', 'Engine', 'Finisher', 'Creator', 'Wide'];

export function clampPercent(value: number): number {
  return Math.min(96, Math.max(4, value));
}

export function mirrorSlot(slot: FormationSlot): FormationSlot {
  return {
    ...slot,
    x: 100 - slot.x,
    y: 100 - slot.y,
  };
}

export function createPlayers(team: TeamSide, formationName: FormationName): PlayerNode[] {
  const slots = formations[formationName].slots;
  const teamPrefix = team === 'home' ? 'home' : 'opponent';

  return slots.map((slot, index) => {
    const placedSlot = team === 'opponent' ? mirrorSlot(slot) : slot;

    return {
      ...placedSlot,
      id: `${teamPrefix}-${slot.number}`,
      team,
      name: team === 'home' ? baseNames[index] : `Opp ${slot.position}`,
    };
  });
}

export function resetPlayersToFormation(
  currentPlayers: PlayerNode[],
  formationName: FormationName,
  team: TeamSide,
): PlayerNode[] {
  const freshPlayers = createPlayers(team, formationName);
  const currentByNumber = new Map(currentPlayers.map((player) => [player.number, player]));

  return freshPlayers.map((player) => ({
    ...player,
    name: currentByNumber.get(player.number)?.name ?? player.name,
  }));
}
