import React from 'react'
import { FormInput, FormSelect } from '@tb/cybersio-platform-shared'

const statusOptions = [
  { label: 'Issued', value: 'issued' },
  { label: 'Active', value: 'active' },
  { label: 'Validated', value: 'validated' },
  { label: 'Expired', value: 'expired' },
  { label: 'Revoked', value: 'revoked' },
]

const parseDateTime = (value) => {
  if (!value) return null
  const parsed = new Date(value)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

const LICENSE_KEY_LENGTH = 16
const LICENSE_KEY_DISPLAY_MAX_LENGTH = 19
const sanitizeLicenseKey = (value = '') =>
  String(value).replace(/[^a-zA-Z0-9]/g, '').slice(0, LICENSE_KEY_LENGTH)
const formatLicenseKey = (value = '') =>
  sanitizeLicenseKey(value).match(/.{1,4}/g)?.join('-') || ''
const isValidLicenseKey = (value = '') =>
  value.length === LICENSE_KEY_LENGTH && /^[a-zA-Z0-9]+$/.test(value)


export function PlatformLicenseForm({
  values,
  onChange,
  onSubmit,
  loading,
}) {
  const startDate = parseDateTime(values.start_date)
  const endDate = parseDateTime(values.end_date)
  const hasInvalidDateRange = Boolean(startDate && endDate && endDate <= startDate)
  const normalizedLicenseKey = sanitizeLicenseKey(values.license_key || '')
  const hasInvalidLicenseKey = !isValidLicenseKey(normalizedLicenseKey)

  const handleSubmit = (e) => {
    if (hasInvalidDateRange || hasInvalidLicenseKey) {
      e.preventDefault()
      return
    }
    onSubmit(e)
  }

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <FormInput size="sm" type="number" min="0" label="Max Users *" value={values.max_users} onChange={(e) => onChange('max_users', e.target.value)} />
      <FormInput size="sm" type="number" min="1" label="Max Admins *" value={values.max_admins} onChange={(e) => onChange('max_admins', e.target.value)} />
      <FormInput size="sm" type="number" min="1" label="Max Assets *" value={values.max_assets} onChange={(e) => onChange('max_assets', e.target.value)} />
      <FormInput size="sm" type="datetime-local" label="Start Date" value={values.start_date} onChange={(e) => onChange('start_date', e.target.value)} />
      <div>
        <FormInput size="sm" type="datetime-local" label="End Date *" min={values.start_date || undefined} value={values.end_date} onChange={(e) => onChange('end_date', e.target.value)} />
        {hasInvalidDateRange && (
          <p className="mt-1 text-xs text-rose-500">End Date must be greater than Start Date.</p>
        )}
      </div>
      <div>
        <FormInput
          size="sm"
          label="License Key * (Alphanumeric, format XXXX-XXXX-XXXX-XXXX)"
          value={formatLicenseKey(values.license_key)}
          maxLength={LICENSE_KEY_DISPLAY_MAX_LENGTH}
          onChange={(e) => onChange('license_key', sanitizeLicenseKey(e.target.value))}
          placeholder="AB12-CD34-EF56-GH78"
        />
        {/* <p className="mt-1 text-xs theme-text-secondary">Only letters and numbers are allowed, maximum 15 characters.</p> */}
        {hasInvalidLicenseKey && (
          <p className="mt-1 text-xs text-rose-500">License Key must be 16 alphanumeric characters (shown as XXXX-XXXX-XXXX-XXXX).</p>
        )}
      </div>

      <FormSelect size="sm" label="Status" options={statusOptions} value={values.status} onChange={(e) => onChange('status', e.target.value)} />
      {/* <FormSelect label="Enforcement Mode" options={enforcementOptions} value={values.enforcement_mode} onChange={(e) => onChange('enforcement_mode', e.target.value)} /> */}
      <label className="md:col-span-2 flex items-center gap-3 rounded border border-gray-200 dark:border-gray-700 px-3 py-2">
        <input
          type="checkbox"
          checked={Boolean(values.mfa_capability)}
          onChange={(e) => onChange('mfa_capability', e.target.checked)}
          className="h-4 w-4 rounded border-gray-300 text-indigo-600 focus:ring-indigo-500"
        />
        <span className="text-sm text-gray-700 dark:text-gray-200">
          Enable MFA capability
        </span>
      </label>
      <div className="md:col-span-2">
        <button
          type="submit"
          disabled={loading || hasInvalidDateRange || hasInvalidLicenseKey}
          className="px-4 py-2 rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {loading ? 'Creating...' : 'Create Platform License'}
        </button>
      </div>
    </form>
  )
}

export function ProductLicenseForm({
  values,
  products,
  onChange,
  onSubmit,
  loading,
  isEdit = false,
}) {
  const selectedProduct = products.find((item) => item.value === (values.product_id || ''))
  const selectedProductName = (selectedProduct?.label || '').toUpperCase()
  const showEpsAndStorage = selectedProductName === 'TBSIEM' || selectedProductName === 'TBSYSLOG'
  const startDate = parseDateTime(values.start_date)
  const endDate = parseDateTime(values.end_date)
  const supportStartDate = parseDateTime(values.support_start_date)
  const supportEndDate = parseDateTime(values.support_end_date)
  const hasInvalidDateRange = Boolean(startDate && endDate && endDate <= startDate)
  const hasInvalidSupportDateRange = Boolean(
    supportStartDate && supportEndDate && supportEndDate <= supportStartDate
  )
  const normalizedLicenseKey = sanitizeLicenseKey(values.license_key || '')
  const hasInvalidLicenseKey = !isValidLicenseKey(normalizedLicenseKey)

  const handleSubmit = (e) => {
    if (hasInvalidDateRange || hasInvalidSupportDateRange || hasInvalidLicenseKey) {
      e.preventDefault()
      return
    }
    onSubmit(e)
  }

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
      <div className="md:col-span-2">
        <FormSelect
          size="sm"
          label="Product *"
          disabled={isEdit}
          options={products}
          value={values.product_id || ''}
          onChange={(e) => onChange('product_id', e.target.value)}
        />
      </div>
      <FormInput size="sm" disabled={isEdit} type="datetime-local" label="Start Date" value={values.start_date} onChange={(e) => onChange('start_date', e.target.value)} />
      <div>
        <FormInput size="sm" type="datetime-local" label="End Date *" min={values.start_date || undefined} value={values.end_date} onChange={(e) => onChange('end_date', e.target.value)} />
        {hasInvalidDateRange && (
          <p className="mt-1 text-xs text-rose-500">End Date must be greater than Start Date.</p>
        )}
      </div>
     
      {showEpsAndStorage && (
        <FormInput type="number" size="sm" min="0" label="EPS Value" value={values.eps_value} onChange={(e) => onChange('eps_value', e.target.value)} />
      )}
      {showEpsAndStorage && (
        <FormInput size="sm" label="Storage Value" value={values.storage_value} onChange={(e) => onChange('storage_value', e.target.value)} placeholder="In GB" />
      )}
      <div>
        <FormInput
          size="sm"
          disabled={isEdit}
          label="License Key * (Alphanumeric, format XXXX-XXXX-XXXX-XXXX)"
          value={formatLicenseKey(values.license_key)}
          maxLength={LICENSE_KEY_DISPLAY_MAX_LENGTH}
          onChange={(e) => onChange('license_key', sanitizeLicenseKey(e.target.value))}
          placeholder="AB12-CD34-EF56-GH78"
        />
        {/* <p className="mt-1 text-xs theme-text-secondary">Only letters and numbers are allowed, maximum 15 characters.</p> */}
        {hasInvalidLicenseKey && (
          <p className="mt-1 text-xs text-rose-500">License Key must be 16 alphanumeric characters (shown as XXXX-XXXX-XXXX-XXXX).</p>
        )}
      </div>
      {/* <FormInput type="number" min="0" label="Grace Days" value={values.grace_days} onChange={(e) => onChange('grace_days', e.target.value)} /> */}
      <FormSelect size="sm" label="Status" options={statusOptions} value={values.status} onChange={(e) => onChange('status', e.target.value)} />
      {/* <FormSelect label="Enforcement Mode" options={enforcementOptions} value={values.enforcement_mode} onChange={(e) => onChange('enforcement_mode', e.target.value)} /> */}
      <FormInput size="sm" disabled={isEdit} type="datetime-local" label="Support Start Date" value={values.support_start_date} onChange={(e) => onChange('support_start_date', e.target.value)} />
      <div>
        <FormInput size="sm" type="datetime-local" label="Support End Date" min={values.support_start_date || undefined} value={values.support_end_date} onChange={(e) => onChange('support_end_date', e.target.value)} />
        {hasInvalidSupportDateRange && (
          <p className="mt-1 text-xs text-rose-500">Support End Date must be greater than Support Start Date.</p>
        )}
      </div>
      
      <div className="md:col-span-2">
        <button
          type="submit"
          disabled={loading || hasInvalidDateRange || hasInvalidSupportDateRange || hasInvalidLicenseKey}
          className="px-4 py-2 rounded bg-indigo-600 text-white hover:bg-indigo-700 disabled:opacity-60"
        >
          {loading ? 'Saving...' : isEdit ? 'Update Product License' : 'Create Product License'}
        </button>
      </div>
    </form>
  )
}
