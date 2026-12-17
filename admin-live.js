'use strict';

function createAdminLive(validate) {
  const clients = new Map();

  function sweep(event) {
    for (const [res, req] of clients) {
      try {
        validate(req);
        res.write(event ? 'event: change\ndata: {}\n\n' : ': ping\n\n');
      } catch {
        clients.delete(res);
        res.end();
      }
    }
  }

  const heartbeat = setInterval(() => sweep(false), 20_000);
  heartbeat.unref();
  let pending;
  function changed() {
    if (!clients.size || pending) return;
    pending = setTimeout(() => { pending = null; sweep(true); }, 90);
    pending.unref();
  }

  function attach(req, res) {
    const user = validate(req);
    const related = [...clients].filter(([, client]) => client.adminLiveUser === user.id);
    if (related.length >= 5) related[0][0].end();
    req.adminLiveUser = user.id;
    clients.set(res, req);
    res.on('close', () => clients.delete(res));
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' });
    res.write('retry: 3000\nevent: change\ndata: {}\n\n');
  }

  return { changed, attach };
}

module.exports = { createAdminLive };
