'use strict';
UI.sync = () => Sync;
(async () => {
  let bad = null;
  for (let i = 0; i < 4; i++) { try { await Food.load(); await FoodSync.start(); bad = null; break; } catch (e) { bad = e; await new Promise(r => setTimeout(r, 300 * (i + 1))); } }
  // Never go on with an empty diary when there may be a full one that did not open: the next change would be stored over it.
  if (bad) { UI.$('view').innerHTML = '<div class="hello"><h1>Your data could not be opened</h1><p>It is still on this device. Close the app completely, also in other tabs, and open it again.</p></div>'; return; }
  UI.start();
})();