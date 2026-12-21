// @yggi/cell-ui/web: what the browser hands the views (taps, the one frame loop, canvas sizing and tokens, the
// renderer that draws on any 2D context), with no Svelte.
export { fitCanvas, onThemeChange, resolveTokens, type Fitted } from './canvas';
export { Supplier, type Supply, type SpectrumSupply, type TraceSupply, type TraceReading } from './supply';
export { BUDGET, Ladder, RUNGS, ladder, onFrames, onScreen, timed } from './frames';
export { CATCH_UP, DRAWN, Renderer, rgbOfCss, toneTable, type Ctx, type DrawArgs, type Geometry, type Source, type Take, type TakePeaks } from './render';
export { HELD, MicDenied, analyserTap, bufferTap, functionTap, inputDevices, micTap, type InputDevice, type Mic, type Tap } from './tap';
export { EDIT_TOKENS, LOOKS, TOKENS, lookOf, resolveColour, resolveMarks, type Look, type Token } from './tokens';
export { Analysis, Requester, analysis, type Channel, type FromAnalysis, type OnSpectrogram, type ToAnalysis } from './worker';
export { drawMeter, fitContext, tonesOf, zoneStops, type Tones } from './meter';
