import { clamp } from './AsciiEffects';

const BODY_PATHS: Array<[Path2D, number]> = [
  [new Path2D('M-87 0 Q-62 -12 -28 -16 C-7 -21 14 -22 41 -19 C55 -23 70 -27 82 -13 L107 -9 L82 -4 Q79 5 64 9 C43 26 12 25 -14 18 Q-51 11 -87 0'), 1],
  [new Path2D('M-61 -3 Q-20 -21 44 -16 Q3 -15 -23 -8 L-75 0Z'), 0.74],
  [new Path2D('M-42 8 Q-16 8 16 6 C30 8 44 2 55 -2 L69 3 Q49 23 24 20 Q-13 19 -42 8Z'), 0.42],
  [new Path2D('M-25 12 Q26 22 51 10 Q20 18 -25 12'), 0.74],
  [new Path2D('M43 -17 Q65 -25 79 -14 L51 -13Z'), 0.7],
  [new Path2D('M49 -3 L58 -9 L78 -5 Q67 10 47 9Z'), 0.77],
  [new Path2D('M59 -11 A5.4 5.4 0 1 1 70 -11 A5.4 5.4 0 1 1 59 -11'), 0.06],
  [new Path2D('M62 -11 A3 3 0 1 1 68 -11 A3 3 0 1 1 62 -11'), 1],
];

/** Paint the two wings around the body into the caller's transformed mask. */
export function paintBirdMask(
  pen: CanvasRenderingContext2D,
  flex: number,
  tipFlex: number,
  bank: number,
  twirl: number,
  tail: number,
): void {
  drawWing(pen, -1, flex, tipFlex, bank);
  drawBody(pen, twirl, tail);
  drawWing(pen, 1, flex, tipFlex, bank);
}

function curve(pen: CanvasRenderingContext2D, p: number[][], k: number): void {
  const v = Math.round(k * 255);
  pen.fillStyle = `rgb(${v},${v},${v})`;
  pen.beginPath();
  pen.moveTo(p[0][0], p[0][1]);
  for (let j = 1; j < p.length; j++) {
    const row = p[j];
    if (row.length === 6) pen.bezierCurveTo(row[0], row[1], row[2], row[3], row[4], row[5]);
    else if (row.length === 4) pen.quadraticCurveTo(row[0], row[1], row[2], row[3]);
    else pen.lineTo(row[0], row[1]);
  }
  pen.closePath();
  pen.fill();
}

function drawWing(pen: CanvasRenderingContext2D, sign: 1 | -1, flex: number, tipFlex: number, bank: number): void {
  const side = sign === 1 ? 1 : 0;
  const z = bank + sign * flex;
  const zz = bank + sign * tipFlex;
  const y = sign * (side ? 6 : 7);
  const span = side ? 1.04 : 0.98;
  const elbow = span * Math.cos(z);
  const tip = span * Math.cos(zz);
  const bend = Math.sin(z) * 11;
  const m = (x: number, u: number): [number, number] => {
    const v = clamp((u - 30) / 75);
    const g = clamp((u - 40) / 88);
    return [
      x + (u / 125) * sign * 27 + bend * (u / 135) * sign - 15 * g * g * (Math.sin(zz) - Math.sin(z)),
      y + sign * (elbow * u + (tip - elbow) * v * v * (u - 26)) - 0.065 * x * v + Math.sin(z * 2) * 5 * g,
    ];
  };
  const drawPoly = (arr: number[][], k: number) =>
    curve(pen,
      arr.map(row => {
        const pts: number[] = [];
        for (let i = 0; i < row.length; i += 2) {
          const pt = m(row[i], row[i + 1]);
          pts.push(pt[0], pt[1]);
        }
        return pts;
      }),
      k
    );
  const tone = side ? 1 : 0.92;
  drawPoly([[-40, -3], [29, -9], [42, 20, 14, 69, -11, 81], [-47, 58, -58, 23, -40, -3]], tone * 0.69);
  const vanes: number[][][] = [
    [[7, 36], [22, 83, -53, 117, -102, 132], [-60, 107, -22, 70, -16, 46]],
    [[1, 34], [3, 75, -67, 112, -104, 118], [-51, 91, -53, 78, -24, 40]],
    [[-7, 30], [-1, 61, -73, 104, -99, 102], [-61, 82, -52, 64, -30, 37]],
    [[-10, 26], [-12, 64, -68, 86, -88, 83], [-52, 65, -57, 61, -35, 31]],
    [[-16, 17], [-19, 58, -67, 74, -80, 68], [-62, 53, -50, 45, -32, 24]],
    [[-24, 14], [-23, 38, -56, 59, -70, 53], [-61, 35, -42, 31, -35, 20]],
    [[-26, 10], [-36, 35, -54, 46, -64, 39], [-52, 24, -52, 18, -43, 8]],
    [[-31, 4], [-42, 29, -57, 32, -59, 26], [-47, 9, -50, 5, -39, 0]],
  ];
  for (let i = vanes.length - 1; i >= 0; i--) {
    const v = vanes[i];
    drawPoly(v, tone * (0.98 - 0.055 * i + 0.035 * Math.cos(2 * i)));
    const [x, yy] = v[0];
    const [a, b, c, d, e, f] = v[1];
    drawPoly([[x - 4, yy], [a - 7, b, c, d, e + 6, f - 2], [c + 5, d - 4, a - 6, b - 10, x - 8, yy]], 0.23);
  }
  drawPoly([[-37, -5], [32, -10], [42, 36, 2, 81, -61, 109], [-33, 86, -29, 65, -37, -5]], tone * 0.53);
  drawPoly([[4, -4], [33, -7], [37, 29, 18, 64, -29, 90], [6, 51, 1, 31, 4, -4]], tone);
  drawPoly([[-35, -5], [23, -8], [22, 30, 1, 58, -40, 67], [-27, 49, -35, 18, -35, -5]], tone * 0.94);
  drawPoly([[-44, 0], [3, -8], [10, 19, -19, 53, -47, 49], [-38, 28, -44, 0]], tone * 0.38);
  drawPoly([[-44, -3], [20, -8], [9, 15, -17, 37, -48, 32], [-43, 18, -44, -3]], tone * 0.73);
  drawPoly([[-39, -1], [27, -12], [19, 9, -6, 27, -36, 28], [-16, 11, -39, -1]], tone * 0.98);
  drawPoly([[11, 38], [8, 55, -23, 76, -43, 78], [-20, 63, -12, 64, 11, 38]], 0.18);
}

function drawBody(pen: CanvasRenderingContext2D, twirl: number, tail: number): void {
  curve(pen,
    [
      [-42, -10],
      [-85, -3, -139, -29 - twirl, -170, -43 - twirl - tail],
      [-139, -16 - twirl, -101, -5, -85, 0],
      [-108, 6, -146, 22, -166, 47 + tail - twirl],
      [-126, 25 - twirl, -86, 15, -40, 10],
    ],
    0.96
  );
  curve(pen, [[-56, -5], [-78, -5, -111, -14, -125, -18], [-103, -9, -81, -1, -56, -1]], 0.48);
  curve(pen, [[-55, 5], [-95, 8, -110, 16, -127, 23], [-105, 10, -66, 0, -55, 2]], 0.54);
  for (let i = 0; i < BODY_PATHS.length; i++) {
    const [p, k] = BODY_PATHS[i];
    const v = Math.round(k * 255);
    pen.fillStyle = `rgb(${v},${v},${v})`;
    pen.fill(p);
  }
}
