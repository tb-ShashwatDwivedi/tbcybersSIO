import React, { useEffect, useState } from "react";
import toast from "react-hot-toast";
import { FormInput, FormSelect, Loader } from "@tb/cybersio-platform-shared";
import { getData, postData } from "../../../utils/api/apiHelper";
import { Endpoints } from "../../../utils/api/Endpoints";

function getApiErrorMessage(err) {
  const data = err?.response?.data;
  if (data?.message) return data.message;
  return err?.message || "Failed to create permission.";
}

export default function CreatePermission({ onClose, onSave }) {
  const [products, setProducts] = useState([]);
  const [actions, setActions] = useState([]);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    productCode: "",
    resourceCode: "",
    actionCode: "",
    description: "",
  });
  const [errors, setErrors] = useState({});

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [productsRes, actionsRes] = await Promise.all([
          getData(Endpoints.PERMISSION_PRODUCTS),
          getData(Endpoints.PERMISSION_ACTIONS),
        ]);
        if (cancelled) return;
        const productItems = productsRes?.data?.items ?? productsRes?.items ?? [];
        const actionItems = actionsRes?.data?.items ?? actionsRes?.items ?? [];
        setProducts(productItems);
        setActions(actionItems);
        if (productItems[0]?.code) {
          setForm((f) => ({ ...f, productCode: productItems[0].code }));
        }
      } catch (err) {
        if (!cancelled) toast.error(getApiErrorMessage(err));
      } finally {
        if (!cancelled) setLoadingMeta(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const update = (key) => (event) => {
    setErrors((e) => ({ ...e, [key]: undefined }));
    setForm((current) => ({ ...current, [key]: event.target.value }));
  };

  const submit = async () => {
    const nextErrors = {};
    if (!form.productCode) nextErrors.productCode = "Product is required.";
    if (!form.resourceCode.trim()) nextErrors.resourceCode = "Resource is required.";
    if (!form.actionCode) nextErrors.actionCode = "Action is required.";
    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setSubmitting(true);
    try {
      await postData(Endpoints.PERMISSIONS, {
        productCode: form.productCode,
        resourceCode: form.resourceCode.trim(),
        actionCode: form.actionCode,
        description: form.description.trim() || undefined,
      });
      toast.success("Permission created.");
      onSave?.();
      onClose?.();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingMeta) {
    return (
      <div className="flex min-h-[160px] items-center justify-center">
        <Loader />
      </div>
    );
  }

  const productOptions = products.map((p) => ({
    value: p.code,
    label: p.name ? `${p.name} (${p.code})` : p.code,
  }));
  const actionOptions = actions.map((a) => ({ value: a.code, label: a.code }));

  return (
    <div className="flex flex-col gap-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <FormSelect
          size="sm"
          label="Product (tool)"
          required
          value={form.productCode}
          onChange={update("productCode")}
          options={productOptions}
          error={errors.productCode}
          className="sm:col-span-2"
        />
        <FormInput
          size="sm"
          label="Resource"
          required
          placeholder="e.g. custom_report"
          value={form.resourceCode}
          onChange={update("resourceCode")}
          error={errors.resourceCode}
          className="sm:col-span-2"
        />
        <FormSelect
          size="sm"
          label="Action"
          required
          value={form.actionCode}
          onChange={update("actionCode")}
          options={actionOptions}
          error={errors.actionCode}
          className="sm:col-span-2"
        />
        <FormInput
          size="sm"
          label="Description"
          value={form.description}
          onChange={update("description")}
          className="sm:col-span-2"
        />
      </div>
      <div className="flex justify-end gap-2 border-t border-slate-200 pt-4 dark:border-slate-700">
        <button
          type="button"
          onClick={onClose}
          disabled={submitting}
          className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={submit}
          disabled={submitting}
          className="btn-primary rounded-lg px-4 py-2 text-sm font-semibold disabled:opacity-50"
        >
          {submitting ? "Creating…" : "Create permission"}
        </button>
      </div>
    </div>
  );
}
