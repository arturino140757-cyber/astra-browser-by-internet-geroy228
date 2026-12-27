"use strict";
/* global ExtensionAPI, ExtensionCommon, ExtensionUtils, Services, ChromeUtils */
this.astra = class extends ExtensionAPI {
  getAPI(context) {
    const { Astra } = ChromeUtils.importESModule("resource://astra/modules/Astra.sys.mjs");
    const run = fn => async (...args) => {
      try {
        return await fn(...args);
      } catch (ex) {
        console.error(ex);
        throw new ExtensionUtils.ExtensionError(String(ex.message || ex));
      }
    };
    return {
      astra: {
        state: run(() => Astra.state()),
        memory: run(() => Astra.memory()),
        trim: run(async () => { await Astra.trim(); }),
        setEconomy: run(on => Astra.setEconomy(on)),
        setUi: run(changes => {
          // Необязательные поля приходят как null.
          Astra.setUi(Object.fromEntries(Object.entries(changes).filter(([, v]) => v !== null)));
        }),
        paint: run(theme => Astra.paint(theme)),
        openAnon: run(() => Astra.openAnon()),
        newIdentity: run(() => Astra.newIdentity()),
        retryTor: run(async () => { if (Astra.anon) { await Astra.startTor(); } }),
        setBridges: run(text => Astra.setBridges(text)),
        builtinBridges: run(kind => Astra.builtinBridges(kind)),
        openTool: run(async tool => {
          await Astra.openTool(Services.wm.getMostRecentWindow("navigator:browser"), tool);
        }),
        onPick: new ExtensionCommon.EventManager({
          context,
          name: "astra.onPick",
          register: fire => Astra.onPick(id => fire.async(id)),
        }).api(),
        onChange: new ExtensionCommon.EventManager({
          context,
          name: "astra.onChange",
          register: fire => Astra.onChange(state => fire.async(state)),
        }).api(),
      },
    };
  }
};
