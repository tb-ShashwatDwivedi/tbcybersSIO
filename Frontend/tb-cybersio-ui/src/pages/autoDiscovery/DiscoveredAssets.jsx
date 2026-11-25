import React, { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, RefreshCw, Search } from 'lucide-react'
import toast from 'react-hot-toast'
import Header from '../../components/header/Header'
import { ASSETS, ASSET_STATS } from './mockData'
import AssetDrawer from './AssetDrawer'
import { StatusPill, StatCard, card, input, btnPrimary, btnGhost } from './bits'

function DiscoveredAssets() {
  const navigate = useNavigate()
  const [q, setQ] = useState('')
  const [assetType, setAssetType] = useState('all')
  const [mfr, setMfr] = useState('all')
  const [disc, setDisc] = useState('all')
  const [sync, setSync] = useState('all')
  const [selected, setSelected] = useState(null)
  const [checked, setChecked] = useState([])

  const filtered = useMemo(() => {
    const term = q.trim().toLowerCase()
    return ASSETS.filter((a) => {
      if (assetType !== 'all' && a.assetType !== assetType) return false
      if (mfr !== 'all' && a.manufacturer !== mfr) return false
      if (disc !== 'all' && a.discoveryStatus !== disc) return false
      if (sync !== 'all' && a.syncStatus !== sync) return false
      if (!term) return true
      return [a.ip, a.hostname].join(' ').toLowerCase().includes(term)
    })
  }, [q, assetType, mfr, disc, sync])

  const toggle = (id) =>
    setChecked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const toggleAll = () => {
    if (checked.length === filtered.length) setChecked([])
    else setChecked(filtered.map((a) => a.id))
  }

  return (
    <div className="">
      <Header
        heading="Discovered Assets"
        description="Review network assets discovered through CyberSIO AutoDiscovery."
        actions={
          <button
            type="button"
            className={btnPrimary}
            onClick={() => navigate('/cybersio/autodiscovery')}
          >
            <Plus className="w-4 h-4" /> New Discovery
          </button>
        }
      />

      <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-5">
        <StatCard label="Total Discovered Assets" value={ASSET_STATS.total} active />
        <StatCard label="Network Devices" value={ASSET_STATS.network} sub="Firewalls, Switches, Routers" />
        <StatCard label="Servers" value={ASSET_STATS.servers} />
        <StatCard label="Endpoints" value={ASSET_STATS.endpoints} sub="Windows & Linux hosts" />
        <StatCard label="Other Identified Assets" value={ASSET_STATS.other} sub="Load balancers, APs, UPS" />
      </div>

      <div className={`${card} p-3 mb-4 flex flex-wrap gap-3 items-center`}>
        <div className="relative flex-1 min-w-[220px]">
          {/* <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 theme-text-tertiary" /> */}
          <input
            className={`${input} pl-9`}
            placeholder="Search by IP address or hostname..."
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <select className={`${input} w-auto`} value={assetType} onChange={(e) => setAssetType(e.target.value)}>
          <option value="all">All Asset Types</option>
          {[...new Set(ASSETS.map((a) => a.assetType))].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select className={`${input} w-auto`} value={mfr} onChange={(e) => setMfr(e.target.value)}>
          <option value="all">All Manufacturers</option>
          {[...new Set(ASSETS.map((a) => a.manufacturer))].map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <select className={`${input} w-auto`} value={disc} onChange={(e) => setDisc(e.target.value)}>
          <option value="all">All Discovery Statuses</option>
          <option>Discovered</option>
          <option>Unreachable</option>
        </select>
        <select className={`${input} w-auto`} value={sync} onChange={(e) => setSync(e.target.value)}>
          <option value="all">All Sync Statuses</option>
          <option>Synced</option>
          <option>Pending Sync</option>
          <option>Sync Failed</option>
        </select>
        <button type="button" className={btnGhost} onClick={() => toast.success('Refreshed')}>
          <RefreshCw className="w-4 h-4" /> Refresh
        </button>
        <button type="button" className={btnGhost} onClick={() => toast('Export coming soon')}>
          Export
        </button>
      </div>

      <div className={`${card} overflow-x-auto`}>
        <table className="min-w-full text-sm">
          <thead>
            <tr className="border-b theme-border-primary text-left theme-text-secondary">
              <th className="px-4 py-3">
                <input
                  type="checkbox"
                  checked={filtered.length > 0 && checked.length === filtered.length}
                  onChange={toggleAll}
                />
              </th>
              <th className="px-4 py-3 font-medium">IP Address</th>
              <th className="px-4 py-3 font-medium">Hostname</th>
              <th className="px-4 py-3 font-medium">Asset Type</th>
              <th className="px-4 py-3 font-medium">Manufacturer</th>
              <th className="px-4 py-3 font-medium">Model</th>
              <th className="px-4 py-3 font-medium">OS Family</th>
              <th className="px-4 py-3 font-medium">MAC Address</th>
              <th className="px-4 py-3 font-medium">Discovery Status</th>
              <th className="px-4 py-3 font-medium">Sync Status</th>
              <th className="px-4 py-3 font-medium">Last Discovered</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((a) => (
              <tr
                key={a.id}
                className="border-b theme-border-primary last:border-0 hover:bg-gray-50 dark:hover:bg-gray-800/40 cursor-pointer"
                onClick={() => setSelected(a)}
              >
                <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                  <input
                    type="checkbox"
                    checked={checked.includes(a.id)}
                    onChange={() => toggle(a.id)}
                  />
                </td>
                <td className="px-4 py-3 font-mono text-xs theme-text-primary">{a.ip}</td>
                <td className="px-4 py-3 theme-text-primary">{a.hostname}</td>
                <td className="px-4 py-3 theme-text-secondary">{a.assetType}</td>
                <td className="px-4 py-3 theme-text-secondary">{a.manufacturer}</td>
                <td className="px-4 py-3 theme-text-secondary">{a.model}</td>
                <td className="px-4 py-3 theme-text-secondary">{a.osFamily}</td>
                <td className="px-4 py-3 font-mono text-xs theme-text-secondary">{a.mac}</td>
                <td className="px-4 py-3"><StatusPill status={a.discoveryStatus} /></td>
                <td className="px-4 py-3"><StatusPill status={a.syncStatus} /></td>
                <td className="px-4 py-3 theme-text-secondary whitespace-nowrap">{a.lastDiscovered}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <AssetDrawer asset={selected} onClose={() => setSelected(null)} />
    </div>
  )
}

export default DiscoveredAssets
