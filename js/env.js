/* Deployment settings: the ONLY file you edit when the site moves to a real domain.
   Loaded first, before the rest of the code. Leave the defaults while testing on your own computer. */
window.PENDINGO = {
  pbUrl: 'http://127.0.0.1:8090',          // PocketBase (logins + tasks), e.g. 'https://db.pendingo.example.com'
  assistantUrl: 'http://127.0.0.1:8787'    // assistant server (AI), e.g. 'https://api.pendingo.example.com'
};
