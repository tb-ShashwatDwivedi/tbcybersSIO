import React from 'react'
import { Table, useFetchData } from '@tb/cybersio-platform-shared'
import toast from 'react-hot-toast'
import { API } from '../../components/api/main'
import { licenseHeaderCells } from '../../components/headerCells/LicenseHeaderCells'
import { toDateTimeLocalValue } from './Administrations'



const mapLicenseRowToProductForm = (row) => ({
  product_id: row?.product_id != null ? String(row.product_id) : '',
  license_key: row?.license_key != null ? String(row.license_key) : '',
  end_date: toDateTimeLocalValue(row?.end_date),
  start_date: toDateTimeLocalValue(row?.start_date),
  status: row?.status || 'active',
  eps_value: row?.eps_value != null ? String(row.eps_value) : '0',
  storage_value: row?.storage_value != null ? String(row.storage_value) : '',
  support_start_date: toDateTimeLocalValue(row?.support_start_date),
  support_end_date: toDateTimeLocalValue(row?.support_end_date),
  id: row?.license_id,
})

function IssuedLicenses({ refresh , setIsEditLicenseModalOpen , setSelectedLicense , setProductLicenseIds =() => {} }) {
  const { data, loading, error } = useFetchData(API.GET_MY_LICENSES, [refresh])
  const licenses = React.useMemo(
    () => (Array.isArray(data?.licenses) ? data.licenses : []),
    [data]
  )
  
  React.useEffect(() => {
    setProductLicenseIds(licenses.map(license => license.product_id))
  }, [licenses])

  const handleEditLicense = (row) => {
    setIsEditLicenseModalOpen(true)
    setSelectedLicense(mapLicenseRowToProductForm(row))
  }

  const handleDeleteLicense = (row) => {
    
    
  }

  return (
    <div>
      {error ? (
        <div className="text-sm text-red-600 dark:text-red-400 mb-3">{error}</div>
      ) : null}
      <Table
        data={licenses}
        columns={licenseHeaderCells(handleEditLicense, handleDeleteLicense)}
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