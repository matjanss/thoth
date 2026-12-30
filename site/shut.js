// Closes the ways out of a worker that nothing here needs. Every worker loads this before its libraries. It works as a module
// and as a classic script. sw.js gives the workers a rule for import(), which can't be removed.
for (const name of ['XMLHttpRequest', 'WebSocket', 'WebSocketStream', 'WebTransport', 'EventSource', 'Worker', 'SharedWorker', 'FontFace']) {
  // Some browsers keep these on the prototype, where they could be found again.
  for (let at = self; at; at = Object.getPrototypeOf(at)) if (Object.hasOwn(at, name)) delete at[name];
}
// These get a file from any site by themselves, without fetch().
for (const name of ['add', 'addAll']) if (self.Cache) delete Cache.prototype[name];
