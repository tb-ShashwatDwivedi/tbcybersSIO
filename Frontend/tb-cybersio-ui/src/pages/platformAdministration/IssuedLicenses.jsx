import React from 'react'
import { Table, useFetchData, unwrapLicenseEnvelope } from '@tb/cybersio-platform-shared'
import { licenseHeaderCells } from '../../components/headerCells/LicenseHeaderCells'
import { mapLicenseRowToProductForm } from './ProductLicenseView'

function IssuedLicenses({
  licensesUrl,
  refresh,
  setIsEditLicenseModalOpen,
  setSelectedLicense,
  setProductLicenseIds = () => {},
  onViewLicense,
  onActivateLicense,
  onDeactivateLicense,
}) {
  const { data, loading, error } = useFetchData(licensesUrl, [refresh, licensesUrl])
  const licenses = React.useMemo(() => {
    const body = unwrapLicenseEnvelope(data)
    return Array.isArray(body?.licenses) ? body.licenses : []
  }, [data])

  React.useEffect(() => {
    setProductLicenseIds(
      licenses.map((license) => license.product_id ?? license.legacy_product_id)
    )
  }, [licenses, setProductLicenseIds])

  const handleEditLicense = (row) => {
    setIsEditLicenseModalOpen(true)
    setSelectedLicense(mapLicenseRowToProductForm(row))
  }

  return (
    <div>
      {error ? (
        <div className="text-sm text-red-600 dark:text-red-400 mb-3">{error}</div>
      ) : null}
      <Table
        data={licenses}
        columns={licenseHeaderCells(onViewLicense, handleEditLicense, onActivateLicense, onDeactivateLicense)}
        pagination
        max={50}
        total={licenses.length}
        dataLoading={loading}
        showColumnSelector={false}
        showTotal
        totalLabel="Total Licenses"
        emptyMessage="No licenses found."
      />
    </div>
  )
}

export default IssuedLicenses
