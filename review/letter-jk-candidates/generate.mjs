// Review-only generator: ElevenLabs candidates for the letter names J and K.
// Same voice (ELEVENLABS_VOICE_ID or the production default), same model and
// settings as scripts/generate-audio.ts, plus a fixed seed so each take can be
// reproduced. Writes only into this folder.
import { readFileSync, writeFileSync } from "node:fs";
const env = Object.fromEntries(readFileSync(".env","utf8").split(/\r?\n/).filter(l=>/^[A-Z_]+=/.test(l)).map(l=>[l.slice(0,l.indexOf("=")), l.slice(l.indexOf("=")+1).trim().replace(/^"|"$/g,"")]));
const VOICE = env.ELEVENLABS_VOICE_ID || "21m00Tcm4TlvDq8ikWAM";
const SETTINGS = { stability: 0.5, similarity_boost: 0.75 };
const plan = [
  ["J1","Jay",11],["J2","Jay",12],["J3","Jay",13],["J4","Jay.",11],["J5","Jaye",11],["J6","J",12],
  ["K1","Kay",11],["K2","Kay",12],["K3","Kay",13],["K4","Kay.",11],["K5","Kaye",11],["K6","K",12],
];
const meta = [];
for (const [id,text,seed] of plan) {
  const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}`,{method:"POST",headers:{"xi-api-key":env.ELEVENLABS_API_KEY,"Content-Type":"application/json",Accept:"audio/mpeg"},body:JSON.stringify({text,model_id:"eleven_multilingual_v2",seed,voice_settings:SETTINGS})});
  if (!r.ok) { console.log(id,"ERR",r.status); continue; }
  const file = `${id}.mp3`; writeFileSync(`${process.argv[2]}/${file}`, Buffer.from(await r.arrayBuffer()));
  meta.push({ id, letter: id[0], text, seed, file, model:"eleven_multilingual_v2", ...SETTINGS });
}
writeFileSync(`${process.argv[2]}/candidates.json`, JSON.stringify({ voiceNote: "same voice as production (ELEVENLABS_VOICE_ID)", candidates: meta }, null, 2));
console.log("generated", meta.length);
