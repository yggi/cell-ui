// @yggi/cell-ui/dsp: the pure maths every view reads (decision 002's readings and projections), no host types.
export {
  INNER,
  UNITS,
  convert,
  fraction,
  niceStep,
  place,
  project,
  ticksOf,
  unproject,
  unwrapped,
  valueAt,
  type Axis,
  type Box,
  type Dim,
  type Placed,
  type Projection,
  type Tick,
  type Unit,
  type UnitContext,
} from './axis';
export {
  PRESETS,
  READINGS,
  check,
  harmonographSpec,
  levelMeterSpec,
  lissajousSpec,
  spectrographSpec,
  spectrumSpec,
  waterfallSpec,
  refusal,
  scopeSpec,
  rollSpec,
  tunerSpec,
  waveformSpec,
  type Frame,
  type HarmonographOptions,
  type Layer,
  type LevelMeterOptions,
  type LissajousOptions,
  type Mark,
  type Memory,
  type PlotSpec,
  type ReadingKind,
  type RollMarks,
  type RollOptions,
  type ScopeOptions,
  type Shape,
  type SpectrographOptions,
  type SpectrumOptions,
  type WaterfallOptions,
  type WaveformOptions,
} from './plot';
export {
  EDGE,
  SHAPE_MIN,
  beyond,
  dotIn,
  evenRows,
  laneRows,
  markPoints,
  noteRect,
  rollAt,
  rollLayout,
  rowsOfKeys,
  timeAt,
  type MarkShape,
  type Rect,
  type RollDirection,
  type RollLayout,
  type RowPlace,
} from './roll';
export { applyStep, cellAt, dragStep, pressStep, releaseStep, slideStep, stepKey, toggleStep, type StepCell, type StepCursor, type StepDrag, type StepEdit } from './steps';
export { LogAxis, bandCentres, dbBandsInto, logBands, logBandsInto, type BandOptions, type DbSpectrum } from './bands';
export { Spectra, autocorrelation, fft, hann, isPowerOfTwo, spectrumOf, type Spectrum } from './fft';
export { Ballistics, CLIP, amplitudeOf, dbOf, levelOf, rms, type BallisticsOptions, type Level, type Metered } from './level';
export { findPeaks, peakColumns, peakPyramid, type Peak, type PeakOptions, type PeakPyramid } from './peaks';
export {
  PITCH_LIGHT,
  PITCH_RING,
  groupHex,
  hslRgb,
  maxChroma,
  midiOf,
  oklchLinear,
  oklchRgb,
  pitchColour,
  pitchHex,
  pitchHue,
  pitchLight,
  pitchTable,
  type PitchColour,
} from './pitch-colour';
export { estimateAdaptive, estimatePitch, frameFor, mpm, yin, type Adaptive, type AdaptiveOptions, type PitchEstimate, type PitchEstimator, type PitchOptions } from './pitch';
export { MAGMA, oklab, rampTable, rgbOf, srgb } from './ramp';
export { harmonic, noise, sine, sum, sweep, uniform, type SineOptions } from './signals';
export { triggerAt, type TriggerOptions } from './trigger';
export { ScalogramJob, gridJob, gridShape, pyramidLevelOf, scalogramOf, scalogramShape, type GridOptions, type ScalogramOptions } from './cwt';
export { SpectrogramJob, foldOctaves, levelByte, spectrogramOf, spectrogramShape, type Spectrogram, type SpectrogramOptions, type SpectrogramShape } from './spectrogram';
export { STEP, edgeMoved, keyStep, markerMoved, markerPlaced, markerRemoved, pixelOf, stepped, valueAtPixel } from './edit';
export { FORKS_CATCH_UP, FRAME, Forks, QUIET, drift, forkAbove, justRatio, qOf, type ForkOptions, type JustRatio } from './forks';
export { CUT, FULL, MEMORY_SIDE, Phosphor, phosphorTable } from './phosphor';
export * from './notes';
export * from './tuning';
export { FLOOR, ZONES, ageOfX, ageWord, dbAt, dbSaid, dbWord, heightOf, reach, ticksIn, xOfAge } from './levels';
