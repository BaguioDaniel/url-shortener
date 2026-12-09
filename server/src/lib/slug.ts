import { randomInt } from "crypto";

// Lowercase + digits: 36^8 ≈ 2.8 trillion combinations for the default length,
// and links stay easy to read aloud / type (no O vs 0 case ambiguity).
const ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";

/** Cryptographically random slug so links can't be enumerated sequentially. */
export function generateSlug(length: number): string {
  let slug = "";
  for (let i = 0; i < length; i++) {
    slug += ALPHABET[randomInt(ALPHABET.length)];
  }
  return slug;
}
