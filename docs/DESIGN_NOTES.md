# Design Notes

Owner-stated design conventions. Notes here describe intent going forward —
adding a note does NOT imply restyling existing screens.

## Orange usage rule (2026-08-03)

Brand orange in code today: `#FF9500` (e.g. the Putt mode pill, the PUTT
history badge).

ORANGE USAGE RULE — one brand orange, two treatments:

- SOLID (filled) orange → primary tappable actions: Record, Save, Record
  Again, future CTAs (Upgrade, Continue).
- OUTLINED or tinted orange → active states, selection, badges, filters, and
  brand accents: active filter chips, PUTT badge, section headers.
- EXCEPTION: the active segment inside a segmented control (View/Speed/Type)
  may render solid orange — the containing control makes it read as selection
  state, per the standard iOS idiom.
- Never use solid orange for a non-actionable element outside that exception.
  If it doesn't perform a primary action when tapped and isn't an active
  segment, it should not be filled.
