# Notes

## Measurements, 2026-12-26

MacBook Pro on AC power, headless installed Chrome, 1440 x 900 at pixel ratio 2, F-LARGE (10,000 nodes, 20,000
connections) at zoom 0.4, about 680 nodes and 1,800 wires in view. 800 frames of a pan that
stays inside the graph, alternating builds, unminified. Main-thread time per frame, median:

| Build | Main thread, ms | JavaScript, ms | Runs |
| --- | --- | --- | --- |
| Before | 12.75 | 10.66 | 3 |
| Direct connected-port lookup | 10.94 | 8.89 | 3 |
| Direct connected-port lookup, second session | 10.94 | 8.81 | 4 |
| and no empty second save | 10.39 | 8.52 | 4 |
| and no wire end dots | 9.15 | 7.45 | 4 |

The committed code against the start, in a session of its own (4 runs each): 13.20 to 9.60 ms
on the main thread (27% less), 11.03 to 7.85 ms of JavaScript (29% less). Two copies of one
build differed by about 1%.

These are times per frame, not frame rates; the scale sweep has not been repeated yet.
