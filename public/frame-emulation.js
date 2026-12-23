(() => {
  const marker = '__responsive_simulator__';
  const mobileUserAgent = 'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  if (window === window.top) return;
  const ancestors = window.location.ancestorOrigins || [];
  if (!Array.from(ancestors).some((origin) => origin.startsWith('chrome-extension://'))) return;
  let config;
  const hash = window.location.hash.slice(1);
  if (hash.startsWith(`${marker}=`)) {
    try {
      const parsed = JSON.parse(decodeURIComponent(hash.slice(marker.length + 1)));
      if (typeof parsed.id !== 'string' || !Array.from(ancestors).includes(`chrome-extension://${parsed.id}`)) return;
      config = parsed;
      history.replaceState(history.state, '', `${location.pathname}${location.search}${typeof parsed.hash === 'string' ? parsed.hash : ''}`);
      try { sessionStorage.setItem(`${marker}:${parsed.id}`, JSON.stringify(parsed)); } catch (error) { console.warn('Responsive Simulator: não foi possível preservar a emulação entre navegações.', error); }
    } catch { return; }
  } else {
    for (const origin of ancestors) {
      if (!origin.startsWith('chrome-extension://')) continue;
      const id = origin.slice('chrome-extension://'.length);
      try {
        const stored = sessionStorage.getItem(`${marker}:${id}`);
        if (stored) { config = JSON.parse(stored); break; }
      } catch (error) { if (error instanceof DOMException && error.name === 'SecurityError') console.warn('Responsive Simulator: armazenamento da moldura indisponível.', error); }
    }
  }
  if (!config || typeof config.mobile !== 'boolean') return;
  const define = (target, name, value) => {
    if (!Reflect.defineProperty(target, name, { configurable: true, get: () => value })) console.warn(`Responsive Simulator: não foi possível emular ${name}.`);
  };
  if (config.mobile) {
    if (config.userAgent) {
      define(navigator, 'userAgent', mobileUserAgent);
      define(navigator, 'appVersion', mobileUserAgent.slice('Mozilla/'.length));
      define(navigator, 'platform', 'Linux armv8l');
      const original = navigator.userAgentData;
      if (original) {
        const brands = original.brands;
        const getHighEntropyValues = async (hints) => {
          const data = { brands, mobile: true, platform: 'Android', platformVersion: '13.0.0', model: 'Pixel 7', architecture: 'arm', bitness: '64', fullVersionList: brands };
          return Object.fromEntries(hints.filter((hint) => hint in data).map((hint) => [hint, data[hint]]));
        };
        define(navigator, 'userAgentData', { brands, mobile: true, platform: 'Android', getHighEntropyValues });
      }
    }
    if (config.touch) {
      define(navigator, 'maxTouchPoints', 5);
      define(window, 'ontouchstart', null);
      define(document, 'ontouchstart', null);
      const originalMatch = window.matchMedia.bind(window);
      window.matchMedia = (query) => {
        const match = query.match(/^\s*\(\s*(any-)?(pointer|hover)\s*:\s*(fine|coarse|none|hover)\s*\)\s*$/i);
        if (!match) return originalMatch(query);
        const media = originalMatch(query);
        const value = match[2].toLowerCase() === 'pointer' ? 'coarse' : 'none';
        const matches = match[3].toLowerCase() === value;
        return new Proxy(media, { get(target, key) {
          if (key === 'matches') return matches;
          if (key === 'media') return query;
          const value = Reflect.get(target, key, target);
          return typeof value === 'function' ? value.bind(target) : value;
        } });
      };
    }
    if (typeof config.dpr === 'number') define(window, 'devicePixelRatio', config.dpr);
    if (typeof config.width === 'number' && typeof config.height === 'number') {
      for (const name of ['width', 'availWidth']) define(screen, name, config.width);
      for (const name of ['height', 'availHeight']) define(screen, name, config.height);
      define(window, 'outerWidth', config.width);
      define(window, 'outerHeight', config.height);
    }
  }
})();
