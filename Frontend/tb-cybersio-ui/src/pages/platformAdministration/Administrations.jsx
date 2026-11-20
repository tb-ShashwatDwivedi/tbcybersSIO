import React from 'react'
import toast from 'react-hot-toast'
import Header from '../../components/header/Header'
import { getData, postData, patchData } from '../../components/api/fetchApi'
import { PlatformLicenseForm, ProductLicenseForm } from './LicenseForms'
import IssuedLicenses from './IssuedLicenses'
import ProductLicenseView from './ProductLicenseView'
import { getDefaultProductFieldValues } from './licenseProductFields'
import {
  useFetchData,
  Loader,
  Modal,
  confirmModal,
  getLicenseAdminApi,
  resolveLicenseTenantId,
  useSharedUser,
  withLicenseTenantQuery,
} from '@tb/cybersio-platform-shared'

/** ISO / date string -> value for <input type="datetime-local" /> in browser local time */
export const toDateTimeLocalValue = (value) => {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** datetime-local wall time in the browser TZ -> UTC ISO for the API */
export const localDateTimeInputToUtcIso = (value) => {
  if (value == null || value === '') return value
  const s = String(value).trim()
  if (/[zZ]$/.test(s) || /[+-]\d{2}:\d{2}$/.test(s)) {
    const d = new Date(s)
    return Number.isNaN(d.getTime()) ? value : d.toISOString()
  }
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/)
  if (!m) return value
  const local = new Date(
    Number(m[1]),
    Number(m[2]) - 1,
    Number(m[3]),
    Number(m[4]),
    Number(m[5]),
    Number(m[6] || 0),
    0
  )
  if (Number.isNaN(local.getTime())) return value
  return local.toISOString()
}

const extractPlatformLicense = (payload) => {
  if (!payload || typeof payload !== 'object') return null
  if (payload.license && typeof payload.license === 'object') return payload.license
  if (payload.data?.license && typeof payload.data.license === 'object') return payload.data.license
  if (
    payload.data &&
    typeof payload.data === 'object' &&
    !Array.isArray(payload.data) &&
    (payload.data.license_key != null || payload.data.end_date != null)
  ) {
    return payload.data
  }
  if (payload.license_key != null || payload.end_date != null) return payload
  return null
}

const mapLicenseToPlatformForm = (lic) => ({
  license_key: lic.license_key != null ? String(lic.license_key) : '',
  end_date: toDateTimeLocalValue(lic.end_date),
  start_date: toDateTimeLocalValue(lic.start_date),
  max_admins: lic.max_admins != null ? String(lic.max_admins) : '',
  max_users: lic.max_users != null ? String(lic.max_users) : '',
  max_assets: lic.max_assets != null ? String(lic.max_assets) : '',
  status: lic.status || 'active',
  mfa_capability:
    lic?.metadata?.mfa_capability === true ||
    lic?.metadata?.mfa_capability === 'true',
})

const toPositiveIntOrUndefined = (value) => {
  if (value === '' || value === null || value === undefined) return undefined
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed <= 0) return undefined
  return Math.floor(parsed)
}

const toNonNegativeIntOrUndefined = (value) => {
  if (value === '' || value === null || value === undefined) return undefined
  const parsed = Number(value)
  if (!Number.isFinite(parsed) || parsed < 0) return undefined
  return Math.floor(parsed)
}

const PRODUCT_PAYLOAD_KEYS = [
  'eps_value',
  'storage_value',
  'max_soc_analyst_users',
  'max_enterprise_users',
  'max_enterprise_entities',
  'max_enterprise_applications',
  'max_devices',
  'itdr_capability',
  'password_vault_capability',
  'mfa_capability',
  'aaa_capability',
  'captive_portal_capability',
  'va_capability',
]

const buildProductLicensePayload = (form) => {
  const payload = {
    product_id: Number(form.product_id),
    license_key: String(form.license_key || '').replace(/[^a-zA-Z0-9]/g, '').toUpperCase(),
    end_date: localDateTimeInputToUtcIso(form.end_date),
    start_date: localDateTimeInputToUtcIso(form.start_date),
  }

  if (form.support_start_date) {
    payload.support_start_date = localDateTimeInputToUtcIso(form.support_start_date)
  } else if (form.support_start_date === '') {
    payload.support_start_date = null
  }

  if (form.support_end_date) {
    payload.support_end_date = localDateTimeInputToUtcIso(form.support_end_date)
  } else if (form.support_end_date === '') {
    payload.support_end_date = null
  }

  PRODUCT_PAYLOAD_KEYS.forEach((key) => {
    if (form[key] === '' || form[key] == null) return
    if (key.endsWith('_capability')) {
      payload[key] = form[key]
    } else {
      const parsed = toPositiveIntOrUndefined(form[key])
      if (parsed != null) payload[key] = parsed
    }
  })

  return payload
}

const defaultPlatformForm = {
  end_date: '',
  start_date: '',
  max_users: '',
  max_admins: '',
  max_assets: '',
  status: 'active',
  license_key: '',
  max_admins: '',
  mfa_capability: false,
}

const defaultProductForm = {
  product_id: '',
  end_date: '',
  start_date: '',
  license_key: '',
  support_start_date: '',
  support_end_date: '',
  ...getDefaultProductFieldValues(''),
}

function Administrations() {
  const { user, user_info } = useSharedUser()
  const licenseTenantId = React.useMemo(
    () => resolveLicenseTenantId(user, user_info),
    [user, user_info],
  )
  const [licenseApi, setLicenseApi] = React.useState(null)
  const [refreshProductLicenses, setRefreshProductLicenses] = React.useState(false)
  const [refreshPlatformLicense, setRefreshPlatformLicense] = React.useState(false)

  React.useEffect(() => {
    let active = true
    getLicenseAdminApi()
      .then((paths) => {
        if (active) setLicenseApi(paths)
      })
      .catch(() => {
        if (active) setLicenseApi(null)
      })
    return () => {
      active = false
    }
  }, [])

  const platformLicenseUrl = React.useMemo(() => {
    if (!licenseApi?.GET_PLATFORM_LICENSE) return null
    return withLicenseTenantQuery(
      licenseApi.GET_PLATFORM_LICENSE,
      licenseTenantId,
      { method: 'GET' },
    )
  }, [licenseApi, licenseTenantId])
  const issuedLicensesUrl = React.useMemo(() => {
    if (!licenseApi?.GET_ALL_LICENSES) return null
    return withLicenseTenantQuery(licenseApi.GET_ALL_LICENSES, licenseTenantId, { method: 'GET' })
  }, [licenseApi, licenseTenantId])
  const { loading: loadingPlatformLicense, data: platformLicense, error: errorPlatformLicense } = useFetchData(
    platformLicenseUrl,
    [refreshPlatformLicense, platformLicenseUrl]
  )
  const [activeTab, setActiveTab] = React.useState('platform')
  const [products, setProducts] = React.useState([])
  const [submittingPlatform, setSubmittingPlatform] = React.useState(false)
  const [submittingProduct, setSubmittingProduct] = React.useState(false)
  const [isAddProductModalOpen, setIsAddProductModalOpen] = React.useState(false)
  const [isViewModalOpen, setIsViewModalOpen] = React.useState(false)
  const [platformForm, setPlatformForm] = React.useState(defaultPlatformForm)
  const [productForm, setProductForm] = React.useState(defaultProductForm)
  const [selectedLicense, setSelectedLicense] = React.useState(null)
  const [viewLicense, setViewLicense] = React.useState(null)
  const [alreadyAddedProductLicenseIds, setAlreadyAddedProductLicenseIds] = React.useState([])
  const currentProductForm = selectedLicense || productForm
  const existingPlatformLicense = React.useMemo(
    () => extractPlatformLicense(platformLicense),
    [platformLicense]
  )

  
  React.useEffect(() => {
    if (loadingPlatformLicense || errorPlatformLicense) return
    const lic = extractPlatformLicense(platformLicense)
    if (!lic || (lic.license_key == null && lic.end_date == null)) return
    setPlatformForm({ ...defaultPlatformForm, ...mapLicenseToPlatformForm(lic) })
  }, [platformLicense, loadingPlatformLicense, errorPlatformLicense])

  const productOptions = React.useMemo(() => {
    const baseProducts = selectedLicense
      ? products
      : products.filter((item) => {
          const itemId = Number(item?.product_id ?? item?.id)
          return !alreadyAddedProductLicenseIds.some((id) => Number(id) === itemId)
        })

    return baseProducts
      .map((item) => ({
        value: String(item?.legacy_product_id ?? item?.product_id ?? item?.id ?? ''),
        label: item?.product_name || item?.name || `Product ${item?.legacy_product_id ?? item?.product_id ?? item?.id}`,
      }))
      .filter((item) => item.value)
  }, [products, alreadyAddedProductLicenseIds, selectedLicense])

  const fetchProducts = React.useCallback(async () => {
    if (!licenseApi?.LICENSE_PRODUCTS) return
    try {
      const response = await getData(licenseApi.LICENSE_PRODUCTS)
      const list = Array.isArray(response?.products) ? response.products : (Array.isArray(response) ? response : [])
      setProducts(list)
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to fetch products')
    }
  }, [licenseApi])

  React.useEffect(() => {
    fetchProducts()
  }, [fetchProducts])

  const buildPlatformPayload = (form) => ({
    end_date: localDateTimeInputToUtcIso(form.end_date),
    max_users: toNonNegativeIntOrUndefined(form.max_users),
    max_assets: toNonNegativeIntOrUndefined(form.max_assets),
    max_admins: toNonNegativeIntOrUndefined(form.max_admins),
    start_date: localDateTimeInputToUtcIso(form.start_date),
    status: form.status || undefined,
    license_key: form.license_key.trim(),
    metadata: {
      mfa_capability: Boolean(form.mfa_capability),
    },
  })

  const savePlatformLicense = async (form, successMessage) => {
    const payload = buildPlatformPayload(form)
    setSubmittingPlatform(true)
    await postData(
      withLicenseTenantQuery(licenseApi.CREATE_PLATFORM_LICENSE, licenseTenantId, { method: 'POST' }),
      payload,
    )
    if (successMessage) {
      toast.success(successMessage)
    }
    setRefreshPlatformLicense((v) => !v)
  }

  const handlePlatformChange = async (key, value) => {
    const nextForm = { ...platformForm, [key]: value }
    setPlatformForm(nextForm)

    // For existing platform licenses, persist MFA toggle immediately.
    if (
      key === 'mfa_capability' &&
      existingPlatformLicense?.license_key &&
      nextForm.end_date &&
      nextForm.max_users !== '' &&
      nextForm.max_assets !== ''
    ) {
      try {
        await savePlatformLicense(nextForm, 'MFA capability updated')
      } catch (error) {
        toast.error(error?.response?.data?.message || 'Failed to update MFA capability')
      } finally {
        setSubmittingPlatform(false)
      }
    }
  }

  const handleProductChange = (key, value) => {
    if (selectedLicense) {
      setSelectedLicense((prev) => ({ ...prev, [key]: value }))
      return
    }
    setProductForm((prev) => ({ ...prev, [key]: value }))
  }

  const handleCreatePlatformLicense = async (e) => {
    e.preventDefault()
    try {
      if (!platformForm.end_date) return toast.error('End date is required')
      if (platformForm.max_users === '' || platformForm.max_assets === '') return toast.error('Max users and max assets are required')
      await savePlatformLicense(platformForm, 'Platform license saved')
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to create platform license')
    } finally {
      setSubmittingPlatform(false)
    }
  }

  const handleCreateProductLicenses = async (e) => {
    e.preventDefault()
    try {
      if (!currentProductForm.product_id) return toast.error('Select a product')
      if (!currentProductForm.license_key?.trim() && !selectedLicense) return toast.error('License key is required')
      if (!currentProductForm.end_date) return toast.error('End date is required')
      // if (!currentProductForm.support_start_date || !currentProductForm.support_end_date) {
      //   return toast.error('Support start and end dates are required')
      // }

      const payload = buildProductLicensePayload(currentProductForm)

      setSubmittingProduct(true)
      if (selectedLicense) {
        const { license_key, product_id, ...updatePayload } = payload
        await patchData(
          withLicenseTenantQuery(
            licenseApi.UPDATE_PRODUCT_LICENSES(selectedLicense.id),
            licenseTenantId,
            { method: 'PATCH' },
          ),
          updatePayload,
        )
      } else {
        await postData(
          withLicenseTenantQuery(licenseApi.CREATE_PRODUCT_LICENSES, licenseTenantId, { method: 'POST' }),
          payload,
        )
      }

      toast.success(selectedLicense ? 'Product license updated successfully' : 'Product license created successfully')
      setProductForm(defaultProductForm)
      setSelectedLicense(null)
      setRefreshProductLicenses((v) => !v)
      setIsAddProductModalOpen(false)
    } catch (error) {
      console.log("error", error)
      const message = error?.response?.data?.message
        || error?.response?.data?.error?.message
        || error?.response?.data?.errors?.[0]?.msg
        || error?.message
        || 'Failed to save product license'
      toast.error(message || 'Failed to save product license')
    } finally {
      setSubmittingProduct(false)
    }
  }

  const handleViewLicense = (row) => {
    setViewLicense(row)
    setIsViewModalOpen(true)
  }

  const handleActivateLicense = async (row) => {
    const confirmed = await confirmModal(
      'Activate license?',
      'Are you sure you want to activate this license?'
    )
    if (!confirmed?.isConfirmed) return

    try {
      const licenseId = row.license_id ?? row.id
      await patchData(
        withLicenseTenantQuery(
          licenseApi.ACTIVATE_PRODUCT_LICENSE(licenseId),
          licenseTenantId,
          { method: 'PATCH' },
        ),
        {},
      )
      toast.success('License activated')
      setRefreshProductLicenses((v) => !v)
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to activate license')
    }
  }

  const handleDeactivateLicense = async (row) => {
    const confirmed = await confirmModal(
      'Deactivate license?',
      'Are you sure you want to deactivate this license?'
    )
    if (!confirmed?.isConfirmed) return

    try {
      const licenseId = row.license_id ?? row.id
      await patchData(
        withLicenseTenantQuery(
          licenseApi.DEACTIVATE_PRODUCT_LICENSE(licenseId),
          licenseTenantId,
          { method: 'PATCH' },
        ),
        {},
      )
      toast.success('License deactivated')
      setRefreshProductLicenses((v) => !v)
    } catch (error) {
      toast.error(error?.response?.data?.message || 'Failed to deactivate license')
    }
  }

  if (!licenseApi) {
    return (
      <div className="flex justify-center py-12">
        <Loader />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <Header heading="Platform Administration" description="Create platform and product licenses." />
      <div className="flex items-center gap-2">
        <button
          onClick={() => setActiveTab('platform')}
          className={`px-3 py-2 rounded text-sm ${activeTab === 'platform' ? 'bg-indigo-600 text-white' : 'bg-gray-100 dark:bg-gray-800'}`}
        >
          Platform License
        </button>
        <button
          onClick={() => setActiveTab('issued')}
          className={`px-3 py-2 rounded text-sm ${activeTab === 'issued' ? 'bg-indigo-600 text-white' : 'bg-gray-100 dark:bg-gray-800'}`}
        >
          Product Licenses
        </button>
        {activeTab === 'issued' && (
          <button
            onClick={() => {
              setSelectedLicense(null)
              setProductForm(defaultProductForm)
              setIsAddProductModalOpen(true)
            }}
            className="ml-auto px-3 py-2 rounded text-sm bg-indigo-600 text-white hover:bg-indigo-700"
          >
            Add Product
          </button>
        )}
      </div>

      <div className="rounded-lg border border-gray-200 dark:border-gray-800 p-4">
        {activeTab === 'platform' && loadingPlatformLicense && (
          <div className="flex justify-center py-12">
            <Loader />
          </div>
        )}
        {activeTab === 'platform' && !loadingPlatformLicense && (
          <PlatformLicenseForm
            values={platformForm}
            onChange={handlePlatformChange}
            onSubmit={handleCreatePlatformLicense}
            loading={submittingPlatform}
          />
        )}
        {activeTab === 'issued' && (
          <IssuedLicenses
            licensesUrl={issuedLicensesUrl}
            refresh={refreshProductLicenses}
            setIsEditLicenseModalOpen={setIsAddProductModalOpen}
            setSelectedLicense={setSelectedLicense}
            setProductLicenseIds={setAlreadyAddedProductLicenseIds}
            onViewLicense={handleViewLicense}
            onActivateLicense={handleActivateLicense}
            onDeactivateLicense={handleDeactivateLicense}
          />
        )}
      </div>

      <Modal
        isOpen={isAddProductModalOpen}
        onClose={() => {
          setIsAddProductModalOpen(false)
          setSelectedLicense(null)
        }}
        title={selectedLicense ? 'Edit Product License' : 'Add Product License'}
        size="lg"
      >
        <ProductLicenseForm
          isEdit={Boolean(selectedLicense)}
          values={currentProductForm}
          products={productOptions}
          onChange={handleProductChange}
          onSubmit={handleCreateProductLicenses}
          loading={submittingProduct}
        />
      </Modal>

      <Modal
        isOpen={isViewModalOpen}
        onClose={() => {
          setIsViewModalOpen(false)
          setViewLicense(null)
        }}
        title="View Product License"
        size="lg"
      >
        <ProductLicenseView license={viewLicense} />
      </Modal>
    </div>
  )
}

export default Administrations
