import assert from 'node:assert/strict';
import type {AddressInfo} from 'node:net';
import test from 'node:test';
import express from 'express';
import {asyncHandler, createErrorHandler} from '../../server/errorHandling';

async function withTestServer(
  run: (baseUrl: string, logs: string[]) => Promise<void>
): Promise<void> {
  const logs: string[] = [];
  const app = express();
  app.use(express.json({limit: '1kb'}));

  app.get(
    '/boom',
    asyncHandler(async () => {
      throw new Error('secret db password exploded');
    })
  );

  app.get(
    '/ok',
    asyncHandler(async (_req, res) => {
      res.json({ok: true});
    })
  );

  app.post(
    '/echo',
    asyncHandler(async (_req, res) => {
      res.json({ok: true});
    })
  );

  app.use(createErrorHandler((line) => logs.push(line)));

  const server = await new Promise<ReturnType<typeof app.listen>>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  try {
    const addr = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${addr.port}`, logs);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

test('asyncHandler + error middleware return JSON 500 without stack and keep serving', async () => {
  await withTestServer(async (baseUrl, logs) => {
    const boomRes = await fetch(`${baseUrl}/boom`);
    assert.equal(boomRes.status, 500);
    const boomText = await boomRes.text();
    assert.deepEqual(JSON.parse(boomText), {error: 'Something went wrong'});
    assert.ok(!boomText.includes('stack'));
    assert.ok(!boomText.includes('secret db password'));

    // Process keeps serving subsequent requests
    const okRes = await fetch(`${baseUrl}/ok`);
    assert.equal(okRes.status, 200);
    assert.deepEqual(await okRes.json(), {ok: true});

    // Log line is short and contains no stack trace or request body
    assert.equal(logs.length, 1);
    assert.match(logs[0], /^\[http 500\] GET \/boom - /);
    assert.ok(!logs[0].includes('\n'));
    assert.ok(!logs[0].includes('    at '));
  });
});

test('error middleware maps malformed JSON to 400 and oversized payloads to 413 without leaking details', async () => {
  await withTestServer(async (baseUrl, logs) => {
    const badJsonRes = await fetch(`${baseUrl}/echo`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: '{"email":"private@example.com", bad',
    });
    assert.equal(badJsonRes.status, 400);
    const badJsonText = await badJsonRes.text();
    assert.deepEqual(JSON.parse(badJsonText), {error: 'Something went wrong'});
    assert.ok(!badJsonText.includes('private@example.com'));

    const largeRes = await fetch(`${baseUrl}/echo`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({note: 'x'.repeat(2048)}),
    });
    assert.equal(largeRes.status, 413);
    const largeText = await largeRes.text();
    assert.deepEqual(JSON.parse(largeText), {error: 'Something went wrong'});
    assert.ok(!largeText.includes('xxxx'));

    assert.equal(logs.length, 2);
    assert.match(logs[0], /^\[http 400\] POST \/echo - /);
    assert.match(logs[1], /^\[http 413\] POST \/echo - /);
    for (const line of logs) {
      assert.ok(!line.includes('private@example.com'));
      assert.ok(!line.includes('xxxx'));
      assert.ok(!line.includes('\n'));
    }
  });
});
