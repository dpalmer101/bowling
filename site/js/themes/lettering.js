// Each letter is five rows of dots, one base-32 digit per row.
const FONT = Object.fromEntries(`A25755 B65656 C34443 D65556 E74647 F74644 G34553 H55755 I11111 K55655 L44447 Mhrlhh N9db99 O75557 P65644 Q699b7
  R65655 S34216 T72222 U55557 V55552 Whhlrh Y55222 .00001 -00700 075557 126227 771222`
  .split(/\s+/).map(([letter, ...rows]) => [letter, rows.map(r => parseInt(r, 32))]));

export const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];

// Letters become rectangles, one for each unbroken row of dots, centred on x = 0 and at most 0.86 wide.
export function writing(text, top, tallest) {
  const letters = [...text].map(c => FONT[c] ?? [0]); // a space has no dots
  const widths = letters.map(rows => Math.max(...rows).toString(2).length);
  const across = widths.reduce((sum, w) => sum + w + 1, -1);
  const dot = Math.min(tallest / 5, 0.86 / across);
  let x = -across * dot / 2;
  return letters.flatMap((rows, i) => {
    const left = x;
    x += (widths[i] + 1) * dot;
    return rows.flatMap((row, r) => [...row.toString(2).padStart(widths[i], '0').matchAll(/1+/g)]
      .map(run => rect(left + run.index * dot, top - (r + 1) * dot, run[0].length * dot, dot)));
  });
}
