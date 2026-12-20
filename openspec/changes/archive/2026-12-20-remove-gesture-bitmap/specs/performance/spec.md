# Spec Delta

## MODIFIED Requirements

### Requirement: Overview navigation target
With the whole of F-LARGE on screen (fit-all at a 1440×900 CSS-pixel viewport, every node and connection visible), zoom and pan, measured at device pixel ratios 1 and 2, SHALL have a frame interval of at most 33.3 ms at p95, and picking SHALL stay within the budget from the query and update budgets rule. This is a labeled target: the baseline reports whether it is met, and a miss does not fail the build.

#### Scenario: Zoom sweep at fit-all
- **WHEN** the view zooms in and out around fit-all in F-LARGE for 10 seconds
- **THEN** the report lists the p95 frame interval and visible counts at both device pixel ratios, marked met when p95 is at most 33.3 ms

#### Scenario: Exact frames are measured
- **WHEN** the overview workload runs
- **THEN** every measured frame is a full repaint of the scene
