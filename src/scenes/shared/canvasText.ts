/** The paper scenes measure one glyph at a time so animation and highlights share positions. */
export function createCanvasText(sky: CanvasRenderingContext2D, fontScale: number) {
  const textFont = (size: number, bold: boolean) =>
    (bold ? '600 ' : '400 ') +
    (size * fontScale).toFixed(1) +
    'px "Glow Sans SC Extended","PingFang SC",sans-serif'

  function label(
    lines: string[],
    y: number,
    size = 28,
    step = size * 1.24,
    bold = true,
    highlight = '',
    x = bold ? 28 : 29,
    track = bold ? 0.025 : 0.045,
  ) {
    const glyphs = []
    let width = 0
    for (const [row, line] of lines.entries()) {
      let u = x
      const from = highlight ? line.indexOf(highlight) : -1
      sky.font = textFont(size, bold)
      for (const [k, g] of [...line].entries()) {
        const gw = sky.measureText(g).width
        glyphs.push({
          g,
          row,
          w: gw,
          x: u,
          y: y + row * step + step * 0.5,
          lit: from >= 0 && k >= from && k < from + highlight.length,
        })
        u += gw + size * track
      }
      width = Math.max(width, u - x)
    }
    return { glyphs, size, bold, x, y, width, step, height: lines.length * step, rowCount: lines.length }
  }

  return { textFont, label }
}
