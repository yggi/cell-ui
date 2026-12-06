// The demo's keyboard layout, as an app gets it from webmidi: lifted from yggi/webmidi src/core/keyboard.ts @ v0.18.0
// (keyboardLayout), for the demo only. cell-ui itself takes the layout as a prop and depends on nothing.

const isBlack = (note: number): boolean => [1, 3, 6, 8, 10].includes(((note % 12) + 12) % 12);

export function keyboardLayout(low: number, high: number) {
  const whites: number[] = [];
  for (let note = low; note <= high; note++) if (!isBlack(note)) whites.push(note);
  const width = 100 / whites.length;
  const layout: { note: number; black: boolean; left: number; width: number }[] = [];
  for (let note = low; note <= high; note++) {
    if (!isBlack(note)) layout.push({ note, black: false, left: whites.indexOf(note) * width, width });
    else {
      const below = whites.indexOf(note - 1);
      layout.push({ note, black: true, left: (below + 1) * width - width * 0.3, width: width * 0.6 });
    }
  }
  return layout;
}
