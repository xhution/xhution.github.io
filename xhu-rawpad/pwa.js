// Gör sidan installerbar på dator och mobil, och låter den starta utan nät.
(() => {
  // Windows-programmet har redan alla filer på datorn.
  if (!('serviceWorker' in navigator) || !location.protocol.startsWith('http') || location.hostname.endsWith('.example')) return;
  navigator.serviceWorker.register('sw.js').catch(() => {});

  const key = 'xhu-install-hidden:' + location.pathname;
  const remember = () => { try { localStorage.setItem(key, '1'); } catch { /* privat läge */ } };
  addEventListener('beforeinstallprompt', event => {
    let hidden = false;
    try { hidden = localStorage.getItem(key) === '1'; } catch { /* privat läge */ }
    event.preventDefault();
    if (hidden || document.getElementById('xhu-install')) return;
    const box = document.createElement('div');
    box.id = 'xhu-install';
    box.setAttribute('role', 'region');
    box.setAttribute('aria-label', 'Installera appen');
    const install = document.createElement('button'), close = document.createElement('button');
    install.type = close.type = 'button';
    install.textContent = 'Installera appen';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Dölj');
    install.addEventListener('click', async () => { event.prompt(); await event.userChoice; box.remove(); });
    close.addEventListener('click', () => { remember(); box.remove(); });
    box.append(install, close);
    document.body.append(box);
  });
  addEventListener('appinstalled', () => document.getElementById('xhu-install')?.remove());
})();
