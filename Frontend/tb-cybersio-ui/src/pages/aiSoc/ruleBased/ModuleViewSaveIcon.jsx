import { useState } from 'react';
import { Save } from 'lucide-react';
import toast from 'react-hot-toast';
import { useModulePreferencesContext } from './ModulePreferencesContext';

export default function ModuleViewSaveIcon({ moduleKey }) {
  const ctx = useModulePreferencesContext();
  const [saving, setSaving] = useState(false);
  void ctx?.builderVersion;

  if (!moduleKey || !ctx?.hasPayloadBuilder?.(moduleKey)) return null;

  const handleSave = async () => {
    if (!ctx.userId || saving) return;
    setSaving(true);
    const payload = {
      ...(ctx.getEffective(moduleKey) || {}),
      ...ctx.buildSavePayload(moduleKey),
    };
    const result = await ctx.saveSettings(moduleKey, payload);
    setSaving(false);
    if (result?.ok) toast.success('Saved');
    else toast.error('Could not save');
  };

  return (
    <button
      type="button"
      onClick={handleSave}
      disabled={saving || !ctx.userId}
      title="Save view (filters, search, columns)"
      className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border theme-border-primary theme-bg-primary text-sm theme-text-primary hover:theme-bg-tertiary transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <Save className={`w-4 h-4 ${saving ? 'animate-pulse' : ''}`} />
      Save
    </button>
  );
}
