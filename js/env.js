/* Deployment settings. Loaded first, before the rest of the code.
   On your own computer it uses the local servers. On a real website (one address for everything)
   it automatically uses that same address, so you normally don't edit anything here. */
(function () {
  const local = ['localhost', '127.0.0.1'].includes(location.hostname);
  window.PENDINGO = local
    ? { pbUrl: 'http://127.0.0.1:8090', assistantUrl: 'http://127.0.0.1:8787' }
    : { pbUrl: location.origin, assistantUrl: location.origin + '/assistant' };
})();
