(function () {
  function setSplashStatus(message) {
    var statusEl = document.getElementById('tb-app-splash-status');
    if (statusEl) statusEl.textContent = message;
  }

  function hideSplash() {
    var splash = document.getElementById('tb-app-splash');
    if (!splash || splash.dataset.hidden === 'true') return;
    splash.dataset.hidden = 'true';
    splash.classList.add('tb-app-splash--hide');
    window.setTimeout(function () {
      if (splash.parentNode) splash.parentNode.removeChild(splash);
    }, 300);
  }

  window.TbAppSplash = {
    setStatus: setSplashStatus,
    hide: hideSplash,
  };

  window.addEventListener('single-spa:first-mount', hideSplash);

  // Needs CSP script-src 'unsafe-inline' (or nonce) — importmap content is dynamic (HA URLs)
  function injectImportMap(imports) {
    var script = document.createElement('script');
    script.type = 'importmap';
    script.textContent = JSON.stringify({ imports: imports });
    document.head.appendChild(script);
  }

  function loadJson(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('Failed to load ' + url);
      return r.json();
    });
  }

  function directUrl(mfe, key) {
    var value = mfe[key];
    if (!value) return '';
    if (Array.isArray(value)) return value[0] || '';
    return value;
  }

  var toolMfeKeys = [
    ['@tb/siem-ui', 'TB_SIEM_UI_URL'],
    ['@tb/soar-ui', 'TB_SOAR_UI_URL'],
    ['@tb/thirdParty-ui', 'TB_THIRD_PARTY_UI_URL'],
    ['@tb/ueba-ui', 'TB_UEBA_UI_URL'],
    ['@tb/pam-ui', 'TB_PAM_UI_URL'],
    ['@tb/rbac', 'TB_RBAC_URL'],
    ['@tb/va-ui', 'TB_VA_UI_URL'],
    ['@tb/syslog-ui', 'TB_SYSLOG_UI_URL'],
    ['@tb/iam-ui', 'TB_IAM_UI_URL'],
    ['@tb/iamuser-ui', 'TB_IAMUSER_UI_URL'],
    ['@tb/nac-ui', 'TB_NAC_UI_URL'],
    ['@tb/patch-ui', 'TB_PATCH_UI_URL'],
    ['@tb/patchmanager-ui', 'TB_PATCHMANAGER_UI_URL'],
  ];

  function applyHaSettingsFromConfig(appConfig) {
    if (!window.TbHaResolve || !appConfig) return;
    window.TbHaResolve.configure({
      PROBE_TIMEOUT_MS: Number(appConfig.PROBE_TIMEOUT_MS) || 2500,
      BACKEND_CACHE_TTL_MS: Number(appConfig.BACKEND_CACHE_TTL_MS) || 60000,
      MFE_CACHE_PREFIX: appConfig.MFE_CACHE_PREFIX || 'tb_ha_mfe_',
    });
  }

  function prefetchRemoteSettings(mfe) {
    var base = directUrl(mfe, 'BACKEND_URL').replace(/\/$/, '');
    if (!base) return Promise.resolve();
    setSplashStatus('Loading settings…');
    return fetch(base + '/api/v1/settings', {
      credentials: 'include',
      cache: 'no-store',
    })
      .then(function (r) {
        return r.ok ? r.json() : null;
      })
      .then(function (body) {
        if (body) window.__TB_BOOTSTRAP_SETTINGS_BODY__ = body;
      })
      .catch(function () {});
  }

  setSplashStatus('Loading configuration…');

  Promise.all([
    loadJson('/config.json'),
    loadJson('/microfrontends.json'),
  ]).then(function (results) {
    var appConfig = results[0];
    var mfe = results[1];
    applyHaSettingsFromConfig(appConfig);
    return prefetchRemoteSettings(mfe).then(function () {
      return { appConfig: appConfig, mfe: mfe };
    });
  }).then(function (payload) {
    var mfe = payload.mfe;
    setSplashStatus('Preparing platform modules…');

    var imports = {};

    imports["single-spa"] = "/vendor/single-spa.js";
    imports["single-spa-layout"] = "/vendor/single-spa-layout.js";
    imports["react"] = "/vendor/react.js";
    imports["react/jsx-runtime"] = "/vendor/react-jsx-runtime.js";
    imports["react-dom"] = "/vendor/react-dom.js";
    imports["react-dom/client"] = "/vendor/react-dom-client.js";
    imports["scheduler"] = "/vendor/scheduler.js";
    imports["/scheduler@^0.23.2?target=es2022"] = "/vendor/scheduler.js";
    imports["/scheduler@%5E0.23.2?target=es2022"] = "/vendor/scheduler.js";

    imports["@tb/cybersio-platform-shared"] = directUrl(mfe, 'TB_CYBERSIO_PLATFORM_SHARED_URL');
    imports["@tb/root-container-cybersio"] = directUrl(mfe, 'TB_ROOT_CONTAINER_CYBERSIO_URL');
    imports["@tb/root-config"] = directUrl(mfe, 'TB_ROOT_CONFIG_URL');
    imports["@tb/cybersio-ui"] = directUrl(mfe, 'TB_CYBERSIO_UI_URL');
    imports["@tb/chatBot-ui"] = directUrl(mfe, 'TB_CHATBOT_UI_URL');

    var toolResolutions = toolMfeKeys.map(function (entry) {
      return window.TbHaResolve.resolveMfeUrl(mfe, entry[1])
        .then(function (url) {
          return { specifier: entry[0], url: url };
        })
        .catch(function (err) {
          console.warn('HA resolve failed for ' + entry[1] + ', using primary URL.', err);
          return { specifier: entry[0], url: directUrl(mfe, entry[1]) };
        });
    });

    setSplashStatus('Checking service health…');

    return Promise.all(toolResolutions).then(function (resolvedTools) {
      resolvedTools.forEach(function (item) {
        if (item.url) imports[item.specifier] = item.url;
      });

      injectImportMap(imports);
      setSplashStatus('Loading application shell…');
      return import('@tb/root-config');
    });
  }).catch(function (err) {
    console.error('Failed to initialize import map from microfrontends.json', err);
    setSplashStatus('Failed to load configuration. Please try again later.');
    var splash = document.getElementById('tb-app-splash');
    if (splash) {
      splash.style.background = '#1f2937';
      var spinner = splash.querySelector('.tb-app-splash__spinner');
      if (spinner) spinner.style.display = 'none';
    }
  });
})();
