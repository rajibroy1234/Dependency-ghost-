import { OBJECTS_CATALOG, type ObjectAction, type ObjectProfile } from '../data/objects';
import type { StudioMode } from './audioBridge';

export type ParsedPrompt = {
  mode: StudioMode | 'objects';
  preset?: string;
  bpm?: number;
  mood: string;
};
export type CatalogMatch = { object: ObjectProfile; action: ObjectAction; score: number };

const NATURE_PRESETS = [
  { preset: 'Thunderstorm', terms: ['thunderstorm', 'thunder', 'lightning', 'storm'] },
  { preset: 'Ocean', terms: ['ocean', 'sea', 'waves', 'surf', 'tide'] },
  { preset: 'Rain', terms: ['rain', 'drizzle', 'monsoon', 'downpour', 'patter'] },
  { preset: 'Wind', terms: ['wind', 'gale', 'breeze', 'gust'] },
  { preset: 'Campfire', terms: ['campfire', 'fire', 'flame', 'embers', 'crackle'] },
  { preset: 'Forest Wind', terms: ['forest', 'leaves', 'trees', 'canopy'] },
];

export function parsePrompt(raw: string): ParsedPrompt {
  const text = raw.toLowerCase();
  const bpmMatch = text.match(/\b(\d{2,3})\s*bpm\b/);
  const bpm = bpmMatch ? Math.max(50, Math.min(170, Number(bpmMatch[1]))) : undefined;
  if (/\b(live mic|microphone|listen to|listen live|real[- ]time sound|my surroundings)\b/.test(text)) {
    return { mode: 'live', bpm, mood: 'Live sound scene' };
  }
  const nature = NATURE_PRESETS.find((item) => item.terms.some((term) => text.includes(term)));
  const hasNatureContext = Boolean(nature) || /\b(ambient|nature|weather|environment|foley|rainfall|oceanic)\b/.test(text);
  const hasMusicContext = /\b(music|beat|phonk|drum|melody|synth|techno|ambient beat|hip hop|hip-hop|lofi|lo-fi)\b/.test(text);
  if (hasNatureContext && !hasMusicContext) return { mode: 'nature', preset: nature?.preset || 'Rain', bpm, mood: 'Environmental soundscape' };
  if (hasMusicContext) {
    const inferredBpm = bpm ?? (/\b(phonk|techno|fast|energetic|driving)\b/.test(text) ? 132 : /\b(calm|slow|lofi|lo-fi|chill)\b/.test(text) ? 82 : 112);
    return { mode: 'music', bpm: inferredBpm, mood: /\b(dark|phonk|noir)\b/.test(text) ? 'Dark pulse' : 'Procedural beat' };
  }
  return { mode: 'objects', bpm, mood: 'Sound object match' };
}

const STOP_WORDS = new Set(['a', 'an', 'the', 'on', 'in', 'at', 'to', 'with', 'for', 'and', 'of', 'is', 'are', 'be', 'by', 'into', 'my', 'make', 'create', 'generate', 'sound', 'sounds', 'scene', 'object', 'please']);
function tokensOf(text: string): string[] {
  return text.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((token) => token.length > 1 && !STOP_WORDS.has(token));
}

export function matchCatalogPrompt(raw: string): CatalogMatch | null {
  const tokens = tokensOf(raw);
  if (!tokens.length) return null;
  let best: CatalogMatch | null = null;
  for (const object of OBJECTS_CATALOG) {
    for (const action of object.actions) {
      const name = object.name.toLowerCase();
      const actionText = `${action.label} ${action.driver}`.toLowerCase();
      const objectText = `${object.description} ${object.tags.join(' ')} ${object.category}`.toLowerCase();
      let score = 0;
      for (const token of tokens) {
        if (name === token) score += 12;
        else if (name.includes(token)) score += 8;
        if (action.label.toLowerCase().includes(token)) score += 6;
        if (actionText.includes(token)) score += 3;
        if (object.tags.some((tag) => tag.toLowerCase() === token)) score += 5;
        else if (objectText.includes(token)) score += 2;
      }
      if (score > (best?.score || 0)) best = { object, action, score };
    }
  }
  return best && best.score > 0 ? best : null;
}
