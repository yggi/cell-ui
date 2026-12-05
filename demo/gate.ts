// The demo's take, as an app would keep it (cell-universe's is yggi/cell-universe#14): waiting until the level
// after the gain reaches the trigger, then triggered (or recording when armed), releasing once it falls below, and
// waiting again after `release` ms below.

import type { TakeState } from '../src/widgets/types';

export class Gate {
  state: TakeState = 'waiting';
  private below = 0;

  step(db: number, trigger: number, releaseMs: number, armed: boolean, dt: number): TakeState {
    const over = db >= trigger;
    if (this.state === 'waiting') {
      if (over) this.state = armed ? 'recording' : 'triggered';
    } else if (over) {
      this.below = 0;
      if (this.state === 'releasing') this.state = armed ? 'recording' : 'triggered';
    } else {
      this.below += dt;
      this.state = this.below >= releaseMs ? 'waiting' : 'releasing';
      if (this.state === 'waiting') this.below = 0;
    }
    return this.state;
  }
}
