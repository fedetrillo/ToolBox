# Changelog

## Unreleased

- **LUNA Builder SDK 3.1.3:** `vendor/luna.global.js` is now the 3.1.3 build (was 3.1.2). The manifest drops the unused `engines` field.

## 1.1.0 — 2026-11-30

- **New icon,** clearer about what the Add On does.
- **Solid colours:** the accent colour is now one flat colour, without gradients.
- When LUNA closes the window or quits, the Add On now closes its connection to LUNA and stops, instead of staying behind.
- **Memory:** closing the window now unloads the Add On, so LUNA gets its memory back; it opens fresh next time.
- The guide's buttons no longer spill out of their box in some languages.

## 1.0.1 — 2026-11-26

- **Fixed on Windows:** LUNA on Windows counts the title bar and frame in the window size, so the bar was cut at the bottom and right. Toolbox now asks for that much more room on Windows.
- **Report copy:** Alt-click on the version now always says in the status bar that the report was copied. Where the system clipboard is blocked (seen on some Windows set-ups) it uses a fallback, and if that fails too it shows the report selected so you can copy it by hand.

## 1.0.0 — 2026-11-25

- First release: a floating bar with a button for every installed Add On, from any maker; one
  click opens it.
- Folders like sub-bars (MIDI, Recording, Editing, Mixing…), proposed from each Add On's category:
  rename them, make new ones, drag Add Ons between them; a folder unfolds its Add Ons beside it.
- Choose which ones and their order, horizontal or vertical, three sizes, names on or off; the
  window fits itself to the buttons.
- The Toolbox icon folds the bar away, leaving just the icon, and brings it back.
- Each Add On's own icon once LUNA may read the Add Ons folder; initials until then.
- A second click on an Add On closes its window.
- A short getting-started guide in the language you choose first; the Guide button brings it back.
- Dark and grey themes, seven colours, 7 languages, Alt-click the version for a support report.
