export type TeamSide = 'home' | 'opponent';

export type FormationName = '4-3-3' | '4-4-2' | '3-5-2' | '4-2-3-1';

export interface FormationSlot {
  number: number;
  position: string;
  x: number;
  y: number;
}

export interface Formation {
  label: FormationName;
  slots: FormationSlot[];
}

export interface PlayerNode extends FormationSlot {
  id: string;
  team: TeamSide;
  name: string;
}

export interface AnimationKeyframe {
  id: string;
  label: string;
  homePlayers: PlayerNode[];
  opponentPlayers: PlayerNode[];
  ballPosition: { x: number; y: number };
  ballEnabled: boolean;
}
