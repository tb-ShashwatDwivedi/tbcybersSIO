import { deviceRowId } from './discoveredAssetColumns'

export function discoveredAssetDetailPath(rowOrUuid) {
  const id =
    typeof rowOrUuid === 'string'
      ? rowOrUuid
      : deviceRowId(rowOrUuid)
  if (!id) return null
  return `/cybersio/autodiscovery/assets/${encodeURIComponent(String(id))}`
}