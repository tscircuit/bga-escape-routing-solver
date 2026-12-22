import type { BgaRoutingCopper } from "./BgaRoutingCopper"
import type { RoutingTerminal } from "./findTerminalEscape"

/** Inclusive horizontal runs on one surface. Sites are layer-local, in row
 * order along board +X, with rows increasing along board +Y. */
export function* reachableSurfaceSpans(
  terminal: RoutingTerminal,
  copper: BgaRoutingCopper,
): Generator<[firstSite: number, lastSite: number]> {
  const { columns, layerSize } = copper.grid
  const { owner } = terminal
  const origin = terminal.cell % layerSize
  const layerOffset = terminal.cell - origin
  const wireMask = copper.wires.get(terminal.width)!
  const visited = new Uint8Array(layerSize)
  const pending = [origin]

  while (pending.length > 0) {
    const site = pending.pop()!
    if (visited[site]) continue
    const rowStart = site - (site % columns)
    const rowEnd = rowStart + columns - 1
    let first = site
    let last = site
    while (first > rowStart) {
      const left = wireMask[layerOffset + first - 1]
      if (left !== 0 && left !== owner) break
      first--
    }
    while (last < rowEnd) {
      const right = wireMask[layerOffset + last + 1]
      if (right !== 0 && right !== owner) break
      last++
    }
    visited.fill(1, first, last + 1)
    yield [first, last]

    // Expand by one column on each side to preserve diagonal access.
    // One seed reaches the entire connected run in the adjacent row.
    for (const offset of [-columns, columns]) {
      if (site + offset < 0 || site + offset >= layerSize) continue
      const start = Math.max(rowStart, first - 1) + offset
      const end = Math.min(rowEnd, last + 1) + offset
      let inRun = false
      for (let next = start; next <= end; next++) {
        const mask = wireMask[layerOffset + next]
        const open = !visited[next] && (mask === 0 || mask === owner)
        if (open && !inRun) pending.push(next)
        inRun = open
      }
    }
  }
}
