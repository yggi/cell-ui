<script lang="ts">
  // Each widget gets a section here as it lands, drawn on the test signals of dsp/signals.ts (yggi/cell-ui#5).
  const coming = ['Scope', 'Waveform', 'LevelMeter', 'Spectrum', 'Waterfall', 'Spectrograph', 'Harmonograph', 'Lissajous', 'Scalogram'];
</script>

<main>
  <h1>cell-ui</h1>
  <p>The family's shared views. None has landed yet; the roadmap is <a href="https://github.com/yggi/cell-ui/issues/15">#15</a>.</p>
  <ul>
    {#each coming as name (name)}
      <li>{name}</li>
    {/each}
  </ul>
</main>

<style>
  :global(body) {
    margin: 0;
    background: #0a0b0d;
    color: #e6e2d6;
    font:
      14px/1.5 system-ui,
      sans-serif;
  }
  main {
    padding: 24px;
  }
  a {
    color: #ffb224;
  }
</style>
