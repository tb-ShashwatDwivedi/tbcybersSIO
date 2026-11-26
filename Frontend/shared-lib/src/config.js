import CryptoJS from 'crypto-js';
import { applyHaConfig, getHaConfig } from './config/haConfig';
import {
    normalizeUrlList,
    resolveBackendUrl,
    resolvePamLunaUrl,
    resolveSsoBackendUrlFromMfe,
} from './config/resolveHaUrl';

/** Public client settings (merged with static config.json). */
export const CLIENT_SETTINGS_API_PATH = '/api/v1/settings';

// AES-128-CBC (16-byte key + 16-byte IV)
const encryptionKey = '1234567890123456';
const iv = '1234567890123456';

const decrypt = (ciphertext, key, ivBytes) => {
    const bytes = CryptoJS.AES.decrypt(ciphertext, CryptoJS.enc.Utf8.parse(key), {
        iv: CryptoJS.enc.Utf8.parse(ivBytes),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7,
    });
    return bytes.toString(CryptoJS.enc.Utf8);
};

let config = null;
let configPromise = null;
let staticConfigCache = null;
let staticConfigPromise = null;

export const invalidateConfigCache = () => {
    config = null;
    configPromise = null;
    staticConfigCache = null;
    staticConfigPromise = null;
};

/** Parse encrypted `Configuration` from fetchConfig(); never throws. */
export const parseConfiguration = (configData, fallback = []) => {
    const raw = configData?.Configuration;
    if (raw === undefined || raw === null || raw === '') {
        return fallback;
    }
    try {
        const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        return parsed ?? fallback;
    } catch (e) {
        console.error('Failed to parse Configuration:', e);
        return fallback;
    }
};

/** Legacy tools call JSON.parse(cfg.Configuration) — must stay a string. */
const LEGACY_JSON_STRING_KEYS = new Set(['Configuration', 'Products']);

const coerceDecryptedValue = (raw, decrypted, key) => {
    const value = decrypted || raw;
    if (typeof value !== 'string') return value;
    if (key && LEGACY_JSON_STRING_KEYS.has(key)) {
        return value;
    }
    const trimmed = value.trim();
    if (
        (trimmed.startsWith('{') && trimmed.endsWith('}')) ||
        (trimmed.startsWith('[') && trimmed.endsWith(']'))
    ) {
        try {
            return JSON.parse(trimmed);
        } catch {
            /* plain string */
        }
    }
    return value;
};

/** Restore JSON-string fields tools expect after decrypt/merge. */
const normalizeLegacyToolConfig = (merged) => {
    if (!merged || typeof merged !== 'object') return merged;
    const out = { ...merged };
    for (const key of LEGACY_JSON_STRING_KEYS) {
        const val = out[key];
        if (val === undefined || val === null) continue;
        if (typeof val === 'string') continue;
        if (typeof val === 'object') {
            try {
                out[key] = JSON.stringify(val);
            } catch {
                /* keep as-is */
            }
        }
    }
    return out;
};

const decryptConfigPayload = (encryptedConfig) => {
    if (!encryptedConfig || typeof encryptedConfig !== 'object') {
        return {};
    }
    return Object.keys(encryptedConfig).reduce((acc, key) => {
        const raw = encryptedConfig[key];
        if (raw !== null && typeof raw === 'object') {
            acc[key] = raw;
            return acc;
        }
        if (typeof raw !== 'string' || raw === '') {
            acc[key] = raw;
            return acc;
        }
        const decrypted = decrypt(raw, encryptionKey, iv);
        acc[key] = coerceDecryptedValue(raw, decrypted, key);
        return acc;
    }, {});
};

const extractSettingsBody = (body) => {
    if (!body || typeof body !== 'object') return {};
    if (body.data != null) {
        if (typeof body.data === 'object') return body.data;
        if (typeof body.data === 'string') return { payload: body.data };
    }
    if (body.settings != null && typeof body.settings === 'object') {
        return body.settings;
    }
    return body;
};

const resolveBackendUrlForSettings = (baseConfig) => {
    const fromConfig = baseConfig?.BACKEND_URL;
    if (typeof fromConfig === 'string' && fromConfig.trim() !== '') {
        return fromConfig.replace(/\/$/, '');
    }
    try {
        const cached = localStorage.getItem('BACKEND_URL');
        if (cached && cached !== 'undefined') return cached.replace(/\/$/, '');
    } catch {
        /* ignore */
    }
    return '';
};

const parseRemoteSettingsResponse = (body) => {
    const payload = extractSettingsBody(body);
    if (typeof payload.payload === 'string') {
        const decrypted = decrypt(payload.payload, encryptionKey, iv);
        try {
            const parsed = JSON.parse(decrypted);
            return typeof parsed === 'object' && parsed ? decryptConfigPayload(parsed) : {};
        } catch {
            return {};
        }
    }
    return decryptConfigPayload(payload);
};

/** Stash settings API JSON from bootstrap before shared-lib loads. */
export const primeBootstrapSettingsBody = (body) => {
    if (body != null && typeof window !== 'undefined') {
        window.__TB_BOOTSTRAP_SETTINGS_BODY__ = body;
    }
};

const consumeBootstrapSettingsBody = () => {
    if (typeof window === 'undefined' || window.__TB_BOOTSTRAP_SETTINGS_BODY__ == null) {
        return null;
    }
    const body = window.__TB_BOOTSTRAP_SETTINGS_BODY__;
    delete window.__TB_BOOTSTRAP_SETTINGS_BODY__;
    return body;
};

/** Encrypted fields from GET /api/v1/settings (AES-128-CBC). */
export const fetchRemoteSettings = async (backendUrl) => {
    const cachedBody = consumeBootstrapSettingsBody();
    if (cachedBody) {
        return parseRemoteSettingsResponse(cachedBody);
    }

    const base = String(backendUrl || resolveBackendUrlForSettings({})).replace(/\/$/, '');
    if (!base) {
        throw new Error('BACKEND_URL is not available for settings API');
    }
    const response = await fetch(`${base}${CLIENT_SETTINGS_API_PATH}`, {
        credentials: 'include',
        cache: 'no-store',
    });
    if (!response.ok) {
        throw new Error(`Failed to load settings (${response.status})`);
    }
    const body = await response.json();
    return parseRemoteSettingsResponse(body);
};

export const isAppConfigReady = () => config != null;

export const getAppConfig = () => (config ? { ...config } : null);

/** Await merged static + remote settings (idempotent). */
export const ensureAppConfigReady = () => fetchConfig();

const applyMicrofrontendHaConfig = async (baseConfig, mf) => {
    if (!baseConfig || typeof baseConfig !== 'object') return;
    if (!mf || typeof mf !== 'object') return;

    const backendCandidates = normalizeUrlList(mf, 'BACKEND_URL', 'BACKEND_URLS');
    const ssoCandidates = normalizeUrlList(mf, 'SSO_BACKEND_URL', 'SSO_BACKEND_URLS');
    const pamLunaCandidates = normalizeUrlList(mf, 'TB_PAM_LUNA_URL', 'TB_PAM_LUNA_URLS');

    if (backendCandidates.length) baseConfig.BACKEND_URLS = backendCandidates;
    if (ssoCandidates.length) baseConfig.SSO_BACKEND_URLS = ssoCandidates;
    if (pamLunaCandidates.length) baseConfig.TB_PAM_LUNA_URLS = pamLunaCandidates;

    if (mf.BACKEND_URL) baseConfig.BACKEND_URL = mf.BACKEND_URL;
    if (mf.SSO_BACKEND_URL) baseConfig.SSO_BACKEND_URL = mf.SSO_BACKEND_URL;
    if (mf.TB_PAM_LUNA_URL) baseConfig.TB_PAM_LUNA_URL = mf.TB_PAM_LUNA_URL;

    const backendUrl = await resolveBackendUrl(mf);
    if (backendUrl) baseConfig.BACKEND_URL = backendUrl;

    const ssoBackendUrl = await resolveSsoBackendUrlFromMfe(mf);
    if (ssoBackendUrl) baseConfig.SSO_BACKEND_URL = ssoBackendUrl;

    const pamLunaUrl = await resolvePamLunaUrl(mf);
    if (pamLunaUrl) baseConfig.TB_PAM_LUNA_URL = pamLunaUrl;

    if (mf.SSO_OAUTH_REDIRECT_URI) {
        baseConfig.SSO_OAUTH_REDIRECT_URI = mf.SSO_OAUTH_REDIRECT_URI;
    }
    if (mf.IAM_REDIRECT_URI) {
        baseConfig.IAM_REDIRECT_URI = mf.IAM_REDIRECT_URI;
    }
    if (mf.IAM_POST_LOGIN_REDIRECT) {
        baseConfig.IAM_POST_LOGIN_REDIRECT = mf.IAM_POST_LOGIN_REDIRECT;
    }
    if (mf.SSO_POST_LOGOUT_REDIRECT_URI) {
        baseConfig.SSO_POST_LOGOUT_REDIRECT_URI = mf.SSO_POST_LOGOUT_REDIRECT_URI;
    }
    if (mf.IAM_AUTH_URL) {
        baseConfig.IAM_AUTH_URL = mf.IAM_AUTH_URL;
    }
    if (mf.TBIAM_LOGOUT_URL) {
        baseConfig.TBIAM_LOGOUT_URL = mf.TBIAM_LOGOUT_URL;
    }
    if (mf.FRONTEND_URL) baseConfig.FRONTEND_URL = mf.FRONTEND_URL;
};

/** Static config.json + microfrontends.json (no remote settings API). */
export const loadStaticConfigFromFiles = async () => {
    if (staticConfigCache) {
        return staticConfigCache;
    }
    if (staticConfigPromise) {
        return staticConfigPromise;
    }

    staticConfigPromise = (async () => {
        const configResponse = await fetch('/config.json');
        if (!configResponse.ok) {
            throw new Error('Failed to load config.json');
        }
        const encryptedConfig = await configResponse.json();
        const resolvedConfig = decryptConfigPayload(encryptedConfig);

        try {
            const mfResponse = await fetch('/microfrontends.json', { cache: 'no-store' });
            if (mfResponse.ok) {
                const mf = await mfResponse.json();
                await applyMicrofrontendHaConfig(resolvedConfig, mf);
            }
        } catch (e) {
            console.error('Failed to load microfrontends.json:', e);
        }

        staticConfigCache = resolvedConfig;
        return resolvedConfig;
    })();

    try {
        return await staticConfigPromise;
    } finally {
        staticConfigPromise = null;
    }
};

/** Load HA probe/cache timings from static config.json */
export const loadHaConfigFromConfigFile = async () => {
    try {
        const resolvedConfig = await loadStaticConfigFromFiles();
        return applyHaConfig(resolvedConfig);
    } catch {
        const configResponse = await fetch('/config.json', { cache: 'no-store' });
        if (!configResponse.ok) {
            applyHaConfig(null);
            return getHaConfig();
        }
        const encryptedConfig = await configResponse.json();
        const resolvedConfig = decryptConfigPayload(encryptedConfig);
        return applyHaConfig(resolvedConfig);
    }
};

export const fetchConfig = async () => {
    if (config) {
        return config;
    }

    if (configPromise) {
        return configPromise;
    }

    configPromise = (async () => {
        const staticConfig = await loadStaticConfigFromFiles();
        const merged = { ...staticConfig };

        const backendUrl = resolveBackendUrlForSettings(staticConfig);
        try {
            const remoteSettings = await fetchRemoteSettings(backendUrl);
            Object.assign(merged, remoteSettings);
        } catch (e) {
            console.warn('[fetchConfig] Remote settings API unavailable:', e);
        }

        const normalized = normalizeLegacyToolConfig(merged);
        applyHaConfig(normalized);
        if (typeof window !== 'undefined' && window.TbHaResolve?.configure) {
            window.TbHaResolve.configure({
                PROBE_TIMEOUT_MS: Number(normalized.PROBE_TIMEOUT_MS) || 2500,
                BACKEND_CACHE_TTL_MS: Number(normalized.BACKEND_CACHE_TTL_MS) || 60000,
                MFE_CACHE_PREFIX: normalized.MFE_CACHE_PREFIX || 'tb_ha_mfe_',
            });
        }
        config = normalized;
        return normalized;
    })();

    try {
        return await configPromise;
    } finally {
        configPromise = null;
    }
};