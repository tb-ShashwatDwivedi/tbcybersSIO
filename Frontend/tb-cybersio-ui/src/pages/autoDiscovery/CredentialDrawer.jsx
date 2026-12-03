import React from 'react'
import { Lock } from 'lucide-react'
import { DetailsDrawer } from '@tb/cybersio-platform-shared'
import { StatusPill, Kv, btnPrimary, btnGhost } from './bits'

function formatVersion(version) {
  const v = String(version || '').toLowerCase()
  if (v === 'v3') return 'SNMP v3'
  if (v === 'v1') return 'SNMP v1'
  if (v === 'v2c' || v === 'v2') return 'SNMP v2c'
  return version || '—'
}

function formatDate(value) {
  if (!value) return '—'
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return String(value)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return `${dd}/${mm}/${yyyy}, ${hh}:${min}`
}

function ProtectedSecret() {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm theme-text-secondary">
      <Lock className="w-3.5 h-3.5" />
      •••••••• <span className="theme-text-tertiary">(Protected)</span>
    </span>
  )
}

function CredentialDrawer({ credential, onClose, onEdit }) {
  if (!credential) return null
  const isV3 = String(credential.version || '').toLowerCase() === 'v3'

  return (
    <DetailsDrawer
      title={credential.name || 'Credential'}
      isOpen={Boolean(credential)}
      onClose={onClose}
      width="40vw"
    >
      <div className="p-3">
      

        <div className="flex items-center justify-between gap-4 mb-4 text-sm">
          <div className="flex items-center gap-2">
            <span className="theme-text-secondary">Status</span>
            <StatusPill status={credential.is_active ? 'Enabled' : 'Disabled'} />
          </div>
         
        </div>

        <div className="rounded-lg border theme-border-primary px-3 mb-4">
          <Kv label="Credential Type" value={formatVersion(credential.version)} />
          <Kv label="UDP Port" value={credential.port ?? 161} />
          <Kv
            label="Username / Identifier"
            value={
              isV3
                ? credential.username || '—'
                : credential.community || credential.username || '—'
            }
          />
          {isV3 ? (
            <>
              <Kv label="Security Level" value={credential.security_level || '—'} />
              <Kv label="Authentication Protocol" value={credential.auth_protocol || '—'} />
              <div className="flex items-start justify-between gap-4 py-2.5 border-b theme-border-primary">
                <span className="text-sm theme-text-secondary shrink-0">
                  Authentication Passphrase
                </span>
                <ProtectedSecret />
              </div>
              <Kv label="Privacy Protocol" value={credential.privacy_protocol || '—'} />
              <div className="flex items-start justify-between gap-4 py-2.5">
                <span className="text-sm theme-text-secondary shrink-0">
                  Privacy Passphrase
                </span>
                <ProtectedSecret />
              </div>
            </>
          ) : (
            <div className="flex items-start justify-between gap-4 py-2.5">
              <span className="text-sm theme-text-secondary shrink-0">Community String</span>
              <ProtectedSecret />
            </div>
          )}
        </div>

        {(credential.context_name || credential.description) && (
          <div className="rounded-lg border theme-border-primary theme-bg-primary px-3 py-2 mb-4 text-sm theme-text-secondary">
            {credential.description || credential.context_name}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button type="button" className={btnGhost} onClick={onClose}>
            Close
          </button>
          {onEdit ? (
            <button
              type="button"
              className={btnPrimary}
              onClick={() => onEdit(credential)}
            >
              Edit Credential
            </button>
          ) : null}
        </div>
      </div>
    </DetailsDrawer>
  )
}

export default CredentialDrawer
