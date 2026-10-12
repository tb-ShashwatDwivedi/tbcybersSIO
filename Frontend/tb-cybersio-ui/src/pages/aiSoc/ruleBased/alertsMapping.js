import { mapping as staticMapping } from '../../reports/helper/mapping';
import { getData } from '../../../components/api/fetchApi';
import { API } from '../../../components/api/main';

const cloneMapping = (source) => JSON.parse(JSON.stringify(source));

/** Live mapping — `mapping[0].properties`. Bootstraps from reports fallback until API responds. */
export const mapping = [cloneMapping(staticMapping[0])];

let mappingVersion = 0;
let mappingSource = 'fallback';
let mappingIndexName = null;
let loadPromise = null;
const listeners = new Set();

const TYPE_PRIORITY = [
  'keyword', 'date', 'long', 'integer', 'short', 'byte', 'double', 'float',
  'half_float', 'scaled_float', 'boolean', 'ip', 'geo_point', 'geo_shape', 'text', 'object', 'nested',
];

const pickPreferredFieldMeta = (typeMap) => {
  if (!typeMap || typeof typeMap !== 'object') return null;
  if (typeof typeMap.type === 'string') return typeMap;
  for (const preferred of TYPE_PRIORITY) {
    if (typeMap[preferred] && typeof typeMap[preferred] === 'object') {
      return typeMap[preferred];
    }
  }
  const firstKey = Object.keys(typeMap)[0];
  return firstKey ? typeMap[firstKey] : null;
};

export const flatFieldsToNestedMapping = (fields = {}) => {
  const properties = {};
  Object.entries(fields).forEach(([path, typeMap]) => {
    if (!path || typeof path !== 'string') return;
    const meta = pickPreferredFieldMeta(typeMap);
    const fieldType = meta?.type;
    if (!fieldType || fieldType === 'object' || fieldType === 'nested') return;
    const parts = path.split('.').filter(Boolean);
    if (parts.length === 0) return;
    let current = properties;
    parts.forEach((part, index) => {
      const isLeaf = index === parts.length - 1;
      if (isLeaf) {
        current[part] = { type: fieldType };
        return;
      }
      if (!current[part] || current[part].type) {
        current[part] = { properties: current[part]?.properties || {} };
      }
      if (!current[part].properties) current[part].properties = {};
      current = current[part].properties;
    });
  });
  return { properties };
};

const notifyListeners = () => {
  listeners.forEach((listener) => {
    try {
      listener({ version: mappingVersion, source: mappingSource, indexName: mappingIndexName });
    } catch {
      /* ignore */
    }
  });
};

const applyMapping = (nextMapping, { source, indexName = null } = {}) => {
  if (!nextMapping?.properties) return false;
  const current = mapping[0];
  Object.keys(current).forEach((key) => {
    delete current[key];
  });
  Object.assign(current, cloneMapping(nextMapping));
  mappingVersion += 1;
  mappingSource = source;
  mappingIndexName = indexName;
  notifyListeners();
  return true;
};

export const normalizeAlertsMappingResponse = (data) => {
  if (!data || typeof data !== 'object') {
    return { mappingDoc: null, indexName: null, format: null };
  }
  const indexName = data.indexPattern || data.indexName || null;
  if (data.fields && typeof data.fields === 'object' && !Array.isArray(data.fields)) {
    return {
      mappingDoc: flatFieldsToNestedMapping(data.fields),
      indexName,
      format: 'flat_fields',
      flatFieldCount: Object.keys(data.fields).length,
    };
  }
  if (data.mappings?.properties) {
    return { mappingDoc: data.mappings, indexName, format: 'nested_mappings', flatFieldCount: null };
  }
  if (data.properties) {
    return { mappingDoc: data, indexName, format: 'nested_mappings', flatFieldCount: null };
  }
  return { mappingDoc: null, indexName, format: null };
};

export const getMappingVersion = () => mappingVersion;

export const subscribeMapping = (listener) => {
  if (typeof listener !== 'function') return () => {};
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const loadAlertsMapping = async () => {
  if (loadPromise) return loadPromise;
  loadPromise = (async () => {
    try {
      const data = await getData(API.ALERTS_MAPPING);
      const normalized = normalizeAlertsMappingResponse(data);
      if (!normalized.mappingDoc?.properties) {
        return { ok: false, source: mappingSource, version: mappingVersion };
      }
      applyMapping(normalized.mappingDoc, { source: 'api', indexName: normalized.indexName });
      return { ok: true, source: mappingSource, version: mappingVersion };
    } catch {
      return { ok: false, source: mappingSource, version: mappingVersion };
    } finally {
      loadPromise = null;
    }
  })();
  return loadPromise;
};
