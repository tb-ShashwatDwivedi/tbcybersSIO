import React, { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { Table, Loader } from "@tb/cybersio-platform-shared";
import { getData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import { unwrapLicenseApi } from "./licenseUtils";
import { mapLicenseRowToProductForm } from "./ProductLicenseView";
import { licenseColumns } from "./licenseColumns";

export default function IssuedLicenses({
  refreshToken,
  onEdit,
  onView,
  onActivate,
  onDeactivate,
  setProductLicenseIds,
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
      const msg = e?.response?.data?.message || "Failed to load product licenses";
      setError(msg);
      toast.error(msg);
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
        onEdit: (row) => onEdit(mapLicenseRowToProductForm(row)),
        onActivate,
        onDeactivate,
      }),
    [onView, onEdit, onActivate, onDeactivate]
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
      {error ? <p className="text-sm text-red-600 dark:text-red-400 mb-3">{error}</p> : null}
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
