import React, { useCallback, useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, RefreshCw } from 'lucide-react'
import toast from 'react-hot-toast'
import { Loader, useSharedUser } from '@tb/cybersio-platform-shared'
import { canSyncDiscoveredAssets } from '../../rbac/cybersioActionAccess'
import Header from '../../components/header/Header'
import { API } from '../../components/api/main'
import { getSnmpDevice, patchData } from '../../components/api/fetchApi'
import { formatDiscoveryApiError } from './discoveryApiError'
import {
  formatClassification,
  formatSyncStatusPill,
} from './discoveredAssetColumns'
import { formatJobDate, formatJobStatus } from './discoveryJobColumns'
import { StatusPill, Kv, card, btnGhost, btnPrimary } from './bits'

function displayValue(value) {
  if (value == null || value === '') return '—'
  return String(value).trim()
}

function Section({ title, children }) {
  return (
    <div className={`${card} p-4 mb-4`}>
      <h3 className="text-sm font-semibold theme-text-primary mb-3">{title}</h3>
      <div className="rounded-lg border theme-border-primary px-3">{children}</div>
    </div>
  )
}

function formatBool(value) {
  if (value === true) return 'Yes'
  if (value === false) return 'No'
  return '—'
}

function DiscoveredAssetDetail() {
  const { deviceUuid } = useParams()
  const navigate = useNavigate()
  const { user, user_info } = useSharedUser()
  const canSync = canSyncDiscoveredAssets(user || user_info)
  const [device, setDevice] = useState(null)
  const [loading, setLoading] = useState(true)
  const [syncing, setSyncing] = useState(false)

  const load = useCallback(async ({ silent = false } = {}) => {
    if (!deviceUuid) return
    try {
      if (!silent) setLoading(true)
      const row = await getSnmpDevice(deviceUuid)
      if (!row?.device_uuid) {
        toast.error('Device not found')
        setDevice(null)
        return
      }
      setDevice(row)
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || 'Failed to load device')
      if (!silent) setDevice(null)
    } finally {
      if (!silent) setLoading(false)
    }
  }, [deviceUuid])

  useEffect(() => {
    load()
  }, [load])

  const handleSync = useCallback(async () => {
    const id = device?.device_uuid || deviceUuid
    if (!id) {
      toast.error('Missing device id for sync')
      return
    }
    try {
      setSyncing(true)
      setDevice((prev) => (prev ? { ...prev, sync_status: 'syncing' } : prev))
      const res = await patchData(API.SNMP_DEVICE_SYNC(id), { node_uuid: id })
      const next =
        res?.sync_status ||
        res?.data?.sync_status ||
        (res?.success === false ? 'sync_failed' : 'synced')
      setDevice((prev) =>
        prev ? { ...prev, sync_status: String(next).toLowerCase() } : prev
      )
      toast.success('Device sync updated')
      await load({ silent: true })
    } catch (error) {
      setDevice((prev) => (prev ? { ...prev, sync_status: 'sync_failed' } : prev))
      toast.error(formatDiscoveryApiError(error, 'Device sync failed'))
    } finally {
      setSyncing(false)
    }
  }, [device?.device_uuid, deviceUuid, load])

  const title = device?.hostname
    ? displayValue(device.hostname)
  : device?.management_ip
      ? displayValue(device.management_ip)
      : 'Discovered Asset'

  return (
    <div>
      <Header
        heading={loading ? 'Discovered Asset' : title}
        description="Full inventory record from AutoDiscovery."
        actions={
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={btnGhost}
              onClick={() => navigate('/cybersio/autodiscovery/assets')}
            >
              <ArrowLeft className="w-4 h-4" /> Back to list
            </button>
            <button
              type="button"
              className={btnGhost}
              onClick={() => load()}
              disabled={loading || syncing}
            >
              <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </button>
            {device && canSync ? (
              <button
                type="button"
                className={btnPrimary}
                onClick={handleSync}
                disabled={syncing || loading}
              >
                <RefreshCw className={`w-4 h-4 ${syncing ? 'animate-spin' : ''}`} />
                {syncing ? 'Syncing…' : 'Sync to inventory'}
              </button>
            ) : null}
          </div>
        }
      />

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader size="" />
        </div>
      ) : !device ? (
        <div className={`${card} p-8 text-center theme-text-secondary`}>
          Device details unavailable.
        </div>
      ) : (
        <>
          <div className={`${card} p-4 mb-4 flex flex-wrap gap-6`}>
            <div>
              <p className="text-[11px] theme-text-tertiary mb-1">Status</p>
              <StatusPill status={formatJobStatus(device.status)} />
            </div>
            <div>
              <p className="text-[11px] theme-text-tertiary mb-1">Sync Status</p>
              {syncing ? (
                <StatusPill status="Syncing" />
              ) : formatSyncStatusPill(device.sync_status) === '—' ? (
                <span className="text-sm">—</span>
              ) : (
                <StatusPill status={formatSyncStatusPill(device.sync_status)} />
              )}
            </div>
            <div>
              <p className="text-[11px] theme-text-tertiary mb-1">Classification</p>
              <span className="text-sm font-medium theme-text-primary">
                {formatClassification(device.classification_method)}
              </span>
            </div>
          </div>

          <Section title="Identification">
            <Kv label="Device UUID" value={device.device_uuid} />
            <Kv label="IP Address" value={displayValue(device.management_ip)} />
            <Kv label="Hostname" value={displayValue(device.hostname)} />
            <Kv label="FQDN" value={displayValue(device.fqdn)} />
            <Kv label="Description" value={displayValue(device.description)} />
            <Kv label="MAC Address" value={displayValue(device.mac_address)} />
          </Section>

          <Section title="Classification & SNMP">
            <Kv label="Category" value={displayValue(device.category)} />
            <Kv label="Device Type" value={displayValue(device.device_type)} />
            <Kv label="SNMP Version" value={displayValue(device.snmp_version)} />
            <Kv label="Classification Method" value={formatClassification(device.classification_method)} />
            <Kv label="SYS Object ID" value={displayValue(device.sys_object_id)} />
            <Kv label="SYS Contact" value={displayValue(device.sys_contact)} />
            <Kv label="SYS Location" value={displayValue(device.sys_location)} />
          </Section>

          <Section title="Hardware">
            <Kv label="Vendor" value={displayValue(device.vendor)} />
            <Kv label="Brand" value={displayValue(device.brand)} />
            <Kv label="Manufacturer" value={displayValue(device.manufacturer)} />
            <Kv label="Model" value={displayValue(device.model)} />
            <Kv label="Serial Number" value={displayValue(device.serial_number)} />
            <Kv label="Chassis Serial" value={displayValue(device.chassis_serial_number)} />
            <Kv label="Asset Tag" value={displayValue(device.asset_tag)} />
            <Kv label="Service Tag" value={displayValue(device.service_tag)} />
            <Kv label="Interface Count" value={displayValue(device.interface_count)} />
          </Section>

          <Section title="Software & Resources">
            <Kv label="Operating System" value={displayValue(device.operating_system)} />
            <Kv label="OS Version" value={displayValue(device.os_version)} />
            <Kv label="Firmware" value={displayValue(device.firmware_version)} />
            <Kv label="Uptime" value={displayValue(device.uptime_formatted ?? device.uptime)} />
            <Kv label="CPU Count" value={displayValue(device.cpu_count)} />
            <Kv label="CPU Utilization" value={displayValue(device.cpu_utilization)} />
            <Kv label="Total RAM" value={displayValue(device.total_ram_formatted ?? device.total_ram)} />
            <Kv label="Used RAM" value={displayValue(device.used_ram_formatted ?? device.used_ram)} />
            <Kv label="Memory Utilization" value={displayValue(device.memory_utilization)} />
            <Kv label="Total Storage" value={displayValue(device.total_storage_formatted ?? device.total_storage)} />
            <Kv label="Used Storage" value={displayValue(device.used_storage_formatted ?? device.used_storage)} />
            <Kv label="Disk Utilization" value={displayValue(device.disk_utilization)} />
          </Section>

          <Section title="Discovery & Sync">
            <Kv label="Discovery Job UUID" value={displayValue(device.job_uuid)} />
            <Kv label="Credential UUID" value={displayValue(device.credential_uuid)} />
            <Kv label="First Seen" value={formatJobDate(device.first_seen_at)} />
            <Kv label="Last Seen" value={formatJobDate(device.last_seen_at)} />
            <Kv label="Synced At" value={formatJobDate(device.synced_at)} />
            {/* <Kv label="Synced By" value={displayValue(device.synced_by)} /> */}
            <Kv label="Node UUID" value={displayValue(device.node_uuid)} />
            <Kv label="CMDB UUID" value={displayValue(device.cmdb_uuid)} />
          </Section>

          <Section title="VLAN">
            <Kv label="VLAN Sync Status" value={displayValue(device.vlan_sync_status)} />
            <Kv label="VLAN Count" value={displayValue(device.vlan_count)} />
            <Kv label="VLAN Last Synced" value={formatJobDate(device.vlan_last_synced_at)} />
            <Kv
              label="VLAN Last Sync Duration (sec)"
              value={displayValue(device.vlan_last_sync_duration_sec)}
            />
          </Section>

          {device.raw?.icmp ? (
            <Section title="ICMP Probe">
              <Kv label="Alive" value={formatBool(device.raw.icmp.alive)} />
              <Kv label="RTT (ms)" value={displayValue(device.raw.icmp.rtt_ms)} />
              <Kv label="Checked At" value={formatJobDate(device.raw.icmp.checked_at)} />
            </Section>
          ) : null}
        </>
      )}
    </div>
  )
}

export default DiscoveredAssetDetail