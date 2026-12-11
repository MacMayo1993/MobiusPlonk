# Recovering a saved cabinet

The 72-peg update reused the board ID from the 58-peg release. The saved peg IDs
still loaded, but their positions and mirrored partners changed.

- Saves whose original version identifies a 58-peg board open on that board.
- Mint and Contract may use different layouts. Changing between them reloads
  the cabinet when necessary. A fresh Contract inherits the layout of its Mint
  board, and a new profile still begins on the standard 72-peg board.
- Manual recovery for saves already re-saved on the wrong layout is temporarily
  unavailable from the title screen. Existing saves and backups are preserved.

## How manual recovery works in builds that include it

- The Mint and the Contract can be recovered separately.
  Recovery keeps each peg ID and checks paired pieces, including Workshop Undo.
  If both layouts fit, only the player can choose the one intended. If neither
  fits, the tool does not relocate or remove any pieces.
- Before applying a selection, the app stores an exact local backup of both
  saves. If the backup fails or either save changed after preview, no game
  save is replaced. Preview and cancel don't write to either save.

The tool cannot restore placements already bought over or removed in an older
build. A backup made by this tool stores the state as it was before selection,
not a historical copy of the original play session.
