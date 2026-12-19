export function getLayerIndex(layer: string, layerCount: number): number {
  if (layer === "top") return 0
  if (layer === "bottom") return layerCount - 1
  return Number.parseInt(layer.slice(5), 10)
}

export function getLayerName(index: number, layerCount: number): string {
  if (index < 0 || index >= layerCount) {
    throw new Error(
      `Invalid layer index ${index} for a ${layerCount}-layer board`,
    )
  }
  if (index === 0) return "top"
  if (index === layerCount - 1) return "bottom"
  return `inner${index}`
}

export function getViaBarrelLayers(
  layers: readonly string[] | undefined,
  layerCount: number,
): number[] {
  if (!layers?.length) {
    return Array.from({ length: layerCount }, (_, layer) => layer)
  }
  let minLayer = layerCount - 1
  let maxLayer = 0
  for (const layer of layers) {
    const index = getLayerIndex(layer, layerCount)
    if (!Number.isInteger(index) || index < 0 || index >= layerCount) {
      throw new Error(
        `Invalid via layer "${layer}" for a ${layerCount}-layer board`,
      )
    }
    if (index < minLayer) minLayer = index
    if (index > maxLayer) maxLayer = index
  }
  return Array.from(
    { length: maxLayer - minLayer + 1 },
    (_, offset) => minLayer + offset,
  )
}
