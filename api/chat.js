// Server-side proxy: holds the Anthropic API key and streams Claude's answer
// straight through to the browser. Streaming matters: a long article with
// web searches can take minutes, and a non-streaming request sat silent until
// the platform killed it (that was the "API error: 504").

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) {
    res.status(500).json({ error: 'ANTHROPIC_API_KEY is not set on the server.' });
    return;
  }

  let payload = req.body;
  if (typeof payload === 'string') {
    try { payload = JSON.parse(payload); } catch (e) { payload = null; }
  }
  if (!payload || typeof payload !== 'object') {
    res.status(400).json({ error: 'Invalid JSON body.' });
    return;
  }

  const wantsStream = payload.stream === true;

  // If the browser goes away (tab closed, request aborted), stop the upstream call too.
  const controller = new AbortController();
  res.on('close', () => { if (!res.writableFinished) controller.abort(); });

  let apiRes;
  try {
    apiRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01'
      },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
  } catch (err) {
    if (!res.headersSent) res.status(502).json({ error: err.message });
    return;
  }

  // Errors, and any non-streaming call, go back as plain JSON with the real status.
  if (!wantsStream || !apiRes.ok || !apiRes.body) {
    const text = await apiRes.text();
    res.status(apiRes.status);
    res.setHeader('Content-Type', apiRes.headers.get('content-type') || 'application/json');
    res.send(text);
    return;
  }

  res.status(200);
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  const reader = apiRes.body.getReader();
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      res.write(Buffer.from(value));
    }
  } catch (err) {
    // upstream dropped or the client left — the browser notices the missing
    // message_stop event and continues or retries on its own
  }
  res.end();
}
