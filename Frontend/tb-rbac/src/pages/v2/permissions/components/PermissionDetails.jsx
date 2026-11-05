import React from "react";

function formatWhen(value) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString();
}

export default function PermissionDetails({ permission, onEdit, canUpdate, canDelete, onDelete }) {
  if (!permission) return null;
  const enabled = permission.is_enabled !== false;
  const roleCount = permission.role_count ?? permission.roleCount;

  return (
    <div className="perm-drawer">
      <p className="perm-drawer-key" title={permission.permission_key}>
        {permission.permission_key || "—"}
      </p>
      <p className="perm-drawer-desc">{permission.description || "No description."}</p>

      <dl className="perm-drawer-meta">
        <div>
          <dt>Product</dt>
          <dd>{permission.product_name || permission.product_code || "—"}</dd>
        </div>
        <div>
          <dt>Resource</dt>
          <dd>{permission.resource_name || permission.resource_code || "—"}</dd>
        </div>
        <div>
          <dt>Action</dt>
          <dd>{permission.action_code || "—"}</dd>
        </div>
        <div>
          <dt>Status</dt>
          <dd>{enabled ? "Enabled" : "Disabled"}</dd>
        </div>
        <div>
          <dt>Roles using this</dt>
          <dd>{roleCount != null ? roleCount : "—"}</dd>
        </div>
        <div>
          <dt>Updated</dt>
          <dd>{formatWhen(permission.updated_at)}</dd>
        </div>
      </dl>

      <div className="perm-drawer-actions">
        {canDelete && onDelete ? (
          <button type="button" className="perm-btn-danger" onClick={onDelete}>
            Delete
          </button>
        ) : (
          <span />
        )}
        {canUpdate && onEdit ? (
          <button type="button" className="btn-primary perm-btn-primary" onClick={onEdit}>
            Edit permission
          </button>
        ) : null}
      </div>
    </div>
  );
}
