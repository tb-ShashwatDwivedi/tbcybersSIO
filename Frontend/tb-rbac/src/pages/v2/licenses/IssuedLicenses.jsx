import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Table, Loader } from "@tb/cybersio-platform-shared";
import { getData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import { unwrapLicenseApi } from "./licenseUtils";
import { mapLicenseRowToProductForm } from "./ProductLicenseView";
import { licenseColumns } from "./licenseColumns";
import { API_NOTICE_TEXT_CLASS, parseApiErrorMessage } from "../../../utils/apiNotice";

export default function IssuedLicenses({
  refreshToken,
  onEdit,
  onView,
  onActivate,
  onDeactivate,
  licenseActionLoading,
  setProductLicenseIds,
  readOnly = false,
}) {
  const { tenantRevision, tenantId } = useRbacTenant();
  const [licenses, setLicenses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const load = useCallback(async () => {
    if (!tenantId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await getData(Endpoints.LICENSES);
      const body = unwrapLicenseApi(res);
      const list = Array.isArray(body?.licenses) ? body.licenses : [];
      setLicenses(list);
      setProductLicenseIds?.(list.map((l) => l.product_id ?? l.legacy_product_id));
    } catch (e) {
      setError(parseApiErrorMessage(e, "Failed to load product licenses"));
    } finally {
      setLoading(false);
    }
  }, [tenantId, setProductLicenseIds]);

  useEffect(() => {
    load();
  }, [load, tenantRevision, refreshToken]);

  const columns = useMemo(
    () =>
      licenseColumns({
        onView,
        onEdit: readOnly ? undefined : (row) => onEdit(mapLicenseRowToProductForm(row)),
        onActivate: readOnly ? undefined : onActivate,
        onDeactivate: readOnly ? undefined : onDeactivate,
        licenseActionLoading,
        readOnly,
      }),
    [onView, onEdit, onActivate, onDeactivate, licenseActionLoading, readOnly]
  );

  if (loading) {
    return (
      <div className="flex justify-center py-12">
        <Loader />
      </div>
    );
  }

  return (
    <div>
      {error ? <p className={`${API_NOTICE_TEXT_CLASS} mb-3`}>{error}</p> : null}
      <Table
        data={licenses}
        columns={columns}
        pagination
        max={50}
        total={licenses.length}
        dataLoading={false}
        showColumnSelector={false}
        showTotal
        totalLabel="Product licenses"
        emptyMessage="No product licenses for this tenant."
      />
    </div>
  );
}