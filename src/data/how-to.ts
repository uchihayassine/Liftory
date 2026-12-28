import { getLanguage } from '@/i18n';
import type { Exercise } from '@/lib/types';
import { HOW_TO_TN } from './how-to-tn';

/** The instructions in the chosen language. Custom exercises keep the words of their owner. */
export function howTo(e: Exercise): Pick<Exercise, 'instructions' | 'mistakes'> {
  const translated = getLanguage() === 'tn' && !e.custom ? HOW_TO_TN[e.id] : undefined;
  return translated ? { instructions: translated[0], mistakes: translated[1] } : e;
}
