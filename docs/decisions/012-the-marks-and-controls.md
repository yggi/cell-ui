# 012 · The marks and controls: tier 2 of the ui layer, one state word, one choice's callback

**Date:** 2026-12-18 · **Status:** proposed (the owner, 2026-12-18: lift cell-universe's staged layer tier by tier, "go, tier by tier") · Builds on [009](009-the-ui-layer.md)

## Context

cell-universe's decision 107 gathered the marks every view drew its own, and the controls around them, into its staged `src/ui/`, and left three follow-ups before they lift. Older components kept their own state words, a choice's callback had three names, and a few words were not props.
Its decisions 089 and 092 gave a sheet a chromatic hairline, the twelve pitch classes' hues on a line two pixels thin, and decision 011 here made the hub's pitch-colour v1 the one pitch colouring.

## Decision

1. **Tier 2 lifts as it stood**: `Chip`, `Count`, `Dot`, `Meter`, `Section`, `Segmented`, `PlayButton`, `Pill`, `Spinner`, `Slider`, `NumberField`, `Field`, `KeepButton`, `KeyList`, `Popover`, `Choice`, `Tabs`, `TabList`, `Table`, `Sheet`, `Fold`, `Expand`, `Card`, `Act`, `Head`, `Facts`, `Delta`, `Steps`, `Fit`, and `Hairline`, which `Pill` and `Sheet` draw.
2. **One state word, `Tone`** (`off`, `on`, `ok`, `live`, `look`, `warn`): `Pill` takes it in place of its own (`quiet` is `off`, `normal` is `on`, and `ok` is new), and `Meter` takes its `look` and `warn`. `Sheet`'s `live` says what a sheet is doing (at rest, live, recording), not how it stands, so it keeps its words.
3. **One choice, one callback**: a control choosing one of a few has a bindable `value` and says `onchange`. That is `Segmented`, `Choice` (whose `onchange` is new), `Tabs` and `TabList` (whose `onselect` is renamed). A `Table`'s chosen row stays `selected` with `onselect`, since choosing a row of a list is not setting a value.
4. **Every word a prop**: `Steps`' Again is `again`; the rest already were.
5. **The hairline's spectrum is a token**, `--cell-ui-spectrum`: the hub's pitch-colour v1 hues for C to C at one tone, as a gradient. `tools/ui.test.ts` holds it to `dsp/pitch-colour.ts`, so the two cannot drift.
6. **The shapes the components take are types in `src/ui/types.ts`** (`ChoiceOption`, `DeltaRow`, `Fact`, `SegmentedOption`, `Step`, `Tab`, `TableColumn`), exported by the layer's index, so an app imports them without reaching into a component.

## Why

- A state word that means one thing in every mark lets an app say how a thing stands once.
- A value with `onchange` is how a form control speaks, so a choice binds and listens as an input does.
- The hairline's hues being pitch-colour v1's, and tested so, keeps the family to one pitch colouring, as the owner asked.

## Consequences

- cell-universe moves these imports to `@yggi/cell-ui/ui` at the tag that ships them, renaming `Pill`'s `quiet` and `normal` and the tabs' `onselect`, and deletes its staged copies.
- The demo shows every mark in both themes.
- Tier 3 (the tree, notices, dialogs, palette, tag editor, facets, chooser, splitter, waveicon) is next.
