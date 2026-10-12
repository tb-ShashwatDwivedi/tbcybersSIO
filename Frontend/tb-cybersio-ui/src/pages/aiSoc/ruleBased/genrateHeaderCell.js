import { formatFieldLabel } from './fieldLabels';
import { formatIstDateTime } from './formatIst';

const extractNestedProperties = (properties, prefix = '') => {
  const fields = [];
  Object.keys(properties).forEach((key) => {
    const currentPath = prefix ? `${prefix}.${key}` : key;
    if (properties[key].properties) {
      fields.push(...extractNestedProperties(properties[key].properties, currentPath));
    } else {
      fields.push(currentPath);
    }
  });
  return fields;
};

const getNestedValue = (obj, path) => {
  if (!obj || !path) return undefined;
  const pathParts = path.split('.');
  let current = obj;
  for (const part of pathParts) {
    if (current === null || current === undefined) return undefined;
    current = current[part];
  }
  return current;
};

const extractStrictValueFromRow = (row, fieldPath) => {
  const searchLocations = [
    row,
    row?._source,
    row?.fields,
    row?.data,
    row?.source,
    row?.log,
    row?.event,
  ];
  const pathParts = fieldPath.split('.');
  const pathsToTry = [fieldPath];
  if (pathParts.length > 1) {
    pathsToTry.push(pathParts.slice(1).join('.'));
  }
  for (const location of searchLocations) {
    if (!location) continue;
    for (const path of pathsToTry) {
      const value = getNestedValue(location, path);
      if (value !== undefined && value !== null) return value;
    }
  }
  return undefined;
};

export const genrateHeaderCells = (mapping, type) => {
  const allFields =
    type === 'default' ? extractNestedProperties(mapping[0].properties) : mapping;

  return allFields.map((field) => ({
    field,
    headerName: formatFieldLabel(field),
    flex: 1,
    renderCell: (params) => {
      let value = extractStrictValueFromRow(params.row, field);
      if (value !== null && value !== undefined) {
        if (field.includes('timestamp')) {
          const formatted = formatIstDateTime(value);
          if (formatted !== '-') return formatted;
        }
        if (typeof value === 'string' && value.length > 100) {
          return `${value.substring(0, 100)}...`;
        }
        if (Array.isArray(value)) return value.join(', ');
        if (typeof value === 'object' && value !== null) return JSON.stringify(value);
      }
      return value !== undefined && value !== null ? value : '-';
    },
  }));
};
