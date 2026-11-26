import React, { useCallback, useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { parseApiErrorMessage, recordApiError } from "../../../utils/apiNotice";
import FormApiNotice from "../../../components/FormApiNotice";
import { Plus } from "lucide-react";
import { Loader, Modal, confirmModal, canManageLicenses, useSharedUser as useUser } from "@tb/cybersio-platform-shared";
import PageHeader from "../common/PageHeader";
import { getData, postData, patchData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";
import { useRbacTenant } from "../../../context/RbacTenantContext";
import { PlatformLicenseForm, ProductLicenseForm } from "./LicenseForms";
import IssuedLicenses from "./IssuedLicenses";
import ProductLicenseView from "./ProductLicenseView";
import {
  buildProductLicensePayload,
  defaultPlatformForm,
  defaultProductForm,
  extractPlatformLicense,
  mapLicenseToPlatformForm,
  toNonNegativeIntOrUndefined,
  localDateTimeInputToUtcIso,
  unwrapLicenseApi,
} from "./licenseUtils";

export default function Licenses() {
  const [apiNotice, setApiNotice] = useState("");
  const { user, user_info } = useUser();
  const sessionUser = user || user_info;
  const licenseReadOnly = !canManageLicenses(sessionUser);
  const { tenantRevision, tenantId, tenantName } = useRbacTenant();
  const [activeTab, setActiveTab] = useState("platform");
  const [platformForm, setPlatformForm] = useState(defaultPlatformForm);
  const [productForm, setProductForm] = useState(defaultProductForm);
  const [products, setProducts] = useState([]);
  const [alreadyAddedProductIds, setAlreadyAddedProductIds] = useState([]);
  const [loadingPlatform, setLoadingPlatform] = useState(true);
  const [submittingPlatform, setSubmittingPlatform] = useState(false);
  const [submittingProduct, setSubmittingProduct] = useState(false);
  const [productRefresh, setProductRefresh] = useState(0);
  const [productModalOpen, setProductModalOpen] = useState(false);
  const [viewModalOpen, setViewModalOpen] = useState(false);
  const [selectedLicense, setSelectedLicense] = useState(null);
  const [viewLicense, setViewLicense] = useState(null);
  const [licenseActionLoading, setLicenseActionLoading] = useState(null);
  const currentProductForm = selectedLicense || productForm;

  const loadPlatform = useCallback(async () => {
    if (!tenantId) return;
    setLoadingPlatform(true);
    try {
      const res = await getData(Endpoints.LICENSE_PLATFORM);
      const lic = extractPlatformLicense(res);
      if (lic) {
        setPlatformForm({ ...defaultPlatformForm, ...mapLicenseToPlatformForm(lic) });
      } else {
        setPlatformForm(defaultPlatformForm);
      }
    } catch (e) {
      if (e?.response?.status !== 404) {
        recordApiError(setApiNotice, e, "Failed to load platform license");
      }
      setPlatformForm(defaultPlatformForm);
    } finally {
      setLoadingPlatform(false);
    }
  }, [tenantId]);

  const loadProducts = useCallback(async () => {
    try {
      const res = await getData(Endpoints.LICENSE_PRODUCTS);
      const body = unwrapLicenseApi(res);
      const list = Array.isArray(body?.products) ? body.products : [];
      setProducts(list);
    } catch (e) {
      recordApiError(setApiNotice, e, "Failed to load products");
    }
  }, []);

  useEffect(() => {
    loadPlatform();
    loadProducts();
  }, [loadPlatform, loadProducts, tenantRevision]);

  const productOptions = useMemo(() => {
    const base = selectedLicense
      ? products
      : products.filter((item) => {
          const id = Number(item?.legacy_product_id ?? item?.product_id);
          return !alreadyAddedProductIds.some((x) => Number(x) === id);
        });
    return base
      .map((item) => ({
        value: String(item?.legacy_product_id ?? item?.product_id ?? ""),
        label: item?.name || item?.product_name || `Product ${item?.legacy_product_id ?? ""}`,
      }))
      .filter((item) => item.value);
  }, [products, alreadyAddedProductIds, selectedLicense]);

  const buildPlatformPayload = (form) => ({
    end_date: localDateTimeInputToUtcIso(form.end_date),
    max_users: toNonNegativeIntOrUndefined(form.max_users),
    max_assets: toNonNegativeIntOrUndefined(form.max_assets),
    max_admins: toNonNegativeIntOrUndefined(form.max_admins),
    start_date: localDateTimeInputToUtcIso(form.start_date),
    status: form.status || undefined,
    license_key: form.license_key.trim(),
    metadata: { mfa_capability: Boolean(form.mfa_capability) },
  });

  const savePlatform = async (form, message) => {
    await postData(Endpoints.LICENSE_PLATFORM, buildPlatformPayload(form));
    if (message) toast.success(message);
    await loadPlatform();
  };

  const handlePlatformSubmit = async (e) => {
    e.preventDefault();
    if (!platformForm.end_date) return toast.error("End date is required");
    if (platformForm.max_users === "" || platformForm.max_assets === "") {
      return toast.error("Max users and max assets are required");
    }
    setSubmittingPlatform(true);
    try {
      await savePlatform(platformForm, "Platform license saved");
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to save platform license");
    } finally {
      setSubmittingPlatform(false);
    }
  };

  const handleProductSubmit = async (e) => {
    e.preventDefault();
    const form = currentProductForm;
    if (!form.product_id) return toast.error("Select a product");
    if (!form.license_key?.trim() && !selectedLicense) return toast.error("License key is required");
    if (!form.end_date) return toast.error("End date is required");

    setSubmittingProduct(true);
    try {
      const payload = buildProductLicensePayload(form);
      if (selectedLicense?.id) {
        const { license_key, product_id, ...updatePayload } = payload;
        await patchData(Endpoints.licenseRenew(selectedLicense.id), updatePayload);
        toast.success("Product license updated");
      } else {
        await postData(Endpoints.LICENSE_PRODUCTS, payload);
        toast.success("Product license created");
      }
      setProductForm(defaultProductForm);
      setSelectedLicense(null);
      setProductModalOpen(false);
      setProductRefresh((n) => n + 1);
    } catch (err) {
      recordApiError(setApiNotice, err, "Failed to save product license");
    } finally {
      setSubmittingProduct(false);
    }
  };

  const patchLicenseAction = async (row, pathFn, successMsg, action) => {
    const id = row.license_id ?? row.id;
    if (!id) return;
    setLicenseActionLoading({ id, action });
    try {
      await patchData(pathFn(id), {});
      setApiNotice("");
      toast.success(successMsg);
      setProductRefresh((n) => n + 1);
    } catch (err) {
      toast.error(parseApiErrorMessage(err, "Action failed"));
    } finally {
      setLicenseActionLoading(null);
    }
  };

  const tenantHint = tenantName || tenantId || "current tenant";

  return (
    <div className="space-y-6 p-4 md:p-6">
      <FormApiNotice message={apiNotice} className="mb-3" />
      <PageHeader
        title="Licenses"
        description={
          licenseReadOnly
            ? `Platform and product entitlements for ${tenantHint} (read-only).`
            : `Platform and product entitlements for ${tenantHint}. Use the tenant selector in the header to manage another tenant.`
        }
        action={
          !licenseReadOnly && activeTab === "products" ? (
            <button
              type="button"
              onClick={() => {
                setSelectedLicense(null);
                setProductForm(defaultProductForm);
                setProductModalOpen(true);
              }}
              className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-sm font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900"
            >
              <Plus className="h-4 w-4" />
              Issue product license
            </button>
          ) : null
        }
      />

      <div className="flex gap-2 border-b border-slate-200 dark:border-slate-700 pb-2">
        {["platform", "products"].map((tab) => (
          <button
            key={tab}
            type="button"
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-sm font-medium rounded-md ${
              activeTab === tab
                ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {tab === "platform" ? "Platform license" : "Product licenses"}
          </button>
        ))}
      </div>

      <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900/40 p-4 md:p-6">
        {activeTab === "platform" && loadingPlatform && (
          <div className="flex justify-center py-12">
            <Loader />
          </div>
        )}
        {activeTab === "platform" && !loadingPlatform && (
          <PlatformLicenseForm
            values={platformForm}
            onChange={(key, value) => setPlatformForm((prev) => ({ ...prev, [key]: value }))}
            onSubmit={handlePlatformSubmit}
            loading={submittingPlatform}
            readOnly={licenseReadOnly}
          />
        )}
        {activeTab === "products" && (
          <IssuedLicenses
            refreshToken={productRefresh}
            setProductLicenseIds={setAlreadyAddedProductIds}
            readOnly={licenseReadOnly}
            onView={(row) => {
              setViewLicense(row);
              setViewModalOpen(true);
            }}
            onEdit={(form) => {
              setSelectedLicense(form);
              setProductModalOpen(true);
            }}
            licenseActionLoading={licenseActionLoading}
            onActivate={(row) =>
              patchLicenseAction(row, Endpoints.licenseActivate, "License activated", "activate")
            }
            onDeactivate={(row) =>
              patchLicenseAction(
                row,
                Endpoints.licenseDeactivate,
                "License deactivated",
                "deactivate"
              )
            }
          />
        )}
      </div>

      <Modal
        isOpen={productModalOpen}
        onClose={() => {
          setProductModalOpen(false);
          setSelectedLicense(null);
        }}
        title={selectedLicense ? "Edit product license" : "Issue product license"}
        size="lg"
        closeOnBackdropClick={false}
      >
        <ProductLicenseForm
          isEdit={Boolean(selectedLicense)}
          values={currentProductForm}
          products={productOptions}
          onChange={(key, value) => {
            if (selectedLicense) {
              setSelectedLicense((prev) => ({ ...prev, [key]: value }));
            } else {
              setProductForm((prev) => ({ ...prev, [key]: value }));
            }
          }}
          onSubmit={handleProductSubmit}
          loading={submittingProduct}
        />
      </Modal>

      <Modal
        isOpen={viewModalOpen}
        onClose={() => {
          setViewModalOpen(false);
          setViewLicense(null);
        }}
        title="Product license"
        size="lg"
          closeOnBackdropClick={false}
        >
        <ProductLicenseView license={viewLicense} />
      </Modal>

    </div>
  );
}
