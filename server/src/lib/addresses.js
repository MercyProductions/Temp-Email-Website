import { randomInt } from 'node:crypto';

/**
 * Random local-part generation for disposable addresses.
 * Format: <adjective><noun><2-4 digits>, e.g. "quietfalcon83".
 * Readable enough to type by hand, random enough to avoid collisions
 * (collisions are additionally guarded by the UNIQUE constraint + retry).
 */

const ADJECTIVES = [
  'quiet', 'brave', 'sunny', 'rapid', 'lucky', 'misty', 'noble', 'vivid',
  'amber', 'cosmic', 'crisp', 'dusty', 'eager', 'fuzzy', 'gentle', 'hazel',
  'icy', 'jolly', 'keen', 'lunar', 'mellow', 'nimble', 'polar', 'royal',
  'silent', 'tidal', 'urban', 'velvet', 'wild', 'zesty',
];

const NOUNS = [
  'falcon', 'otter', 'maple', 'comet', 'harbor', 'ember', 'ridge', 'lark',
  'badger', 'cedar', 'delta', 'fox', 'glacier', 'heron', 'iris', 'jaguar',
  'koala', 'lynx', 'meadow', 'nova', 'orbit', 'pine', 'quartz', 'raven',
  'sparrow', 'tiger', 'umbra', 'violet', 'walrus', 'zephyr',
];

export function generateLocalPart() {
  const adjective = ADJECTIVES[randomInt(ADJECTIVES.length)];
  const noun = NOUNS[randomInt(NOUNS.length)];
  const digits = randomInt(10, 10_000); // 2–4 digits
  return `${adjective}${noun}${digits}`;
}
