// Sees which addresses this page or worker contacts, for the receipt of a meeting. It has to be imported before
// anything else that uses the network. `report` gets { address, at } for every request, and { content } if one carried more than an address.
export function watchNetwork(report) {
  try {
    new PerformanceObserver((list) => {
      for (const { name, startTime } of list.getEntries()) {
        if (/^https?:/.test(name)) report({ address: name, at: performance.timeOrigin + startTime });
      }
    }).observe({ type: 'resource', buffered: true });
  } catch {
    report({ blind: true }); // This browser doesn't tell.
  }
  const content = () => report({ content: true, at: Date.now() });
  const { fetch } = globalThis;
  globalThis.fetch = (input, options) => {
    if (options?.body || (input instanceof Request && input.body) || !/^GET$/i.test(options?.method ?? input.method ?? 'GET')) content();
    return fetch.call(globalThis, input, options);
  };
  const { send } = globalThis.XMLHttpRequest?.prototype ?? {};
  if (send) {
    XMLHttpRequest.prototype.send = function (body) {
      if (body) content();
      return send.call(this, body);
    };
  }
  const { sendBeacon } = globalThis.navigator;
  if (sendBeacon) {
    navigator.sendBeacon = (...rest) => {
      content();
      return sendBeacon.apply(navigator, rest);
    };
  }
}
