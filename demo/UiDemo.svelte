<script lang="ts">
  // The ui layer (decision 009): the bare controls as `controls.css` draws them, the glyphs, and the six arrangements
  // of the layout set, in the dark defaults or the light ones (`cell-ui-light`).
  import '../src/ui/controls.css';
  import '../src/ui/layout.css';
  import { Bar, GLYPHS, Glyph, Grid, Pane, Row, Split, Stack, type GlyphName } from '../src/ui';

  let light = $state(false);
  let pick = $state('list');
  let level = $state(40);
</script>

<section class="cell-ui sheet" class:cell-ui-light={light}>
  <Bar>
    <h2>The ui layer: controls and the layout set</h2>
    {#snippet end()}
      <label><input type="checkbox" bind:checked={light} /> Light</label>
    {/snippet}
  </Bar>

  <Stack gap={4}>
    <Row>
      <button>Button</button>
      <button class="primary">Primary</button>
      <button class="ghost">Ghost</button>
      <button class="danger">Delete</button>
      <button disabled>Disabled</button>
      <button aria-busy="true">Saving</button>
      <button aria-pressed="true">Pressed</button>
    </Row>
    <Row>
      <input placeholder="A field" />
      <input type="search" placeholder="Search" />
      <input type="number" value="120" />
      <select><option>A select</option><option>Another</option></select>
      <label><input type="checkbox" checked /> A box</label>
      <label><input type="radio" checked /> A dot</label>
      <input type="range" min="0" max="100" bind:value={level} />
    </Row>
    <Row>
      <div class="seg" role="group" aria-label="View">
        {#each ['list', 'tiles', 'atlas'] as v (v)}
          <button aria-pressed={pick === v} onclick={() => (pick = v)}>{v}</button>
        {/each}
      </div>
      <span class="cell-ui-chip">a tag</span>
      <button class="cell-ui-chip" aria-pressed="true">a filter</button>
      <span class="cell-ui-chip guess">a guess</span>
      <span class="cell-ui-count">3</span>
      <span class="cell-ui-count hot">12</span>
      {#each ['off', 'on', 'ok', 'look', 'warn'] as t (t)}<span class="cell-ui-dot {t}" title={t}></span>{/each}
    </Row>
    <Row gap={3}>
      {#each Object.keys(GLYPHS) as g (g)}<span title={g}><Glyph shape={g as GlyphName} /></span>{/each}
    </Row>

    <Split shares={[1, 2]} gap={3}>
      {#snippet start()}<div class="box">A split's part</div>{/snippet}
      {#snippet end()}<div class="box">Twice the share, a column once either is under 16rem</div>{/snippet}
    </Split>
    <Grid gap={3} min="9rem" tag="ul">
      {#each Array.from({ length: 7 }, (_, i) => i + 1) as n (n)}<li class="box">Card {n}</li>{/each}
    </Grid>
    <Pane max="6rem">
      <Stack gap={2}>
        {#each Array.from({ length: 12 }, (_, i) => i + 1) as n (n)}<div>A pane's line {n}, scrolled inside it</div>{/each}
      </Stack>
    </Pane>
  </Stack>
</section>

<style>
  .sheet {
    margin-top: 24px;
    padding: var(--cell-ui-space-5);
    border-radius: 6px;
    background: var(--cell-ui-panel);
    color: var(--cell-ui-text);
    border: 1px solid var(--cell-ui-line);
  }
  h2 {
    margin: 0;
  }
  .box {
    padding: var(--cell-ui-space-4);
    border: 1px solid var(--cell-ui-line);
    border-radius: var(--cell-ui-radius);
    background: var(--cell-ui-raise);
  }
</style>
