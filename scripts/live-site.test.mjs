import assert from 'node:assert/strict';
import test from 'node:test';
import { publishedVersions } from './live-site.mjs';

test('bootstrap only on missing snapshot, preserve the published version floor on subsequent runs', async () => {
  assert.deepEqual(await publishedVersions(async () => new Response(null, { status: 404 })), {});
  const payload = { schema: 1, tools: [{ name: 'ZipWiz', version: 'v3.2.1' }] };
  assert.deepEqual(await publishedVersions(async () => Response.json(payload)), { ZipWiz: 'v3.2.1' });
  await assert.rejects(publishedVersions(async () => new Response(null, { status: 503 })), /503/);
  await assert.rejects(publishedVersions(async () => Response.json({})), /Invalid public catalog/);
});
