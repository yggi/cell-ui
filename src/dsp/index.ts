// @yggi/cell-ui/dsp: the pure maths every view reads (decision 002's readings and projections), no host types.
export { LogAxis, bandCentres, logBands, logBandsInto, type BandOptions } from './bands';
export { Spectra, autocorrelation, fft, hann, isPowerOfTwo, spectrumOf, type Spectrum } from './fft';
export { Ballistics, CLIP, amplitudeOf, dbOf, levelOf, rms, type BallisticsOptions, type Level, type Metered } from './level';
export { findPeaks, peakColumns, peakPyramid, type Peak, type PeakOptions, type PeakPyramid } from './peaks';
export { PITCH_HUES, hslRgb, midiOf, pitchColour, pitchHex, pitchHue, pitchTable, pitchTone, type PitchColour } from './pitch-colour';
export { estimateAdaptive, estimatePitch, frameFor, mpm, yin, type Adaptive, type AdaptiveOptions, type PitchEstimate, type PitchEstimator, type PitchOptions } from './pitch';
export { MAGMA, oklab, rampTable, rgbOf, srgb } from './ramp';
export { harmonic, noise, sine, sum, sweep, uniform, type SineOptions } from './signals';
export { triggerAt, type TriggerOptions } from './trigger';
