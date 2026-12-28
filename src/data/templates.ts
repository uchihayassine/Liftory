import { newId } from '@/lib/db';
import type { Text } from '@/i18n';
import type { Routine } from '@/lib/types';

type Line = [exerciseId: string, sets: number, repMin: number, repMax: number, restSec: number];
interface TemplateDay { name: string; lines: Line[] }
export interface Program { name: string; summary: Text; days: TemplateDay[] }

const push: TemplateDay = { name: 'Push', lines: [
  ['bb-bench', 3, 6, 10, 180], ['db-incline-bench', 3, 8, 12, 120], ['db-shoulder-press', 3, 8, 12, 120],
  ['db-lateral-raise', 3, 12, 15, 60], ['cb-rope-pushdown', 3, 10, 15, 60],
] };
const pull: TemplateDay = { name: 'Pull', lines: [
  ['cb-lat-pulldown', 3, 8, 12, 120], ['bb-row', 3, 6, 10, 120], ['cb-seated-row', 3, 8, 12, 90],
  ['cb-face-pull', 3, 12, 15, 60], ['db-curl', 3, 8, 12, 60],
] };
const legs: TemplateDay = { name: 'Legs', lines: [
  ['bb-squat', 3, 6, 10, 180], ['bb-rdl', 3, 8, 12, 120], ['mc-leg-press', 3, 10, 15, 120],
  ['mc-seated-curl', 3, 10, 15, 60], ['mc-standing-calf', 3, 10, 15, 60],
] };
const upperA: TemplateDay = { name: 'Upper A', lines: [
  ['bb-bench', 4, 5, 8, 180], ['bb-row', 4, 6, 10, 120], ['bb-ohp', 3, 6, 10, 120],
  ['cb-lat-pulldown', 3, 8, 12, 90], ['db-curl', 2, 8, 12, 60], ['cb-pushdown', 2, 10, 15, 60],
] };
const lowerA: TemplateDay = { name: 'Lower A', lines: [
  ['bb-squat', 4, 5, 8, 180], ['bb-rdl', 3, 8, 12, 120], ['mc-leg-extension', 3, 10, 15, 60],
  ['mc-lying-curl', 3, 10, 15, 60], ['mc-standing-calf', 4, 10, 15, 60],
] };
const upperB: TemplateDay = { name: 'Upper B', lines: [
  ['db-incline-bench', 4, 8, 12, 120], ['cb-seated-row', 4, 8, 12, 90], ['db-lateral-raise', 4, 12, 15, 60],
  ['cb-close-pulldown', 3, 8, 12, 90], ['db-hammer-curl', 3, 10, 15, 60], ['cb-overhead-ext', 3, 10, 15, 60],
] };
const lowerB: TemplateDay = { name: 'Lower B', lines: [
  ['bb-hip-thrust', 4, 8, 12, 120], ['mc-leg-press', 4, 10, 15, 120], ['db-bulgarian', 3, 8, 12, 90],
  ['mc-seated-curl', 3, 10, 15, 60], ['mc-seated-calf', 4, 12, 20, 60],
] };

export const PROGRAMS: Program[] = [
  { name: 'Push / Pull / Legs', summary: 'Three days, one for each movement type.', days: [push, pull, legs] },
  { name: 'Full Body', summary: 'Two alternating days, good for two or three sessions a week.', days: [
    { name: 'Full Body A', lines: [
      ['bb-squat', 3, 5, 8, 180], ['bb-bench', 3, 6, 10, 120], ['cb-seated-row', 3, 8, 12, 90],
      ['db-lateral-raise', 2, 12, 15, 60], ['cb-crunch', 2, 10, 15, 60],
    ] },
    { name: 'Full Body B', lines: [
      ['bb-rdl', 3, 6, 10, 120], ['db-shoulder-press', 3, 8, 12, 120], ['cb-lat-pulldown', 3, 8, 12, 90],
      ['mc-leg-press', 3, 10, 15, 120], ['db-curl', 2, 8, 12, 60],
    ] },
  ] },
  { name: 'Upper / Lower', summary: 'Four hypertrophy days, each muscle twice a week.', days: [upperA, lowerA, upperB, lowerB] },
  { name: 'Five-Day Hypertrophy', summary: 'Push, pull and legs, then an upper and a lower day.', days: [push, pull, legs, upperB, lowerB] },
  { name: 'Arnold Split', summary: 'Chest and back, shoulders and arms, then legs.', days: [
    { name: 'Chest and Back', lines: [
      ['bb-bench', 4, 6, 10, 120], ['db-incline-bench', 3, 8, 12, 90], ['bw-pullup', 4, 6, 12, 120],
      ['bb-row', 4, 8, 12, 120], ['db-pullover', 3, 10, 15, 90],
    ] },
    { name: 'Shoulders and Arms', lines: [
      ['db-arnold-press', 4, 8, 12, 120], ['db-lateral-raise', 4, 12, 15, 60], ['bb-curl', 3, 8, 12, 90],
      ['bb-skullcrusher', 3, 8, 12, 90], ['db-incline-curl', 3, 10, 12, 60], ['cb-pushdown', 3, 10, 15, 60],
    ] },
    legs,
  ] },
];

export const routinesFromProgram = (program: Program, now = Date.now()): Routine[] =>
  program.days.map((day, i) => ({
    id: newId(),
    name: day.name,
    notes: '',
    days: [],
    createdAt: now + i,
    updatedAt: now,
    exercises: day.lines.map(([exerciseId, sets, repMin, repMax, restSec]) => ({
      id: newId(), exerciseId, sets, repMin, repMax, restSec, notes: '',
    })),
  }));
