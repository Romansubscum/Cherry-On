/*
 * Outside links of the site, all in one place.
 *
 * Paste a full address between the quotes and the link starts working on every page.
 * While the quotes are empty, the site shows the item as "Soon" and it cannot be clicked.
 */
window.CherryLinks = {
  // Where the access requests go: a form service or your own API. It receives a POST with JSON
  // (entity, size, chain, email, wallet, note). While this is empty nothing is sent, and both forms say so.
  accessForm: '',

  // Docs
  github: '',
  api: '',
  whitepaper: '',
  verification: '',      // formal verification notes, on the Security page

  // Socials
  x: '',
  linkedin: '',
  telegram: '',
  discord: '',

  // Block explorer page of each contract, on the Track record page
  strategyVault: '',
  rangeManager: '',
  hedgeModule: '',
  executionRouter: '',

  // Not one of the three chains the vaults run on today
  optimism: ''
};
