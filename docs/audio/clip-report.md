# Audio clip check

175 files checked (2026-10-30): 174 pass, 1 fail.
Rules: short items (letters, numbers, sounds, words) at most 2.5 s with at most 0.35 s of silence before and 0.6 s after; lines (Edu's dialogue, phrases, sentences) at most 8 s; speech level -30 to -10 dBFS RMS; noise floor at most -50 dBFS; no clipping. Pronunciation is not checked by this script.

## Failing

| File | Text | Length s | Speech dBFS | Peak dBFS | Noise floor | Lead s | Trail s | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| letter-p.mp3 | P | 0.79 | -8.6 | -1.5 | -87.6 | 0.04 | 0.38 | FAIL: too loud (-8.6 dBFS) |

## All clips

| File | Text | Length s | Speech dBFS | Peak dBFS | Noise floor | Lead s | Trail s | Result |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| letter-a.mp3 | Eigh | 0.74 | -12.1 | -4.9 | -88.4 | 0.06 | 0.36 | pass |
| letter-b.mp3 | B | 0.74 | -15.5 | -3.9 | -70.4 | 0.14 | 0.24 | pass |
| letter-c.mp3 | C | 0.74 | -13.7 | -3.9 | -84.0 | 0.00 | 0.20 | pass |
| letter-d.mp3 | D | 0.56 | -16.9 | -6.7 | -86.0 | 0.00 | 0.20 | pass |
| letter-e.mp3 | E | 0.51 | -15.3 | -6.6 | -85.1 | 0.00 | 0.20 | pass |
| letter-f.mp3 | F | 0.70 | -15.1 | -2.2 | -56.7 | 0.14 | 0.40 | pass |
| letter-g.mp3 | G | 0.65 | -16.1 | -4.8 | -67.2 | 0.00 | 0.22 | pass |
| letter-h.mp3 | H | 0.70 | -16.2 | -6.0 | -76.1 | 0.02 | 0.20 | pass |
| letter-i.mp3 | I | 0.70 | -17.5 | -4.0 | -80.9 | 0.16 | 0.22 | pass |
| letter-j.mp3 | Jay | 0.93 | -18.7 | -5.1 | -61.6 | 0.18 | 0.28 | pass |
| letter-k.mp3 | Kay | 0.88 | -18.5 | -8.4 | -65.2 | 0.14 | 0.28 | pass |
| letter-l.mp3 | L | 0.56 | -17.8 | -2.1 | -79.0 | 0.02 | 0.20 | pass |
| letter-m.mp3 | M | 0.70 | -17.1 | -3.2 | -87.2 | 0.14 | 0.24 | pass |
| letter-n.mp3 | N | 0.60 | -22.5 | -10.6 | -85.3 | 0.00 | 0.24 | pass |
| letter-o.mp3 | O | 0.60 | -12.1 | -3.4 | -85.4 | 0.00 | 0.24 | pass |
| letter-p.mp3 | P | 0.79 | -8.6 | -1.5 | -87.6 | 0.04 | 0.38 | FAIL: too loud (-8.6 dBFS) |
| letter-q.mp3 | Q | 0.56 | -12.8 | -3.5 | -76.6 | 0.08 | 0.24 | pass |
| letter-r.mp3 | R | 0.51 | -19.2 | -7.4 | -87.3 | 0.00 | 0.24 | pass |
| letter-s.mp3 | S | 0.79 | -19.7 | -7.9 | -87.2 | 0.16 | 0.30 | pass |
| letter-t.mp3 | T | 0.46 | -18.2 | -8.1 | -67.1 | 0.08 | 0.18 | pass |
| letter-u.mp3 | U | 0.70 | -21.1 | -11.4 | -75.5 | 0.16 | 0.22 | pass |
| letter-v.mp3 | V | 0.88 | -16.4 | -7.9 | -84.2 | 0.14 | 0.38 | pass |
| letter-w.mp3 | W | 1.07 | -18.5 | -6.0 | -77.5 | 0.16 | 0.24 | pass |
| letter-x.mp3 | X | 0.65 | -14.2 | -1.0 | -69.4 | 0.00 | 0.20 | pass |
| letter-y.mp3 | Y | 0.93 | -19.1 | -9.0 | -86.8 | 0.16 | 0.40 | pass |
| letter-z.mp3 | Zed | 0.70 | -17.5 | -3.7 | -85.9 | 0.00 | 0.22 | pass |
| number-0.mp3 | zero | 0.74 | -12.0 | -2.7 | -81.7 | 0.00 | 0.26 | pass |
| number-1.mp3 | one | 0.79 | -15.6 | -3.4 | -87.8 | 0.00 | 0.32 | pass |
| number-2.mp3 | two | 0.88 | -15.6 | -8.1 | -85.0 | 0.18 | 0.38 | pass |
| number-3.mp3 | three | 0.88 | -19.4 | -10.9 | -86.8 | 0.18 | 0.30 | pass |
| number-4.mp3 | four | 0.70 | -12.7 | -3.0 | -82.8 | 0.06 | 0.34 | pass |
| number-5.mp3 | five | 0.74 | -18.2 | -4.0 | -81.8 | 0.10 | 0.26 | pass |
| number-6.mp3 | six | 0.88 | -20.6 | -4.9 | -83.9 | 0.10 | 0.34 | pass |
| number-7.mp3 | seven | 0.98 | -18.5 | -6.3 | -72.2 | 0.14 | 0.24 | pass |
| number-8.mp3 | eight | 0.65 | -17.0 | -5.7 | -63.9 | 0.14 | 0.22 | pass |
| number-9.mp3 | nine | 0.74 | -17.5 | -7.4 | -84.9 | 0.00 | 0.22 | pass |
| word-cat.mp3 | cat | 0.79 | -17.6 | -4.9 | -79.7 | 0.18 | 0.34 | pass |
| word-sun.mp3 | sun | 1.07 | -16.5 | -6.3 | -62.0 | 0.14 | 0.34 | pass |
| word-dog.mp3 | dog | 0.84 | -16.1 | -3.8 | -86.6 | 0.14 | 0.26 | pass |
| word-hat.mp3 | hat | 0.84 | -16.2 | -1.3 | -80.5 | 0.02 | 0.26 | pass |
| word-pig.mp3 | pig | 0.88 | -14.5 | -5.8 | -86.4 | 0.18 | 0.26 | pass |
| word-bus.mp3 | bus | 0.98 | -22.3 | -9.9 | -87.3 | 0.06 | 0.28 | pass |
| word-cup.mp3 | cup | 0.88 | -11.6 | -2.4 | -86.0 | 0.16 | 0.54 | pass |
| word-box.mp3 | box | 0.84 | -21.6 | -6.4 | -86.2 | 0.16 | 0.26 | pass |
| word-red.mp3 | red | 0.84 | -18.2 | -4.3 | -87.6 | 0.18 | 0.26 | pass |
| word-hen.mp3 | hen | 0.88 | -18.1 | -6.4 | -87.0 | 0.16 | 0.26 | pass |
| word-log.mp3 | log | 0.74 | -16.0 | -4.7 | -74.8 | 0.00 | 0.38 | pass |
| word-mat.mp3 | mat | 0.93 | -14.4 | -5.0 | -80.6 | 0.16 | 0.24 | pass |
| word-run.mp3 | run | 0.84 | -15.2 | -6.8 | -86.6 | 0.00 | 0.24 | pass |
| word-bag.mp3 | bag | 0.93 | -21.7 | -9.4 | -86.4 | 0.16 | 0.34 | pass |
| word-fan.mp3 | fan | 0.93 | -17.6 | -1.5 | -75.9 | 0.22 | 0.34 | pass |
| sound-a.mp3 | ah | 0.74 | -18.4 | -6.9 | -87.5 | 0.18 | 0.26 | pass |
| sound-b.mp3 | buh | 0.65 | -14.3 | -5.1 | -71.7 | 0.00 | 0.18 | pass |
| sound-c.mp3 | kuh | 0.84 | -18.9 | -9.1 | -70.3 | 0.16 | 0.26 | pass |
| sound-d.mp3 | duh | 0.88 | -16.6 | -5.5 | -77.2 | 0.18 | 0.24 | pass |
| sound-e.mp3 | eh | 0.70 | -12.3 | -6.0 | -65.1 | 0.18 | 0.22 | pass |
| sound-f.mp3 | fff | 0.93 | -21.7 | -8.0 | -55.9 | 0.26 | 0.08 | pass |
| sound-g.mp3 | guh | 0.84 | -11.1 | -4.7 | -74.8 | 0.18 | 0.26 | pass |
| sound-h.mp3 | huh | 0.74 | -10.2 | -1.9 | -63.3 | 0.18 | 0.40 | pass |
| sound-i.mp3 | ih | 0.74 | -14.9 | -7.3 | -63.6 | 0.18 | 0.28 | pass |
| sound-j.mp3 | juh | 0.74 | -12.7 | -3.8 | -77.6 | 0.08 | 0.24 | pass |
| sound-l.mp3 | lll | 0.88 | -20.8 | -5.3 | -70.1 | 0.16 | 0.22 | pass |
| sound-m.mp3 | mmm | 0.81 | -17.4 | -10.6 | -77.2 | 0.12 | 0.24 | pass |
| sound-n.mp3 | nnn | 0.93 | -23.1 | -15.1 | -79.1 | 0.16 | 0.26 | pass |
| sound-o.mp3 | oh | 0.70 | -15.5 | -5.7 | -78.9 | 0.00 | 0.22 | pass |
| sound-p.mp3 | puh | 0.86 | -17.6 | -7.6 | -120.0 | 0.08 | 0.04 | pass |
| sound-q.mp3 | kwuh | 0.93 | -11.9 | -1.0 | -58.2 | 0.20 | 0.26 | pass |
| sound-r.mp3 | rrr | 0.98 | -17.0 | -9.2 | -87.9 | 0.16 | 0.18 | pass |
| sound-s.mp3 | sss | 0.65 | -20.7 | -4.9 | -84.3 | 0.00 | 0.10 | pass |
| sound-t.mp3 | tuh | 0.79 | -12.4 | -5.3 | -85.9 | 0.16 | 0.28 | pass |
| sound-u.mp3 | uh | 0.60 | -15.7 | -4.8 | -83.2 | 0.00 | 0.24 | pass |
| sound-v.mp3 | vvv | 0.65 | -14.9 | -5.0 | -66.7 | 0.00 | 0.16 | pass |
| sound-w.mp3 | wuh | 0.78 | -17.2 | -10.3 | -77.7 | 0.14 | 0.24 | pass |
| sound-x.mp3 | ks | 0.84 | -17.0 | -5.1 | -87.6 | 0.16 | 0.28 | pass |
| sound-y.mp3 | yuh | 0.84 | -15.4 | -2.7 | -70.7 | 0.18 | 0.26 | pass |
| sound-z.mp3 | zzz | 0.84 | -12.7 | -3.6 | -55.4 | 0.04 | 0.02 | pass |
| sentence-i-see-a-cat.mp3 | I see a cat. | 1.07 | -14.5 | -3.2 | -63.0 | 0.00 | 0.20 | pass |
| sentence-the-dog-can-run.mp3 | The dog can run. | 1.30 | -19.2 | -5.5 | -86.7 | 0.04 | 0.28 | pass |
| sentence-the-sun-is-up.mp3 | The sun is up. | 1.21 | -16.4 | -6.0 | -79.9 | 0.08 | 0.42 | pass |
| sentence-a-pig-is-big.mp3 | A pig is big. | 1.25 | -15.7 | -3.1 | -84.3 | 0.16 | 0.34 | pass |
| great-job.mp3 | Great job! | 0.88 | -13.6 | -1.0 | -73.7 | 0.06 | 0.22 | pass |
| try-again.mp3 | Let's try that again! | 1.35 | -17.7 | -6.0 | -73.8 | 0.06 | 0.26 | pass |
| lets-say-together.mp3 | Let's say it together! | 1.35 | -15.0 | -2.3 | -72.7 | 0.02 | 0.30 | pass |
| well-done.mp3 | Well done! | 0.79 | -16.6 | -5.4 | -85.5 | 0.06 | 0.14 | pass |
| nice-work.mp3 | Nice work! | 0.84 | -18.2 | -6.0 | -66.0 | 0.00 | 0.14 | pass |
| your-turn.mp3 | Your turn! | 0.84 | -12.9 | -1.4 | -58.9 | 0.02 | 0.12 | pass |
| listen-carefully.mp3 | Listen carefully. | 1.30 | -18.6 | -6.0 | -54.4 | 0.00 | 0.16 | pass |
| ready.mp3 | Ready? | 0.65 | -16.6 | -4.4 | -75.9 | 0.00 | 0.24 | pass |
| all-done.mp3 | All done! | 0.74 | -11.7 | -2.7 | -62.0 | 0.02 | 0.08 | pass |
| keep-going.mp3 | Keep going! | 0.88 | -11.9 | -1.7 | -73.3 | 0.02 | 0.16 | pass |
| phrase-welcome-back.mp3 | Welcome back, |  |  |  |  |  |  | not generated yet |
| phrase-hi.mp3 | Hi, |  |  |  |  |  |  | not generated yet |
| edu-lesson-started-01.mp3 | Hey there! Welcome back. How are you doing today? | 2.93 | -14.6 | -3.4 | -76.1 | 0.08 | 0.26 | pass |
| edu-lesson-started-02.mp3 | Hi! I'm glad you're here. Let's do some reading together. | 3.34 | -16.5 | -5.5 | -72.1 | 0.06 | 0.24 | pass |
| edu-lesson-started-03.mp3 | Good to see you. Ready for some reading? | 2.18 | -14.8 | -2.2 | -76.7 | 0.06 | 0.30 | pass |
| edu-activity-started-01.mp3 | Let's start with this one. | 1.53 | -20.5 | -5.0 | -79.6 | 0.02 | 0.28 | pass |
| edu-activity-started-02.mp3 | Take a look at this one. | 1.49 | -14.9 | -3.6 | -65.8 | 0.06 | 0.28 | pass |
| edu-activity-started-03.mp3 | We'll try this together. | 1.44 | -17.6 | -2.6 | -86.2 | 0.10 | 0.28 | pass |
| edu-skill-transition-letter-01.mp3 | Let's start with this letter. | 1.53 | -14.7 | -1.8 | -56.7 | 0.00 | 0.22 | pass |
| edu-skill-transition-letter-02.mp3 | Take a look at this letter. | 1.49 | -15.5 | -4.2 | -60.5 | 0.08 | 0.20 | pass |
| edu-skill-transition-letter-03.mp3 | Let's read this letter together. | 1.95 | -16.1 | -4.6 | -68.2 | 0.02 | 0.30 | pass |
| edu-skill-transition-number-01.mp3 | Now let's read a number. | 1.39 | -16.6 | -3.5 | -86.4 | 0.00 | 0.26 | pass |
| edu-skill-transition-number-02.mp3 | Ready for a number? | 1.02 | -20.6 | -12.2 | -68.7 | 0.04 | 0.16 | pass |
| edu-skill-transition-number-03.mp3 | Let's take a look at this number. | 1.58 | -17.6 | -4.2 | -64.8 | 0.04 | 0.30 | pass |
| edu-skill-transition-sound-01.mp3 | Now let's try the sound this letter makes. | 2.14 | -17.4 | -4.7 | -65.7 | 0.04 | 0.22 | pass |
| edu-skill-transition-sound-02.mp3 | Let's listen to the sound. | 1.44 | -14.7 | -2.6 | -82.6 | 0.02 | 0.26 | pass |
| edu-skill-transition-sound-03.mp3 | Now we'll practice the letter sound. | 1.95 | -17.2 | -4.3 | -63.3 | 0.00 | 0.28 | pass |
| edu-skill-transition-blend-01.mp3 | Great. Now let's put those sounds together. | 2.60 | -14.7 | -3.1 | -69.5 | 0.02 | 0.26 | pass |
| edu-skill-transition-blend-02.mp3 | Let's blend these sounds. | 1.53 | -16.8 | -5.2 | -85.4 | 0.02 | 0.40 | pass |
| edu-skill-transition-blend-03.mp3 | Now we'll join the sounds together. | 1.95 | -15.1 | -3.4 | -87.2 | 0.00 | 0.28 | pass |
| edu-skill-transition-word-01.mp3 | Now let's try a whole word. | 1.58 | -18.0 | -6.6 | -62.1 | 0.02 | 0.32 | pass |
| edu-skill-transition-word-02.mp3 | Ready for a word? | 1.07 | -19.8 | -8.0 | -83.5 | 0.04 | 0.28 | pass |
| edu-skill-transition-word-03.mp3 | Let's read a word now. | 1.25 | -17.4 | -5.6 | -78.5 | 0.02 | 0.22 | pass |
| edu-skill-transition-sentence-01.mp3 | Nice. Let's read a whole sentence now. | 2.18 | -16.6 | -4.6 | -81.9 | 0.00 | 0.30 | pass |
| edu-skill-transition-sentence-02.mp3 | Ready for a sentence? | 1.30 | -17.8 | -4.1 | -78.3 | 0.04 | 0.26 | pass |
| edu-skill-transition-sentence-03.mp3 | Now let's read the whole sentence. | 1.86 | -15.8 | -3.7 | -61.9 | 0.04 | 0.24 | pass |
| edu-instruction-01.mp3 | Listen carefully. | 1.21 | -15.7 | -5.4 | -52.8 | 0.02 | 0.20 | pass |
| edu-instruction-02.mp3 | Listen first, then it's your turn. | 1.86 | -16.5 | -5.5 | -82.7 | 0.02 | 0.24 | pass |
| edu-instruction-03.mp3 | Take a look, and listen to this one. | 2.28 | -15.7 | -5.2 | -78.4 | 0.08 | 0.24 | pass |
| edu-first-success-01.mp3 | Yes! That's it. | 1.07 | -18.3 | -4.3 | -62.2 | 0.00 | 0.18 | pass |
| edu-first-success-02.mp3 | You got it. | 0.84 | -15.2 | -4.9 | -87.5 | 0.02 | 0.32 | pass |
| edu-first-success-03.mp3 | Nice reading. | 1.11 | -14.8 | -4.9 | -76.1 | 0.00 | 0.24 | pass |
| edu-success-01.mp3 | Exactly. | 0.88 | -17.9 | -2.4 | -69.1 | 0.02 | 0.22 | pass |
| edu-success-02.mp3 | Good. | 0.84 | -14.4 | -4.0 | -80.2 | 0.16 | 0.52 | pass |
| edu-success-03.mp3 | That's it. | 1.02 | -17.4 | -1.9 | -74.1 | 0.10 | 0.38 | pass |
| edu-streak-01.mp3 | You're getting the hang of this. | 1.67 | -14.9 | -2.1 | -77.3 | 0.04 | 0.26 | pass |
| edu-streak-02.mp3 | That was quick. | 0.98 | -16.3 | -4.7 | -74.7 | 0.02 | 0.40 | pass |
| edu-streak-03.mp3 | You're doing really well with these. | 2.00 | -15.0 | -3.5 | -77.4 | 0.02 | 0.34 | pass |
| edu-first-error-01.mp3 | Almost. Let's try that once more. | 2.04 | -16.4 | -5.3 | -66.9 | 0.00 | 0.24 | pass |
| edu-first-error-02.mp3 | You're close. Listen carefully. | 1.72 | -16.7 | -5.8 | -73.9 | 0.08 | 0.30 | pass |
| edu-first-error-03.mp3 | Nearly there. Give it one more try. | 2.14 | -14.1 | -1.7 | -59.0 | 0.00 | 0.12 | pass |
| edu-repeated-error-01.mp3 | That one's a little tricky. I'll help you. | 2.28 | -15.9 | -4.2 | -79.2 | 0.02 | 0.24 | pass |
| edu-repeated-error-02.mp3 | No problem. Let's do it together. | 2.00 | -16.6 | -5.2 | -52.7 | 0.00 | 0.18 | pass |
| edu-repeated-error-03.mp3 | Listen to me first. | 1.44 | -17.7 | -6.4 | -64.3 | 0.16 | 0.36 | pass |
| edu-hint-01.mp3 | Here's a little hint. | 1.25 | -13.1 | -2.1 | -86.7 | 0.08 | 0.34 | pass |
| edu-hint-02.mp3 | Look closely at the first sound. | 2.00 | -15.4 | -4.2 | -65.6 | 0.02 | 0.26 | pass |
| edu-hint-03.mp3 | Let's break it into smaller parts. | 2.28 | -17.8 | -3.4 | -63.6 | 0.00 | 0.24 | pass |
| edu-demonstration-01.mp3 | Here's how it sounds. | 1.35 | -14.7 | -3.0 | -83.2 | 0.08 | 0.26 | pass |
| edu-demonstration-02.mp3 | Listen to this. | 1.02 | -14.7 | -2.8 | -70.8 | 0.02 | 0.22 | pass |
| edu-demonstration-03.mp3 | I'll say it first. | 1.11 | -22.0 | -9.0 | -86.1 | 0.06 | 0.22 | pass |
| edu-demonstration-writing-01.mp3 | Watch me trace it first. | 1.44 | -20.9 | -5.8 | -54.4 | 0.04 | 0.24 | not generated yet |
| edu-recovery-01.mp3 | There you go. Much better. | 1.44 | -14.7 | -4.3 | -75.4 | 0.10 | 0.28 | pass |
| edu-recovery-02.mp3 | Yes! You figured it out. | 1.53 | -16.1 | -2.7 | -66.0 | 0.00 | 0.26 | pass |
| edu-recovery-03.mp3 | That's the one. | 1.07 | -20.6 | -8.5 | -66.2 | 0.18 | 0.24 | pass |
| edu-come-back-later-01.mp3 | Good trying! We'll come back to this one later. |  |  |  |  |  |  | not generated yet |
| edu-technical-retry-01.mp3 | I didn't catch that. Let's try once more. | 2.18 | -18.4 | -0.3 | -66.4 | 0.02 | 0.28 | pass |
| edu-technical-retry-02.mp3 | Let's try that again. | 1.35 | -16.2 | -4.8 | -65.0 | 0.00 | 0.18 | pass |
| edu-technical-retry-03.mp3 | I couldn't hear that clearly. | 1.67 | -13.9 | -1.8 | -60.8 | 0.16 | 0.30 | pass |
| edu-milestone-01.mp3 | Look how far you've come. | 1.30 | -15.2 | -4.4 | -51.3 | 0.02 | 0.12 | pass |
| edu-milestone-02.mp3 | That's a big step forward. | 1.44 | -18.3 | -5.5 | -77.6 | 0.10 | 0.24 | pass |
| edu-milestone-03.mp3 | You finished a whole reading stage. | 2.04 | -14.5 | -4.4 | -52.1 | 0.04 | 0.24 | pass |
| edu-lesson-completed-01.mp3 | Nice work today. You finished the lesson. | 2.09 | -17.3 | -6.0 | -64.3 | 0.00 | 0.28 | pass |
| edu-lesson-completed-02.mp3 | You did it. That's the lesson complete. | 2.00 | -16.8 | -3.5 | -65.8 | 0.06 | 0.34 | pass |
| edu-lesson-completed-03.mp3 | Well done. We got through the whole lesson. | 2.23 | -14.7 | -2.2 | -66.2 | 0.06 | 0.20 | pass |
| math-number-0.mp3 | zero | 0.79 | -23.9 | -11.2 | -87.2 | 0.02 | 0.32 | pass |
| math-number-1.mp3 | one | 0.56 | -21.1 | -10.6 | -87.3 | 0.00 | 0.26 | pass |
| math-number-2.mp3 | two | 0.88 | -15.1 | -5.1 | -88.2 | 0.18 | 0.40 | pass |
| math-number-3.mp3 | three | 0.88 | -12.9 | -6.3 | -85.6 | 0.16 | 0.28 | pass |
| math-number-4.mp3 | four | 0.70 | -12.7 | -3.0 | -82.8 | 0.06 | 0.34 | pass |
| math-number-5.mp3 | five | 0.74 | -18.2 | -4.0 | -81.9 | 0.10 | 0.26 | pass |
| math-number-6.mp3 | six | 0.70 | -20.8 | -6.0 | -63.9 | 0.00 | 0.24 | pass |
| math-number-7.mp3 | seven | 0.98 | -20.8 | -4.2 | -87.7 | 0.14 | 0.26 | pass |
| math-number-8.mp3 | eight | 0.84 | -16.2 | -1.1 | -71.4 | 0.06 | 0.28 | pass |
| math-number-9.mp3 | nine | 0.79 | -16.0 | -6.4 | -85.9 | 0.00 | 0.16 | pass |
| math-number-10.mp3 | ten | 0.88 | -17.0 | -4.6 | -79.5 | 0.16 | 0.26 | pass |
| math-number-11.mp3 | eleven | 0.93 | -17.7 | -6.5 | -73.5 | 0.18 | 0.24 | pass |
| math-number-12.mp3 | twelve | 0.93 | -17.0 | -4.5 | -71.3 | 0.06 | 0.32 | pass |
| math-number-13.mp3 | thirteen | 0.88 | -18.8 | -3.9 | -81.0 | 0.08 | 0.26 | pass |
| math-number-14.mp3 | fourteen | 1.07 | -16.5 | -8.0 | -81.9 | 0.14 | 0.22 | pass |
| math-number-15.mp3 | fifteen | 0.98 | -13.9 | -4.8 | -72.4 | 0.08 | 0.20 | pass |
| math-number-16.mp3 | sixteen | 1.02 | -16.8 | -3.7 | -77.6 | 0.00 | 0.26 | pass |
| math-number-17.mp3 | seventeen | 0.88 | -18.6 | -5.1 | -87.0 | 0.00 | 0.28 | pass |
| math-number-18.mp3 | eighteen | 1.02 | -18.8 | -4.8 | -59.9 | 0.16 | 0.24 | pass |
| math-number-19.mp3 | nineteen | 1.02 | -16.0 | -5.9 | -87.7 | 0.14 | 0.40 | pass |
| math-number-20.mp3 | twenty | 0.98 | -15.6 | -3.5 | -79.2 | 0.06 | 0.18 | pass |
