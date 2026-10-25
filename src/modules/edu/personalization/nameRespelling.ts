// How a learner's first name is SAID: a few common Indian names that speech
// engines (the voice service and browser voices alike) tend to mispronounce, spelled
// the way they should sound. Only what is spoken changes; the name on screen
// stays exactly as the family typed it. Add names here as families report them.

import { learnerFirstName } from "./learnerName";

/** Lower-case first name -> spoken spelling. */
export const NAME_RESPELLINGS: Readonly<Record<string, string>> = {
  aarav: "Aa-ruv",
  aadhya: "Aadh-ya",
  ananya: "Uh-nun-ya",
  arjun: "Ur-jun",
  aditi: "Uh-di-tee",
  diya: "Dee-ya",
  ishaan: "Ee-shaan",
  kabir: "Ka-beer",
  riya: "Ree-ya",
  saanvi: "Saan-vee",
  vihaan: "Vee-haan",
  sai: "Saa-ee",
};

/** The key a name's clip is stored under: the first name (learnerFirstName),
 *  Unicode-normalised and lower-cased, so "asha", "Asha " and "ASHA" share one
 *  clip. Null when the profile name doesn't look like a name. */
export function nameClipKey(raw: unknown): string | null {
  const first = learnerFirstName(raw);
  return first ? first.normalize("NFC").toLocaleLowerCase() : null;
}

/** What a voice is asked to say for this name. */
export function spokenFormOfName(raw: unknown): string | null {
  const first = learnerFirstName(raw);
  if (!first) return null;
  const key = first.normalize("NFC").toLocaleLowerCase();
  return NAME_RESPELLINGS[key] ?? first;
}
