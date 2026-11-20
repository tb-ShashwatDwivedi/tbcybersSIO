import React, { useCallback, useEffect, useState } from 'react'
import {
  Mail, Phone, MessageSquare, Save, RefreshCw,
  Pencil, Trash2, Plus, Loader2, Eye, EyeOff,
} from 'lucide-react'
import toast from 'react-hot-toast'
import { Modal, useSharedUser } from '@tb/cybersio-platform-shared'
import { canConfigureNotifications, canSendNotifications } from '../../rbac/cybersioActionAccess'
import Header from '../../components/header/Header'
import { API } from '../../components/api/main'
import { getData, postData, patchData, deleteData } from '../../components/api/fetchApi'
import { getNotificationData, postNotificationData } from '../../components/api/notificationApi'

const card = 'rounded-xl border theme-border-primary theme-bg-secondary p-5'
const label = 'block text-xs theme-text-secondary mb-1'
const input = 'w-full rounded-lg border theme-border-primary theme-bg-primary theme-text-primary px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500'
const hint = 'text-[11px] theme-text-tertiary mt-1'

const TLS_MODES = ['starttls', 'ssl', 'plain']
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const E164_RE = /^\+[1-9]\d{7,14}$/

const SMTP_PRESETS = {
  outlook: { host: 'smtp.office365.com', port: '587', secure: false, tls_mode: '' },
  gmail: { host: 'smtp.gmail.com', port: '587', secure: false, tls_mode: '' },
  custom: { host: '', port: '587', secure: false, tls_mode: '' },
}

const INIT_EMAIL_SETUP = {
  smtp_provider: 'outlook',
  host: 'smtp.office365.com',
  port: '587',
  secure: false,
  tls_mode: '',
  username: '',
  password: '',
  from_address: '',
  from_name: 'CyberSIO Alerts',
}

const INIT_SMS_SETUP = {
  sender_id: '',
  account_sid: '',
  auth_token: '',
}

const TABS = [
  { id: 'emailSetup', label: 'Email Setup', icon: Mail },
  { id: 'smsSetup', label: 'SMS Setup', icon: MessageSquare },
  { id: 'email', label: 'Email Recipients', icon: Mail, count: true },
  { id: 'sms', label: 'SMS Recipients', icon: Phone, count: true },
]

function SecretInput({ value, onChange, placeholder, mono }) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="flex w-full items-center rounded-lg border theme-border-primary theme-bg-primary focus-within:ring-1 focus-within:ring-blue-500">
      <input
        type={visible ? 'text' : 'password'}
        className={`min-w-0 flex-1 bg-transparent px-3 py-2 text-sm theme-text-primary focus:outline-none ${mono ? 'font-mono text-xs' : ''}`}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        autoComplete="off"
      />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="shrink-0 p-2 theme-text-secondary hover:theme-text-primary"
        aria-label={visible ? 'Hide password' : 'Show password'}
      >
        {visible ? <EyeOff className="w-4 h-4 shrink-0" /> : <Eye className="w-4 h-4 shrink-0" />}
      </button>
    </div>
  )
}

function RecipientRow({ idx, icon: Icon, name, sub, active, busy, allowMutate, onToggle, onEdit, onDelete }) {
  return (
    <div className="flex items-center gap-3 py-3 border-b theme-border-primary last:border-0">
      <span className="text-xs theme-text-tertiary w-4">{idx}</span>
      <div className="p-1.5 rounded-md bg-blue-500/15 text-blue-400"><Icon className="w-4 h-4" /></div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium theme-text-primary truncate">{name}</p>
        <p className="text-xs theme-text-secondary truncate">{sub}</p>
      </div>
      {allowMutate ? (
        <>
          <label className="flex items-center gap-2 cursor-pointer shrink-0">
            <input type="checkbox" checked={active} disabled={busy} onChange={onToggle} className="accent-emerald-500" />
            <span className={`text-xs ${active ? 'text-emerald-400' : 'theme-text-tertiary'}`}>{active ? 'Active' : 'Inactive'}</span>
          </label>
          <button type="button" disabled={busy} onClick={onEdit} className="p-1 theme-text-secondary hover:theme-text-primary disabled:opacity-40"><Pencil className="w-4 h-4" /></button>
          <button type="button" disabled={busy} onClick={onDelete} className="p-1 theme-text-secondary hover:text-red-400 disabled:opacity-40"><Trash2 className="w-4 h-4" /></button>
        </>
      ) : (
        <span className={`text-xs shrink-0 ${active ? 'text-emerald-400' : 'theme-text-tertiary'}`}>{active ? 'Active' : 'Inactive'}</span>
      )}
    </div>
  )
}

function validateEmailSetup(setup) {
  const errors = []
  if (!setup.host?.trim()) errors.push('SMTP host is required')
  const port = Number(setup.port)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push('Port must be between 1 and 65535')
  }
  if (!setup.username?.trim()) errors.push('Username is required')
  const from = (setup.from_address || setup.username || '').trim()
  if (from && !EMAIL_RE.test(from)) errors.push('From address must be a valid email')
  if (setup.tls_mode && !TLS_MODES.includes(setup.tls_mode)) {
    errors.push('TLS mode must be STARTTLS, SSL, or Plain')
  }
  return errors
}

function validateSmsSetup(setup) {
  const errors = []
  const accountSid = setup.account_sid?.trim() ?? ''
  if (accountSid.length < 8) {
    errors.push('Account SID must be at least 8 characters long')
  }
  const authToken = setup.auth_token?.trim() ?? ''
  if (authToken && authToken.length < 8) {
    errors.push('Auth token must be at least 8 characters long')
  }
  const senderId = setup.sender_id?.trim() ?? ''
  if (!senderId || !E164_RE.test(senderId)) {
    errors.push('Phone number must be in E.164 format (e.g. +919876543210)')
  }
  return errors
}

function mapEmailSetup(raw) {
  const email = raw?.email || raw || {}
  const tls_mode = email.tls_mode && TLS_MODES.includes(email.tls_mode) ? email.tls_mode : ''
  return {
    smtp_provider: email.smtp_provider || 'outlook',
    host: email.host || SMTP_PRESETS.outlook.host,
    port: String(email.port ?? SMTP_PRESETS.outlook.port),
    secure: email.secure != null ? Boolean(email.secure) : false,
    tls_mode,
    username: email.username || '',
    password: email.password || '',
    from_address: email.from_address || email.username || '',
    from_name: email.from_name || 'CyberSIO Alerts',
    updated_at: email.updated_at || null,
  }
}

function mapSmsSetup(raw) {
  const creds = raw?.credentials || {}
  return {
    sender_id: raw?.sender_id || '',
    account_sid: creds.account_sid || '',
    auth_token: creds.auth_token || '',
  }
}

function unwrapRecipients(raw) {
  if (Array.isArray(raw)) return raw
  if (Array.isArray(raw?.items)) return raw.items
  if (Array.isArray(raw?.data)) return raw.data
  if (Array.isArray(raw?.recipients)) return raw.recipients
  return []
}

function mapRecipient(row) {
  return {
    id: row.id,
    name: row.display_name || row.user_name || row.address || '—',
    address: row.address || '',
    user_name: row.user_name || '',
    user_id: row.user_id || '',
    active: Boolean(row.is_active),
    sort_order: row.sort_order ?? 0,
    metadata: row.metadata || {},
  }
}

export default function Notification() {
  const { user, user_info } = useSharedUser()
  const sessionUser = user || user_info
  const canConfigure = canConfigureNotifications(sessionUser)
  const canMutateRecipients = canSendNotifications(sessionUser)

  const [tab, setTab] = useState('emailSetup')
  const [emailSetup, setEmailSetup] = useState(INIT_EMAIL_SETUP)
  const [smsSetup, setSmsSetup] = useState(INIT_SMS_SETUP)
  const [emails, setEmails] = useState([])
  const [sms, setSms] = useState([])
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState({ contact: '', name: '' })
  const [loadingSetup, setLoadingSetup] = useState({ email: false, sms: false })
  const [savingSetup, setSavingSetup] = useState({ email: false, sms: false })
  const [loadingRecipients, setLoadingRecipients] = useState({ email: false, sms: false })
  const [savingRecipient, setSavingRecipient] = useState(false)
  const [busyRecipientId, setBusyRecipientId] = useState(null)

  const counts = { email: emails.length, sms: sms.length }

  const loadEmailSetup = useCallback(async () => {
    setLoadingSetup((s) => ({ ...s, email: true }))
    try {
      const raw = await getNotificationData(API.NOTIFICATION_EMAIL_SETUP)
      if (raw) setEmailSetup(mapEmailSetup(raw))
    } catch (e) {
      console.error(e?.response?.data?.message || e?.message || 'Failed to load email setup')
    } finally {
      setLoadingSetup((s) => ({ ...s, email: false }))
    }
  }, [])

  const loadSmsSetup = useCallback(async () => {
    setLoadingSetup((s) => ({ ...s, sms: true }))
    try {
      const raw = await getNotificationData(API.NOTIFICATION_SMS_SETUP)
      if (raw) setSmsSetup(mapSmsSetup(raw))
    } catch (e) {
      console.error(e?.response?.data?.message || e?.message || 'Failed to load SMS setup')
    } finally {
      setLoadingSetup((s) => ({ ...s, sms: false }))
    }
  }, [])

  const loadRecipients = useCallback(async (channel) => {
    const key = channel === 'email' ? 'email' : 'sms'
    setLoadingRecipients((s) => ({ ...s, [key]: true }))
    try {
      const raw = await getData(API.NOTIFICATION_RECIPIENTS, {
        channel,
        include_deleted: false,
      })
      const list = unwrapRecipients(raw).map(mapRecipient)
      if (channel === 'email') setEmails(list)
      else setSms(list)
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || `Failed to load ${channel} recipients`)
    } finally {
      setLoadingRecipients((s) => ({ ...s, [key]: false }))
    }
  }, [])

  useEffect(() => {
    loadEmailSetup()
    loadSmsSetup()
    loadRecipients('email')
    loadRecipients('sms')
  }, [loadEmailSetup, loadSmsSetup, loadRecipients])

  const setEmail = (key, value) => setEmailSetup((prev) => ({ ...prev, [key]: value }))

  const onProviderChange = (provider) => {
    const preset = SMTP_PRESETS[provider] || SMTP_PRESETS.custom
    setEmailSetup((prev) => ({
      ...prev,
      smtp_provider: provider,
      host: provider === 'custom' ? prev.host : preset.host,
      port: String(preset.port),
      secure: preset.secure,
      tls_mode: preset.tls_mode,
    }))
  }

  const onTlsModeChange = (mode) => {
    setEmailSetup((prev) => ({
      ...prev,
      tls_mode: mode,
      secure: mode === 'ssl' ? true : mode === 'starttls' || mode === 'plain' ? false : prev.secure,
      port:
        mode === 'ssl' && prev.port === '587'
          ? '465'
          : (mode === 'starttls' || mode === 'plain') && prev.port === '465'
            ? '587'
            : prev.port,
    }))
  }

  const onSecureChange = (secure) => {
    setEmailSetup((prev) => ({
      ...prev,
      secure,
      tls_mode: secure ? 'ssl' : prev.tls_mode === 'ssl' ? '' : prev.tls_mode,
      port:
        secure && prev.port === '587'
          ? '465'
          : !secure && prev.port === '465'
            ? '587'
            : prev.port,
    }))
  }

  const saveEmailSetup = async () => {
    const errors = validateEmailSetup(emailSetup)
    if (errors.length) {
      toast.error(errors[0])
      return
    }
    setSavingSetup((s) => ({ ...s, email: true }))
    try {
      const email = {
        smtp_provider: emailSetup.smtp_provider,
        host: emailSetup.host.trim(),
        port: Number(emailSetup.port),
        secure: Boolean(emailSetup.secure),
        username: emailSetup.username.trim(),
        from_address: (emailSetup.from_address || emailSetup.username).trim(),
        from_name: emailSetup.from_name.trim(),
        updated_at: new Date().toISOString(),
      }
      if (emailSetup.tls_mode) {
        email.tls_mode = emailSetup.tls_mode
      }
      if (emailSetup.password.trim()) {
        email.password = emailSetup.password
      }
      await postNotificationData(API.NOTIFICATION_EMAIL_SETUP, email)
      toast.success('Email setup saved')
      loadEmailSetup()
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Failed to save email setup')
    } finally {
      setSavingSetup((s) => ({ ...s, email: false }))
    }
  }

  const saveSmsSetup = async () => {
    const errors = validateSmsSetup(smsSetup)
    if (errors.length) {
      toast.error(errors[0])
      return
    }
    setSavingSetup((s) => ({ ...s, sms: true }))
    try {
      const credentials = { account_sid: smsSetup.account_sid }
      if (smsSetup.auth_token.trim()) {
        credentials.auth_token = smsSetup.auth_token
      }
      await postNotificationData(API.NOTIFICATION_SMS_SETUP, {
        sender_id: smsSetup.sender_id.trim(),
        credentials,
      })
      toast.success('SMS setup saved')
      loadSmsSetup()
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Failed to save SMS setup')
    } finally {
      setSavingSetup((s) => ({ ...s, sms: false }))
    }
  }

  const channelFor = (type) => (type === 'email' ? 'email' : 'sms')

  const openAdd = (type) => {
    setForm({ contact: '', name: '' })
    setModal({ type, mode: 'add' })
  }

  const openEdit = (type, item) => {
    setForm({
      contact: item.address,
      name: item.name,
    })
    setModal({ type, mode: 'edit', id: item.id })
  }

  const saveRecipient = async () => {
    if (!form.contact.trim() || !modal) return
    const channel = channelFor(modal.type)
    const list = modal.type === 'email' ? emails : sms
    setSavingRecipient(true)
    try {
      const address = form.contact.trim()
      const name = form.name.trim() || address

      if (modal.mode === 'edit') {
        await patchData(API.NOTIFICATION_RECIPIENT_BY_ID(modal.id), {
          address,
          display_name: name,
          user_name: name,
        })
        toast.success('Recipient updated')
      } else {
        await postData(API.NOTIFICATION_RECIPIENTS, {
          channel,
          address,
          display_name: name,
          user_name: name,
          is_active: true,
          sort_order: list.length,
        })
        toast.success('Recipient added')
      }
      setModal(null)
      await loadRecipients(channel)
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Failed to save recipient')
    } finally {
      setSavingRecipient(false)
    }
  }

  const deleteRecipient = async (type, id) => {
    const channel = channelFor(type)
    setBusyRecipientId(id)
    try {
      await deleteData(API.NOTIFICATION_RECIPIENT_BY_ID(id))
      toast.success('Recipient removed')
      await loadRecipients(channel)
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Failed to delete recipient')
    } finally {
      setBusyRecipientId(null)
    }
  }

  const toggleActive = async (type, item) => {
    const channel = channelFor(type)
    setBusyRecipientId(item.id)
    try {
      await patchData(API.NOTIFICATION_RECIPIENT_BY_ID(item.id), {
        is_active: !item.active,
      })
      await loadRecipients(channel)
    } catch (e) {
      toast.error(e?.response?.data?.message || e?.message || 'Failed to update recipient')
    } finally {
      setBusyRecipientId(null)
    }
  }

  const stats = (list) => ({
    total: list.length,
    active: list.filter((r) => r.active).length,
    inactive: list.filter((r) => !r.active).length,
  })

  const renderRecipientList = (type, list, loading) => {
    const Icon = type === 'email' ? Mail : Phone
    const title = type === 'email' ? 'Email Recipients' : 'SMS Recipients'
    const sub = type === 'email' ? 'People who will receive notification emails' : 'Phone numbers that will receive SMS notifications'
    const listTitle = type === 'email' ? 'Recipient List' : 'Phone Number List'

    return (
      <div className="space-y-4">
        <div className={`${card} flex flex-wrap items-center justify-between gap-4`}>
          <div className="flex items-center gap-3">
            <div className="p-3 rounded-xl bg-blue-500/15 text-blue-400"><Icon className="w-6 h-6" /></div>
            <div><h2 className="font-semibold theme-text-primary">{title}</h2><p className="text-xs theme-text-secondary">{sub}</p></div>
          </div>
          <div className="flex gap-6 text-center">
            {['total', 'active', 'inactive'].map((k, i) => {
              const s = stats(list)
              const val = s[k]
              const labelText = k === 'inactive' ? 'Inactive' : k
              return (
                <div key={k}>
                  <p className={`text-xl font-bold ${i === 1 ? 'text-emerald-400' : i === 2 ? 'text-amber-400' : 'theme-text-primary'}`}>{val}</p>
                  <p className="text-[10px] theme-text-secondary capitalize">{labelText}</p>
                </div>
              )
            })}
          </div>
        </div>
        <div className={card}>
          <div className="flex items-center justify-between gap-4 mb-4">
            <div>
              <h3 className="text-sm font-semibold theme-text-primary flex items-center gap-2"><Icon className="w-4 h-4" />{listTitle}</h3>
              <p className="text-xs theme-text-secondary">{list.length} {type} recipient{list.length === 1 ? '' : 's'} configured</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button type="button" className="btn btn-outline" onClick={() => loadRecipients(channelFor(type))} disabled={loading}>
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                Reload
              </button>
              {canMutateRecipients ? (
                <button type="button" className="btn btn-primary" disabled={loading} onClick={() => openAdd(type)}>
                  <Plus className="w-4 h-4" />Add Recipient
                </button>
              ) : null}
            </div>
          </div>
          {loading ? (
            <div className="flex items-center justify-center py-12 gap-2 theme-text-secondary text-sm">
              <Loader2 className="w-5 h-5 animate-spin" /> Loading recipients…
            </div>
          ) : list.length === 0 ? (
            <p className="text-sm theme-text-secondary text-center py-8">No recipients configured yet.</p>
          ) : (
            list.map((r, i) => (
              <RecipientRow
                key={r.id}
                idx={i + 1}
                icon={Icon}
                name={r.name}
                sub={r.address}
                active={r.active}
                busy={busyRecipientId === r.id}
                onToggle={() => toggleActive(type, r)}
                onEdit={() => openEdit(type, r)}
                onDelete={() => deleteRecipient(type, r.id)}
                allowMutate={canMutateRecipients}
              />
            ))
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Header heading="Notifications" description="Configure SMTP email, Twilio SMS, and notification recipients." />

      <div className="flex flex-wrap gap-2">
        {TABS.map(({ id, label: lbl, icon: Icon, count }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm border transition-colors ${
              tab === id ? 'border-blue-500 bg-blue-500/10 text-blue-400' : 'theme-border-primary theme-text-secondary hover:theme-bg-tertiary'
            }`}
          >
            <Icon className="w-4 h-4" />
            {lbl}
            {count && <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/20">{counts[id]}</span>}
          </button>
        ))}
      </div>

      {tab === 'emailSetup' && (
        <div className={card}>
          {loadingSetup.email ? (
            <div className="flex items-center justify-center py-12 gap-2 theme-text-secondary text-sm">
              <Loader2 className="w-5 h-5 animate-spin" /> Loading email setup…
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={label}>SMTP Provider</label>
                  <select className={input} value={emailSetup.smtp_provider} onChange={(e) => onProviderChange(e.target.value)}>
                    <option value="outlook">Outlook / Office 365</option>
                    <option value="gmail">Gmail</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
                <div>
                  <label className={label}>SMTP Host</label>
                  <input className={input} value={emailSetup.host} onChange={(e) => setEmail('host', e.target.value)} required />
                </div>
              </div>
              <div className="grid sm:grid-cols-3 gap-4">
                <div>
                  <label className={label}>Port</label>
                  <input className={input} type="number" min={1} max={65535} value={emailSetup.port} onChange={(e) => setEmail('port', e.target.value)} />
                </div>
                <div>
                  <label className={label}>TLS Mode <span className="theme-text-tertiary">(optional)</span></label>
                  <select className={input} value={emailSetup.tls_mode} onChange={(e) => onTlsModeChange(e.target.value)}>
                    <option value="">— Not set —</option>
                    <option value="starttls">STARTTLS</option>
                    <option value="ssl">SSL</option>
                    <option value="plain">Plain</option>
                  </select>
                </div>
                <div>
                  <label className={label}>Secure</label>
                  <select
                    className={input}
                    value={emailSetup.secure ? 'true' : 'false'}
                    onChange={(e) => onSecureChange(e.target.value === 'true')}
                  >
                    <option value="false">false</option>
                    <option value="true">true</option>
                  </select>
                </div>
              </div>
              <p className={hint}>STARTTLS: 587 · SSL: 465 · Secure true = implicit TLS</p>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={label}>Username</label>
                  <input className={input} type="email" value={emailSetup.username} onChange={(e) => setEmail('username', e.target.value)} required />
                </div>
                <div>
                  <label className={label}>Password</label>
                  <SecretInput
                    value={emailSetup.password}
                    onChange={(e) => setEmail('password', e.target.value)}
                    placeholder="Enter password"
                  />
                  {/* <p className={hint}>Leave blank to keep the saved SMTP password</p> */}
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={label}>From Address</label>
                  <input className={input} type="email" value={emailSetup.from_address} onChange={(e) => setEmail('from_address', e.target.value)} />
                </div>
                <div>
                  <label className={label}>From Name</label>
                  <input className={input} value={emailSetup.from_name} onChange={(e) => setEmail('from_name', e.target.value)} />
                </div>
              </div>
              {/* {emailSetup.updated_at && (
                <p className={hint}>Last updated: {new Date(emailSetup.updated_at).toLocaleString()}</p>
              )} */}
            </div>
          )}
          <div className="flex justify-end gap-2 mt-5 pt-4 border-t theme-border-primary">
            <button type="button" className="btn btn-outline" onClick={loadEmailSetup} disabled={loadingSetup.email}>
              <RefreshCw className="w-4 h-4" />Reload
            </button>
            {canConfigure ? (
              <button type="button" className="btn btn-primary" onClick={saveEmailSetup} disabled={savingSetup.email || loadingSetup.email}>
                {savingSetup.email ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Email Setup
              </button>
            ) : null}
          </div>
        </div>
      )}

      {tab === 'smsSetup' && (
        <div className={card}>
          {loadingSetup.sms ? (
            <div className="flex items-center justify-center py-12 gap-2 theme-text-secondary text-sm">
              <Loader2 className="w-5 h-5 animate-spin" /> Loading SMS setup…
            </div>
          ) : (
            <div className="space-y-4">
              <div>
                <label className={label}>Sender ID / From Number</label>
                <input className={input} placeholder="+91827XXXXXXX" value={smsSetup.sender_id} onChange={(e) => setSmsSetup((p) => ({ ...p, sender_id: e.target.value }))} />
                <p className={hint}>format, e.g. +91 followed by 10-digit mobile number</p>
              </div>
              <div>
                <label className={label}>Account SID</label>
                <input className={`${input} font-mono`} value={smsSetup.account_sid} onChange={(e) => setSmsSetup((p) => ({ ...p, account_sid: e.target.value }))} />
              </div>
              <div>
                <label className={label}>Auth Token</label>
                <SecretInput
                  mono
                  value={smsSetup.auth_token}
                  onChange={(e) => setSmsSetup((p) => ({ ...p, auth_token: e.target.value }))}
                  placeholder="Enter auth token"
                />
                {/* <p className={hint}>Leave blank to keep the saved auth token</p> */}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2 mt-5 pt-4 border-t theme-border-primary">
            <button type="button" className="btn btn-outline" onClick={loadSmsSetup} disabled={loadingSetup.sms}>
              <RefreshCw className="w-4 h-4" />Reload
            </button>
            {canConfigure ? (
              <button type="button" className="btn btn-primary" onClick={saveSmsSetup} disabled={savingSetup.sms || loadingSetup.sms}>
                {savingSetup.sms ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save SMS Setup
              </button>
            ) : null}
          </div>
        </div>
      )}

      {tab === 'email' && renderRecipientList('email', emails, loadingRecipients.email)}
      {tab === 'sms' && renderRecipientList('sms', sms, loadingRecipients.sms)}

      <Modal
        isOpen={!!modal}
        onClose={() => setModal(null)}
        title={modal?.type === 'email' ? `${modal?.mode === 'edit' ? 'Edit' : 'Add'} Email Recipient` : `${modal?.mode === 'edit' ? 'Edit' : 'Add'} SMS Recipient`}
        size="md"
      >
        <div className="space-y-4">
          <p className="text-xs theme-text-secondary">
            {modal?.type === 'email' ? 'This person will receive notification emails' : 'This phone number will receive SMS notifications'}
          </p>
          <div>
            <label className={label}>{modal?.type === 'email' ? 'Email Address' : 'Phone Number'}</label>
            <input
              className={input}
              placeholder={modal?.type === 'email' ? 'recipient@company.com' : '+91827XXXXXXX'}
              value={form.contact}
              onChange={(e) => setForm({ ...form, contact: e.target.value })}
            />
            {modal?.type === 'sms' && <p className={hint}> format: +91 then 10-digit number, e.g. +918273XXXXXX</p>}
          </div>
          <div>
            <label className={label}>Name</label>
            <input className={input} placeholder="e.g. John Doe" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <p className={hint}>Optional — defaults to email/phone if empty</p>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-outline" onClick={() => setModal(null)} disabled={savingRecipient}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={saveRecipient} disabled={savingRecipient}>
              {savingRecipient ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
              {modal?.mode === 'edit' ? 'Save' : 'Add Recipient'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
