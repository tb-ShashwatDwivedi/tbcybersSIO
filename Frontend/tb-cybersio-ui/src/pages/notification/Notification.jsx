import React, { useState } from 'react'
import {
  Server, Mail, Phone, Key, MessageSquare, Paperclip, Zap, Save, Send,
  Settings, Pencil, Trash2, Plus,
} from 'lucide-react'
import { Modal } from '@tb/cybersio-platform-shared'
import Header from '../../components/header/Header'

const MAX = 10

const card = 'rounded-xl border theme-border-primary theme-bg-secondary p-5'
const label = 'block text-xs theme-text-secondary mb-1'
const input = 'w-full rounded-lg border theme-border-primary theme-bg-primary theme-text-primary px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-blue-500'
const hint = 'text-[11px] theme-text-tertiary mt-1'

const TABS = [
  { id: 'api', label: 'API Connection', icon: Server },
  { id: 'email', label: 'Email Recipients', icon: Mail, count: true },
  { id: 'sms', label: 'SMS Recipients', icon: Phone, count: true },
]

const INIT = {
  serverUrl: 'https://192.168.0.34',
  port: '9443',
  apiKey: 'cybersio-key-01-ChangeMe',
  emailEndpoint: '/notifications/emails',
  smsEndpoint: '/notifications/sms',
  subject: 'CyberSIO Security Alert',
  body: 'New security notification from CyberSIO. Please review the attached details.',
  priority: 'high',
  attachmentLimit: '25',
}

const INIT_EMAIL = [
  { id: 1, name: 'Devendra Singh', email: 'devendra.singh@tech-bridge.biz', active: true },
  { id: 2, name: 'SOC Team', email: 'soc@tech-bridge.biz', active: true },
  { id: 3, name: 'Security Ops', email: 'secops@tech-bridge.biz', active: true },
]

const INIT_SMS = [
  { id: 1, name: 'On-Call Engineer', phone: '+1-202-555-0142', active: true },
  { id: 2, name: 'SOC Manager', phone: '+1-202-555-0199', active: true },
]

function SectionHead({ icon: Icon, title, desc }) {
  return (
    <div className="flex items-start gap-3 mb-5">
      <div className="p-2 rounded-lg bg-blue-500/15 text-blue-400"><Icon className="w-5 h-5" /></div>
      <div>
        <h2 className="text-base font-semibold theme-text-primary">{title}</h2>
        <p className="text-xs theme-text-secondary">{desc}</p>
      </div>
    </div>
  )
}

function RecipientRow({ idx, icon: Icon, name, sub, active, onToggle, onEdit, onDelete }) {
  return (
    <div className="flex items-center gap-3 py-3 border-b theme-border-primary last:border-0">
      <span className="text-xs theme-text-tertiary w-4">{idx}</span>
      <div className="p-1.5 rounded-md bg-blue-500/15 text-blue-400"><Icon className="w-4 h-4" /></div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium theme-text-primary truncate">{name}</p>
        <p className="text-xs theme-text-secondary truncate">{sub}</p>
      </div>
      <label className="flex items-center gap-2 cursor-pointer shrink-0">
        <input type="checkbox" checked={active} onChange={onToggle} className="accent-emerald-500" />
        <span className={`text-xs ${active ? 'text-emerald-400' : 'theme-text-tertiary'}`}>{active ? 'Active' : 'Inactive'}</span>
      </label>
      <button type="button" onClick={onEdit} className="p-1 theme-text-secondary hover:theme-text-primary"><Pencil className="w-4 h-4" /></button>
      <button type="button" onClick={onDelete} className="p-1 theme-text-secondary hover:text-red-400"><Trash2 className="w-4 h-4" /></button>
    </div>
  )
}

export default function Notification() {
  const [tab, setTab] = useState('api')
  const [cfg, setCfg] = useState(INIT)
  const [emails, setEmails] = useState(INIT_EMAIL)
  const [sms, setSms] = useState(INIT_SMS)
  const [modal, setModal] = useState(null)
  const [form, setForm] = useState({ contact: '', name: '' })

  const set = (key) => (e) => setCfg({ ...cfg, [key]: e.target.value })
  const counts = { email: emails.length, sms: sms.length }

  const curl = `curl --location '${cfg.serverUrl}:${cfg.port}${cfg.emailEndpoint}' \\
--header 'X-API-Key: ${cfg.apiKey}' \\
--form 'to="${emails[0]?.email || ''}"' \\
--form 'subject="${cfg.subject}"' \\
--form 'body="${cfg.body}"' \\
--form 'priority="${cfg.priority}"'`

  const openAdd = (type) => { setForm({ contact: '', name: '' }); setModal({ type, mode: 'add' }) }
  const openEdit = (type, item) => { setForm({ contact: type === 'email' ? item.email : item.phone, name: item.name }); setModal({ type, mode: 'edit', id: item.id }) }

  const saveRecipient = () => {
    if (!form.contact.trim()) return
    const list = modal.type === 'email' ? emails : sms
    const setList = modal.type === 'email' ? setEmails : setSms
    const row = modal.type === 'email'
      ? { id: modal.id || Date.now(), name: form.name || form.contact, email: form.contact, active: true }
      : { id: modal.id || Date.now(), name: form.name || form.contact, phone: form.contact, active: true }
    if (modal.mode === 'edit') setList(list.map((r) => (r.id === modal.id ? row : r)))
    else if (list.length < MAX) setList([...list, row])
    setModal(null)
  }

  const deleteRecipient = (type, id) => {
    if (type === 'email') setEmails(emails.filter((r) => r.id !== id))
    else setSms(sms.filter((r) => r.id !== id))
  }

  const toggleActive = (type, id) => {
    const flip = (list) => list.map((r) => (r.id === id ? { ...r, active: !r.active } : r))
    if (type === 'email') setEmails(flip(emails))
    else setSms(flip(sms))
  }

  const stats = (list) => ({
    total: list.length,
    active: list.filter((r) => r.active).length,
    left: MAX - list.length,
  })

  return (
    <div className="space-y-4">
      <Header heading="Notifications" description="Configure notification API connection, email defaults, and recipients." />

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
            {count && <span className="text-[10px] px-1.5 py-0.5 rounded bg-black/20">{counts[id]}/{MAX}</span>}
          </button>
        ))}
      </div>

      {tab === 'api' && (
        <div className="space-y-4">
          <div className={card}>
            <SectionHead icon={Server} title="Notification API Connection" desc="Server endpoint for sending email and SMS notifications." />
            <div className="space-y-4">
              <div>
                <label className={label}>Server URL</label>
                <input className={input} value={cfg.serverUrl} onChange={set('serverUrl')} />
                <p className={hint}>The base URL of your CyberSIO notification server</p>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div><label className={label}>Port</label><input className={input} value={cfg.port} onChange={set('port')} /></div>
                <div>
                  <label className={label}>API Key</label>
                  <div className="relative"><Key className="absolute left-3 top-2.5 w-4 h-4 theme-text-tertiary" /><input type="password" className={`${input} pl-9`} value={cfg.apiKey} onChange={set('apiKey')} /></div>
                  <p className={hint}>The X-API-Key used to authenticate notification requests</p>
                </div>
              </div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div><label className={label}>Email Endpoint</label><div className="relative"><Mail className="absolute left-3 top-2.5 w-4 h-4 theme-text-tertiary" /><input className={`${input} pl-9`} value={cfg.emailEndpoint} onChange={set('emailEndpoint')} /></div></div>
                <div><label className={label}>SMS Endpoint</label><div className="relative"><MessageSquare className="absolute left-3 top-2.5 w-4 h-4 theme-text-tertiary" /><input className={`${input} pl-9`} value={cfg.smsEndpoint} onChange={set('smsEndpoint')} /></div></div>
              </div>
            </div>
            <div className="flex justify-end gap-2 mt-5 pt-4 border-t theme-border-primary">
              <button type="button" className="btn btn-outline"><Zap className="w-4 h-4" />Test Connection</button>
              <button type="button" className="btn btn-primary"><Save className="w-4 h-4" />Save Settings</button>
            </div>
          </div>

          <div className={card}>
            <SectionHead icon={Mail} title="Default Email Settings" desc="Default values used when sending notification emails." />
            <div className="space-y-4">
              <div><label className={label}>Default Subject</label><input className={`${input} font-mono`} value={cfg.subject} onChange={set('subject')} /><p className={hint}>The subject line applied to outgoing notification emails</p></div>
              <div><label className={label}>Default Body</label><textarea rows={3} className={`${input} font-mono resize-none`} value={cfg.body} onChange={set('body')} /></div>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className={label}>Default Priority</label>
                  <select className={input} value={cfg.priority} onChange={set('priority')}>
                    <option value="low">Low</option><option value="normal">Normal</option><option value="high">High</option>
                  </select>
                </div>
                <div>
                  <label className={label}>Attachment Size Limit (MB)</label>
                  <div className="relative"><Paperclip className="absolute left-3 top-2.5 w-4 h-4 theme-text-tertiary" /><input className={`${input} pl-9`} value={cfg.attachmentLimit} onChange={set('attachmentLimit')} /></div>
                  <p className={hint}>Maximum total attachment size per email</p>
                </div>
              </div>
            </div>
            <div className="flex justify-between gap-2 mt-5 pt-4 border-t theme-border-primary">
              <button type="button" className="btn btn-outline"><Send className="w-4 h-4" />Send Test Email</button>
              <button type="button" className="btn btn-primary"><Save className="w-4 h-4" />Save Defaults</button>
            </div>
          </div>

          <div className={card}>
            <SectionHead icon={Settings} title="API Request Preview" desc="How your configuration maps to the notification API call." />
            <pre className="rounded-lg bg-black/40 p-4 text-xs font-mono overflow-x-auto text-emerald-400 whitespace-pre-wrap">{curl}</pre>
          </div>
        </div>
      )}

      {tab === 'email' && (
        <div className="space-y-4">
          <div className={`${card} flex flex-wrap items-center justify-between gap-4`}>
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-xl bg-blue-500/15 text-blue-400"><Mail className="w-6 h-6" /></div>
              <div><h2 className="font-semibold theme-text-primary">Email Recipients</h2><p className="text-xs theme-text-secondary">People who will receive notification emails via the API</p></div>
            </div>
            <div className="flex gap-6 text-center">
              {['total', 'active', 'left'].map((k, i) => {
                const s = stats(emails)
                const val = k === 'total' ? s.total : k === 'active' ? s.active : s.left
                return <div key={k}><p className={`text-xl font-bold ${i === 1 ? 'text-emerald-400' : 'theme-text-primary'}`}>{val}</p><p className="text-[10px] theme-text-secondary capitalize">{k === 'left' ? 'Slots Left' : k}</p></div>
              })}
            </div>
          </div>
          <div className={card}>
            <div className="flex items-center justify-between mb-4">
              <div><h3 className="text-sm font-semibold theme-text-primary flex items-center gap-2"><Mail className="w-4 h-4" />Recipient List</h3><p className="text-xs theme-text-secondary">{emails.length} of {MAX} email recipients configured</p></div>
              <button type="button" className="btn btn-primary" disabled={emails.length >= MAX} onClick={() => openAdd('email')}><Plus className="w-4 h-4" />Add Recipient</button>
            </div>
            {emails.map((r, i) => (
              <RecipientRow key={r.id} idx={i + 1} icon={Mail} name={r.name} sub={r.email} active={r.active}
                onToggle={() => toggleActive('email', r.id)} onEdit={() => openEdit('email', r)} onDelete={() => deleteRecipient('email', r.id)} />
            ))}
          </div>
        </div>
      )}

      {tab === 'sms' && (
        <div className="space-y-4">
          <div className={`${card} flex flex-wrap items-center justify-between gap-4`}>
            <div className="flex items-center gap-3">
              <div className="p-3 rounded-xl bg-blue-500/15 text-blue-400"><Phone className="w-6 h-6" /></div>
              <div><h2 className="font-semibold theme-text-primary">SMS Recipients</h2><p className="text-xs theme-text-secondary">Phone numbers that will receive SMS notifications via the API</p></div>
            </div>
            <div className="flex gap-6 text-center">
              {['total', 'active', 'left'].map((k, i) => {
                const s = stats(sms)
                const val = k === 'total' ? s.total : k === 'active' ? s.active : s.left
                return <div key={k}><p className={`text-xl font-bold ${i === 1 ? 'text-emerald-400' : 'theme-text-primary'}`}>{val}</p><p className="text-[10px] theme-text-secondary capitalize">{k === 'left' ? 'Slots Left' : k}</p></div>
              })}
            </div>
          </div>
          <div className={card}>
            <div className="flex items-center justify-between mb-4">
              <div><h3 className="text-sm font-semibold theme-text-primary flex items-center gap-2"><Phone className="w-4 h-4" />Phone Number List</h3><p className="text-xs theme-text-secondary">{sms.length} of {MAX} SMS recipients configured</p></div>
              <button type="button" className="btn btn-primary" disabled={sms.length >= MAX} onClick={() => openAdd('sms')}><Plus className="w-4 h-4" />Add Recipient</button>
            </div>
            {sms.map((r, i) => (
              <RecipientRow key={r.id} idx={i + 1} icon={Phone} name={r.name} sub={r.phone} active={r.active}
                onToggle={() => toggleActive('sms', r.id)} onEdit={() => openEdit('sms', r)} onDelete={() => deleteRecipient('sms', r.id)} />
            ))}
            <div className="flex justify-end mt-4 pt-4 border-t theme-border-primary">
              <button type="button" className="btn btn-primary"><Save className="w-4 h-4" />Save Recipients</button>
            </div>
          </div>
        </div>
      )}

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
              placeholder={modal?.type === 'email' ? 'recipient@company.com' : '+1-202-555-0142'}
              value={form.contact}
              onChange={(e) => setForm({ ...form, contact: e.target.value })}
            />
            {modal?.type === 'sms' && <p className={hint}>Include country code, e.g. +1 for US</p>}
          </div>
          <div>
            <label className={label}>Display Name (optional)</label>
            <input className={input} placeholder="e.g. Devendra Singh, SOC Team" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="btn btn-outline" onClick={() => setModal(null)}>Cancel</button>
            <button type="button" className="btn btn-primary" onClick={saveRecipient}>Add Recipient</button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
