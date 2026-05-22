import CryptoJS from 'crypto-js';

// Read key and IV from environment variables
const encryptionKey = '1234567890123456'; // Fallback value if not set
const iv = '1234567890123456'; // Fallback value if not set

// Decrypt function
const decrypt = (ciphertext, key, iv) => {
    const bytes = CryptoJS.AES.decrypt(ciphertext, CryptoJS.enc.Utf8.parse(key), {
        iv: CryptoJS.enc.Utf8.parse(iv),
        mode: CryptoJS.mode.CBC,
        padding: CryptoJS.pad.Pkcs7
    });
    return bytes.toString(CryptoJS.enc.Utf8);
};

let config = null; // Cached configuration

export const fetchConfig = async () => {
    if (config) {
        return config;
    }

    const configResponse = await fetch('/config.json');

    if (!configResponse.ok) {
        throw new Error('Failed to load config');
    }

    const encryptedConfig = await configResponse.json();

    config = Object.keys(encryptedConfig).reduce((acc, key) => {
        const decrypted = decrypt(encryptedConfig[key], encryptionKey, iv);
        // Plaintext numeric config (e.g. idleTimeout) is kept as-is when not encrypted
        acc[key] = decrypted || encryptedConfig[key];
        return acc;
    }, {});

    try {
        const mfResponse = await fetch('/microfrontends.json');
        if (mfResponse.ok) {
            const mf = await mfResponse.json();
            if (mf && mf.BACKEND_URL) config.BACKEND_URL = mf.BACKEND_URL;
            if (mf && mf.SSO_BACKEND_URL) config.SSO_BACKEND_URL = mf.SSO_BACKEND_URL;
            if (mf && mf.SSO_OAUTH_REDIRECT_URI) {
                config.SSO_OAUTH_REDIRECT_URI = mf.SSO_OAUTH_REDIRECT_URI;
            }
            if (mf && mf.IAM_REDIRECT_URI) {
                config.IAM_REDIRECT_URI = mf.IAM_REDIRECT_URI;
            }
            if (mf && mf.IAM_POST_LOGIN_REDIRECT) {
                config.IAM_POST_LOGIN_REDIRECT = mf.IAM_POST_LOGIN_REDIRECT;
            }
            if (mf && mf.FRONTEND_URL) config.FRONTEND_URL = mf.FRONTEND_URL;
            if (mf && mf.TB_PAM_LUNA_URL) config.TB_PAM_LUNA_URL = mf.TB_PAM_LUNA_URL;
        }
    } catch (e) {
        console.error('Failed to load microfrontends.json:', e);
    }

    // return [
    //     {"siem": {"comprehensive": "1", "dashboard": "1", "syslog": "1" }},   
    //     {"va": "1"},   
    //     {"patch": "1"},   
    //     {"nac": "1"},   
    //     {"iam": "1"},   
    //     {"ueba": "1"},   
    //     {"pam": "1"},   
    //     {"third": "1"},   
    //     {"soar": "1"},   
    //     {"logs": "1"},
    //     {"tacacs": "1"}
    // ]
    return config;
};
