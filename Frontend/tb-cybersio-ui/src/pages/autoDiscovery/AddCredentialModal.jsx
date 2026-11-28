import React, { useEffect, useState } from 'react'
import { Eye, EyeOff } from 'lucide-react'
import { Modal } from '@tb/cybersio-platform-shared'
import toast from 'react-hot-toast'
import { API } from '../../components/api/main'
import { postData, putData } from '../../components/api/fetchApi'
import { Segmented, label, hint, input, btnPrimary, btnGhost } from './bits'

const INIT = {
  name: '',
  type: 'SNMP v3',
  port: '161',
  username: '',
  securityLevel: 'authPriv',
  authProtocol: 'SHA',
  authPass: '',
  privProtocol: 'AES128',
  privPass: '',
  community: '',
  scope: '',
  status: 'Enabled',
}

function versionToType(version) {
  const v = String(version || '').toLowerCase()
  if (v === 'v3') return 'SNMP v3'
  if (v === 'v1') return 'SNMP v1'
  return 'SNMP v2c'
}

function typeToVersion(type) {
  if (type === 'SNMP v3') return 'v3'
  if (type === 'SNMP v1') return 'v1'
  return 'v2c'
}

/** API credential row → form fields (secrets stay blank — write-only). */
export function fromApiCredential(cred) {
  if (!cred) return INIT
  return {
    ...INIT,
    name: cred.name || '',
    type: versionToType(cred.version),
    port: String(cred.port ?? 161),
    username: cred.username || '',
    securityLevel: cred.security_level || 'authPriv',
    authProtocol: cred.auth_protocol || 'SHA',
    authPass: '',
    privProtocol: cred.privacy_protocol || 'AES128',
    privPass: '',
    community: cred.community || '',
    scope: cred.context_name || cred.description || '',
    status: cred.is_active === false ? 'Disabled' : 'Enabled',
  }
}

function Secret({ value, onChange, placeholder }) {
  const [show, setShow] = useState(false)
  return (
    <div className="flex items-center rounded-lg border theme-border-primary theme-bg-primary focus-within:ring-1 focus-within:ring-blue-500">
      <input
        type={show ? 'text' : 'password'}
        className="min-w-0 flex-1 bg-transparent px-3 py-2 text-sm theme-text-primary focus:outline-none"
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete="off"
      />
      <button type="button" className="p-2 theme-text-secondary" onClick={() => setShow((s) => !s)}>
        {show ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
      </button>
    </div>
  )
}

/** Map UI form → API body (omit empty secrets on edit so backend keeps existing). */
function toApiPayload(form, { isEdit } = {}) {
  const version = typeToVersion(form.type)
  const isV3 = version === 'v3'
  const active = form.status !== 'Disabled'
  const base = {
    name: form.name.trim(),
    version,
    port: Number(form.port) || 161,
    timeout: 3000,
    retries: 1,
    is_active: active,
    status: active,
  }

  if (isV3) {
    const payload = {
      ...base,
      username: form.username.trim(),
      security_level: form.securityLevel || 'noAuthNoPriv',
      auth_protocol: form.authProtocol || 'MD5',
      privacy_protocol: form.privProtocol || 'AES128',
    }
    if (!isEdit || form.authPass) payload.auth_password = form.authPass
    if (!isEdit || form.privPass) payload.privacy_password = form.privPass
    return payload
  }

  // v1 / v2c — community + is_active/status
  const payload = { ...base }
  if (!isEdit || form.community.trim()) payload.community = form.community.trim()
  return payload
}

function apiErrorMessage(error) {
  const details = error?.response?.data?.details
  if (Array.isArray(details) && details.length) return details.join('; ')
  return (
    error?.response?.data?.message ||
    error?.message ||
    'Failed to save credential'
  )
}

function AddCredentialModal({ isOpen, onClose, onSave, credential = null }) {
  const [form, setForm] = useState(INIT)
  const [saving, setSaving] = useState(false)
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const isV3 = form.type === 'SNMP v3'
  const isCommunity = form.type === 'SNMP v1' || form.type === 'SNMP v2c'
  const isEdit = Boolean(credential?.uuid)

  useEffect(() => {
    if (!isOpen) return
    setForm(credential ? fromApiCredential(credential) : INIT)
  }, [isOpen, credential])

  const save = async () => {
    if (!form.name.trim()) {
      toast.error('Credential name is required')
      return
    }
    if (isV3 && !form.username.trim()) {
      toast.error('Username is required')
      return
    }
    if (isCommunity && !isEdit && !form.community.trim()) {
      toast.error('Community string is required')
      return
    }

    try {
      setSaving(true)
      const payload = toApiPayload(form, { isEdit })
      const res = isEdit
        ? await putData(API.SNMP_CREDENTIAL(credential.uuid), payload)
        : await postData(API.SNMP_CREDENTIALS, payload)
      onSave?.({ ...form, uuid: credential?.uuid, api: res, payload })
      setForm(INIT)
      toast.success(isEdit ? 'Credential updated' : 'Credential saved')
      onClose()
    } catch (error) {
      toast.error(apiErrorMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={isEdit ? 'Edit Discovery Credential' : 'Add Discovery Credential'}
      size="lg"
    >
      {/* <p className="text-xs theme-text-secondary -mt-2 mb-4">
        Secrets are write-only
        {isEdit ? ' — leave blank to keep the current value.' : ' and never displayed in plaintext after saving.'}
      </p> */}

      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="md:col-span-2">
            <label className={label}>Credential Name <span className="text-red-500">*</span></label>
            <input
              className={input}
              placeholder="e.g. Corp-Core-SNMPv3-Prod"
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
            />
          </div>
          <div className="md:col-span-2">
            <label className={label}>Credential Type <span className="text-red-500">*</span></label>
            <select
              className={input}
              value={form.type}
              onChange={(e) => set('type', e.target.value)}
              disabled={isEdit}
            >
              <option>SNMP v3</option>
              <option>SNMP v2c</option>
              <option>SNMP v1</option>
            </select>
            {isEdit ? (
              <p className={hint}>Version cannot be changed after create.</p>
            ) : null}
          </div>
          {/* <div>
            <label className={label}>SNMP Port (UDP)</label>
            <input className={input} value={form.port} onChange={(e) => set('port', e.target.value)} />
          </div> */}
        </div>

        {isV3 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className={label}>Username <span className="text-red-500">*</span></label>
              <input
                className={input}
                placeholder="e.g. cybersio_ro"
                value={form.username}
                onChange={(e) => set('username', e.target.value)}
              />
            </div>
            <div>
              <label className={label}>Security Level</label>
              <select
                className={input}
                value={form.securityLevel}
                onChange={(e) => set('securityLevel', e.target.value)}
              >
                <option value="authPriv">authPriv (Auth + Privacy)</option>
                <option value="authNoPriv">authNoPriv (Auth only)</option>
                <option value="noAuthNoPriv">noAuthNoPriv</option>
              </select>
            </div>
            <div>
              <label className={label}>Authentication Protocol</label>
              <select
                className={input}
                value={form.authProtocol}
                onChange={(e) => set('authProtocol', e.target.value)}
              >
                <option value="SHA">SHA</option>
                <option value="MD5">MD5</option>
              </select>
            </div>
            <div>
              <label className={label}>Authentication Passphrase</label>
              <Secret
                value={form.authPass}
                onChange={(e) => set('authPass', e.target.value)}
                placeholder={isEdit ? 'Leave blank to keep current' : 'Min. 8 characters'}
              />
            </div>
            <div>
              <label className={label}>Privacy Protocol</label>
              <select
                className={input}
                value={form.privProtocol}
                onChange={(e) => set('privProtocol', e.target.value)}
              >
                <option value="AES128">AES128</option>
                <option value="AES192">AES192</option>
                <option value="AES256">AES256</option>
                <option value="DES">DES</option>
              </select>
            </div>
            <div>
              <label className={label}>Privacy Passphrase</label>
              <Secret
                value={form.privPass}
                onChange={(e) => set('privPass', e.target.value)}
                placeholder={isEdit ? 'Leave blank to keep current' : 'Min. 8 characters'}
              />
            </div>
          </div>
        ) : isCommunity ? (
          <div>
            <label className={label}>
              Community String {!isEdit ? <span className="text-red-500">*</span> : null}
            </label>
            <Secret
              value={form.community}
              onChange={(e) => set('community', e.target.value)}
              placeholder={isEdit ? 'Leave blank to keep current' : 'e.g. public'}
            />
          </div>
        ) : null}

        {/* <div>
          <label className={label}>Credential Scope / Description</label>
          <textarea
            className={`${input} min-h-[80px]`}
            placeholder="Describe the network zones, VLANs, or device roles covered by this credential"
            value={form.scope}
            onChange={(e) => set('scope', e.target.value)}
          />
          <p className={hint}>Not sent to the API — UI note only.</p>
        </div> */}

        <div className="flex items-center justify-between gap-3">
          <span className="text-sm theme-text-secondary">Credential status</span>
          <Segmented
            value={form.status}
            onChange={(v) => set('status', v)}
            options={[
              { value: 'Enabled', label: 'Enabled' },
              { value: 'Disabled', label: 'Disabled' },
            ]}
          />
        </div>
      </div>

      <div className="flex justify-end gap-2 mt-6">
        <button type="button" className={btnGhost} onClick={onClose} disabled={saving}>
          Cancel
        </button>
        <button type="button" className={btnPrimary} onClick={save} disabled={saving}>
          {saving ? 'Saving…' : isEdit ? 'Update Credential' : 'Save Credential'}
        </button>
      </div>
    </Modal>
  )
}

export default AddCredentialModal
