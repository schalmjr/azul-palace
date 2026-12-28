import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createAppServer } from '../server.js';

let root;
let server;

/** Raw request: fetch() would normalize the malformed paths under test. */
const get = (rawPath, method = 'GET') =>
  new Promise((resolve, reject) => {
    http
      .request({ port: server.address().port, host: '127.0.0.1', path: rawPath, method }, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve({ status: res.statusCode, headers: res.headers, body }));
      })
      .on('error', reject)
      .end();
  });

beforeAll(async () => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'azul-server-'));
  fs.mkdirSync(path.join(root, 'dist/assets'), { recursive: true });
  fs.mkdirSync(path.join(root, 'dist-private'));
  fs.writeFileSync(path.join(root, 'dist/index.html'), 'INDEX');
  fs.writeFileSync(path.join(root, 'dist/assets/app.js'), 'APP');
  fs.writeFileSync(path.join(root, 'dist-private/secret.txt'), 'SECRET');
  server = createAppServer(path.join(root, 'dist'));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
});

afterAll(async () => {
  await new Promise((r) => server.close(r));
  fs.rmSync(root, { recursive: true });
});

describe('production server', () => {
  it('answers malformed URLs with 400 and keeps running', async () => {
    for (const bad of ['/%', '/%E0%A4%A', '/%00']) expect((await get(bad)).status).toBe(400);
    expect((await get('/')).body).toBe('INDEX');
  });

  it('never serves files outside dist, including sibling folders sharing its prefix', async () => {
    for (const p of ['/../dist-private/secret.txt', '/..%2fdist-private%2fsecret.txt', '/../../etc/passwd']) {
      const res = await get(p);
      expect(res.status).toBe(400);
      expect(res.body).not.toContain('SECRET');
    }
  });

  it('serves assets as immutable, 404s missing assets, and falls back to index.html for app routes', async () => {
    const asset = await get('/assets/app.js');
    expect(asset.body).toBe('APP');
    expect(asset.headers['cache-control']).toContain('immutable');
    expect((await get('/assets/gone.js')).status).toBe(404);
    expect((await get('/?table=ABCDEF')).body).toBe('INDEX');
    expect((await get('/some/route')).body).toBe('INDEX');
    expect((await get('/', 'POST')).status).toBe(405);
  });
});
