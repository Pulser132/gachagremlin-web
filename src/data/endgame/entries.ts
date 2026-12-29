/**
 * Shapes of the generated character and Light Cone lists
 * (`characters.ts` and `lightcones.ts`, written by `npm run gen:lists`).
 */
import type { Element, Path } from './periods.ts';

export interface CharacterEntry {
  id: number;
  /** The wiki's page name; "Trailblazer" or "March 7th" for each of their Paths. */
  name: string;
  path: Path;
  element: Element;
  rarity: number;
}

export interface LightConeEntry {
  id: number;
  name: string;
  path: Path;
  rarity: number;
}
