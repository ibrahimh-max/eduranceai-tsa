# Local fix (built-in: Chromium decode, JS processing, MP3 encode)

Trim to 0.1 s before and 0.2 s after the words, speech levelled to -17 dBFS
(peak at most -1 dBFS), background between words lowered by 12 dB.
Shipped clips that failed the measured checks and pass after the fix were replaced.

| File | Before | After | Level, length | On the regeneration list | Action |
| --- | --- | --- | --- | --- | --- |
| letter-e.mp3 | noise floor -49.9 dBFS | pass | -17.6 dBFS, 0.55 s |  | REPLACED with the fixed copy |
| number-8.mp3 | trailing silence 0.72 s | pass | -17.0 dBFS, 0.65 s |  | REPLACED with the fixed copy |
| sound-m.mp3 | too loud (-9.9 dBFS) | pass | -17.4 dBFS, 0.81 s |  | REPLACED with the fixed copy |
| sound-p.mp3 | noise floor -46.5 dBFS | pass | -17.6 dBFS, 0.86 s |  | REPLACED with the fixed copy |
| sound-w.mp3 | too loud (-8.7 dBFS) | pass | -17.2 dBFS, 0.78 s |  | REPLACED with the fixed copy |
| letter-h.mp3 | pass | pass | -17.6 dBFS, 0.81 s | yes | kept the original (fixed copy for the audition page) |
| letter-k.mp3 | pass | pass | -17.4 dBFS, 0.60 s | yes | kept the original (fixed copy for the audition page) |
| letter-o.mp3 | pass | pass | -17.5 dBFS, 0.76 s | yes | kept the original (fixed copy for the audition page) |
| letter-p.mp3 | pass | pass | -17.9 dBFS, 0.55 s | yes | kept the original (fixed copy for the audition page) |
| letter-y.mp3 | pass | pass | -17.4 dBFS, 0.57 s | yes | kept the original (fixed copy for the audition page) |
| letter-v.mp3 | pass | pass | -17.4 dBFS, 1.04 s | yes | kept the original (fixed copy for the audition page) |
| letter-w.mp3 | pass | pass | -17.4 dBFS, 0.81 s | yes | kept the original (fixed copy for the audition page) |
| letter-x.mp3 | pass | pass | -18.2 dBFS, 0.63 s | yes | kept the original (fixed copy for the audition page) |
| number-4.mp3 | pass | pass | -17.7 dBFS, 0.71 s | yes | kept the original (fixed copy for the audition page) |
| math-number-4.mp3 | pass | pass | -17.2 dBFS, 0.65 s | yes | kept the original (fixed copy for the audition page) |
| number-5.mp3 | pass | pass | -17.7 dBFS, 0.73 s | yes | kept the original (fixed copy for the audition page) |
| math-number-5.mp3 | pass | pass | -17.4 dBFS, 0.65 s | yes | kept the original (fixed copy for the audition page) |
| math-number-10.mp3 | pass | pass | -17.4 dBFS, 0.73 s | yes | kept the original (fixed copy for the audition page) |
| math-number-13.mp3 | pass | pass | -17.6 dBFS, 0.99 s | yes | kept the original (fixed copy for the audition page) |
