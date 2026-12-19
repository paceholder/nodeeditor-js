## ADDED Requirements

### Requirement: Nearby ports answer while a wire is dragged
While a connection is drawn, the view SHALL check the ports near the pointer against the local connection rules and SHALL show the result on them. The check SHALL:
- cover only ports within 80 screen pixels of the pointer, and at most the nearest 32 of them;
- reuse a port's result for the rest of the gesture.

The ports SHALL show the result as follows:
- ports that fail are faded;
- the nearest passing port grows with closeness within 40 screen pixels, up to 1.8 times its size;
- the wire's loose end turns from pointing back at the source towards that port's own direction by the same closeness, so the wire does not jump when its end reaches the port.

The backend SHALL be asked only about the port under the pointer. While its answer is pending, the callout at that port SHALL say it is being checked. Nothing SHALL be drawn for ports where ports are hidden by the detail level.

#### Scenario: Bounded work
- **WHEN** a wire is dragged across a graph of 10,000 nodes
- **THEN** each pointer move checks at most 32 ports, and a port checked once in the gesture is not checked again

#### Scenario: Passing and failing ports
- **WHEN** the pointer is 20 pixels from a compatible port and 50 pixels from an incompatible one
- **THEN** the compatible port is drawn larger than its size, the wire's loose end has turned part way towards that port's direction, and the incompatible one is faded

#### Scenario: Pending backend answer
- **WHEN** the pointer is over a port whose backend answer has not arrived
- **THEN** a callout at the port says "Checking…"

### Requirement: The port under a dragged wire carries one answer
The port a dragged wire's end is on SHALL answer with its growth, and, when it rejects the wire, with an outline in the error colour; anything more is said in the callout. It SHALL show no badge, icon, halo or ring, and no point at the wire's loose end.

#### Scenario: Wire on an accepting port
- **WHEN** the end of a dragged wire is on a port the rules accept
- **THEN** that port is grown, with nothing around it, no callout and no point at the wire's end

### Requirement: A port's pointer target is 24 pixels across
A press, hover or drop SHALL find a port within 12 screen pixels of its anchor when its geometry chooses no other capture radius, unless a node drawn above the port's node covers the anchor.

#### Scenario: Near miss
- **WHEN** the user presses 10 screen pixels from a port's anchor on empty canvas
- **THEN** the press starts a connection from that port

#### Scenario: Beyond the target
- **WHEN** the user presses 13 screen pixels from the anchor on empty canvas
- **THEN** no connection starts

## MODIFIED Requirements

### Requirement: Release without a chooser
Without a chooser the view SHALL never pick among policy alternatives. Releasing on a target that requires a choice SHALL commit nothing, and the target SHALL show a choice-required cue that is not color alone. A target the policy accepts directly SHALL be connected as before.

#### Scenario: No chooser and a policy choice
- **WHEN** no chooser is installed and the user releases on a port whose policy returns alternatives
- **THEN** nothing is committed, and before release the target showed a choice-required cue that is not color alone

#### Scenario: No chooser and a direct accept
- **WHEN** no chooser is installed and the user releases on a port the policy accepts directly
- **THEN** one connect command is submitted for that port pair, as before

#### Scenario: Choice required not color-only
- **WHEN** a connection target requires a choice during a gesture
- **THEN** the target's callout says that there are several ways to connect, in words distinct from the compatible, incompatible and pending answers

### Requirement: A grab point like a port on a wire that can be pulled off
While the grab cue of a connection is shown, the view SHALL draw one solid point in a port's shape and colours on the wire nearest the pointer, never smaller than the wire is wide, and SHALL fade the wire from there up to the edge of the port of the end that would come loose. The point SHALL be drawn solid whatever the wire's line style is, and it SHALL go away with the cue when the gesture ends or the pointer leaves.

#### Scenario: Point follows the pointer
- **WHEN** the pointer moves along a connection inside a grab zone
- **THEN** the point stays on the wire nearest the pointer, the wire is solid up to it and faded between it and the port, right up to the port's edge and over a selected wire's outline, with the port itself not dimmed

#### Scenario: Taken from a distance
- **WHEN** the pointer is 9 CSS pixels from a connection inside a grab zone
- **THEN** the cue is shown, and a drag from there pulls that end off

#### Scenario: Cue gone
- **WHEN** the gesture starts or the pointer leaves the zone
- **THEN** the point is gone with the rest of the cue
