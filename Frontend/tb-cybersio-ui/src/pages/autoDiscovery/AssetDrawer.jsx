import React from 'react'
import toast from 'react-hot-toast'
import { DetailsDrawer } from '@tb/cybersio-platform-shared'
import { StatusPill, Kv, btnPrimary, btnGhost } from './bits'

function Section({ title, children }) {
  return (
    <div className="mb-4">
      <h4 className="text-xs font-semibold uppercase tracking-wide theme-text-tertiary mb-1">
        {title}
      </h4>
      <div className="rounded-lg border theme-border-primary px-3">{children}</div>
    </div>
  )
}

function AssetDrawer({ asset, onClose }) {
  if (!asset) return null

  return (
    <DetailsDrawer
      title={asset.hostname}
      isOpen={Boolean(asset)}
      onClose={onClose}
      width="40vw"
    >
      <div className="p-1">
        <div className="flex flex-wrap gap-4 mb-4">
          <div>
            <p className="text-[11px] theme-text-tertiary mb-1">Discovery Status</p>
            <StatusPill status={asset.discoveryStatus} />
          </div>
          <div>
            <p className="text-[11px] theme-text-tertiary mb-1">Sync Status</p>
            <StatusPill status={asset.syncStatus} />
          </div>
        </div>

        <Section title="Network Identification">
          <Kv label="IP Address" value={asset.ip} />
          <Kv label="Hostname" value={asset.hostname} />
          <Kv label="MAC Address" value={asset.mac} />
          <Kv label="Subnet" value={asset.subnet} />
          <Kv label="Location / Zone" value={asset.location} />
        </Section>

        <Section title="Hardware & Operating System">
          <Kv label="Asset Type" value={asset.assetType} />
          <Kv label="Manufacturer" value={asset.manufacturer} />
          <Kv label="Model" value={asset.model} />
          <Kv label="OS Family" value={asset.osFamily} />
          <Kv label="OS / Firmware Version" value={asset.osVersion} />
          <Kv label="System Uptime" value={asset.uptime} />
        </Section>

        <Section title="Discovery Provenance">
          <Kv label="Discovery Method" value={asset.method} />
          <Kv label="Discovery Job" value={asset.jobName} />
          <Kv label="Last Discovered" value={asset.lastDiscovered} />
          <Kv label="Observed Ports" value={asset.ports} />
        </Section>

        <div className="flex justify-end gap-2 mt-4">
          <button type="button" className={btnGhost} onClick={onClose}>Close</button>
          <button
            type="button"
            className={btnPrimary}
            onClick={() => toast.success('Resync queued')}
          >
            Resync Asset
          </button>
        </div>
      </div>
    </DetailsDrawer>
  )
}

export default AssetDrawer
