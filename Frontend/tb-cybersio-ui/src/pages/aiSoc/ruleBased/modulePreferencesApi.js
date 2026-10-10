import { getData, putData } from '../../../components/api/fetchApi';
import { API } from '../../../components/api/main';

export async function fetchModulePreferences(moduleKey) {
  if (!moduleKey) return null;
  const raw = await getData(API.MODULE_PREFERENCES(moduleKey));
  return raw?.settings ?? raw ?? null;
}

export async function saveModulePreferences(moduleKey, settings) {
  if (!moduleKey) return;
  await putData(API.MODULE_PREFERENCES(moduleKey), { settings });
}
