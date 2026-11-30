import { classifyImage } from './classifier.ts';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const send = (status: number, body: object) => Response.json(body, { status, headers: cors });
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i;
const unavailable = () => send(503, { status: 'pending' });

Deno.serve(async (request: Request) => {
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return send(405, { status: 'methodNotAllowed' });
  const bearer = request.headers.get('Authorization');
  if (!bearer?.startsWith('Bearer ')) return send(401, { status: 'unauthorized' });
  const url = Deno.env.get('SUPABASE_URL');
  const service = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !service) return unavailable();

  try {
    const account = await fetch(url + '/auth/v1/user', { headers: { apikey: service, Authorization: bearer } });
    if (!account.ok) return send(401, { status: 'unauthorized' });
    const { id: accountId } = await account.json();
    const raw = await request.text();
    if (raw.length > 1024) return send(400, { status: 'invalid' });
    const { source, id, index } = JSON.parse(raw);
    if (typeof id !== 'string' || !uuid.test(id) || (source !== 'document' && source !== 'symbol')
      || !Number.isInteger(index) || index < 0 || index > 4) return send(400, { status: 'invalid' });

    const headers = { apikey: service, Authorization: 'Bearer ' + service, 'Content-Type': 'application/json' };
    const input = await fetch(url + '/rest/v1/rpc/hcmp_image_screening_input', {
      method: 'POST',
      headers,
      body: JSON.stringify({ account_id: accountId, source, item: id, image_index: index }),
    });
    if (!input.ok) return unavailable();
    const [record] = await input.json();
    if (!record) return send(404, { status: 'notFound' });
    if (record.status !== 'pending') return send(200, { status: record.status, count: record.image_count });
    const status = await classifyImage(record.image);
    if (status === 'pending') return send(200, { status, count: record.image_count });

    // A simultaneous manual decision takes precedence. Approval is tied to the bytes we classified.
    const result = await fetch(url + '/rest/v1/hcmp_image_reviews?on_conflict=owner_id,digest', {
      method: 'POST',
      headers: { ...headers, Prefer: 'resolution=ignore-duplicates,return=representation' },
      body: JSON.stringify({ owner_id: accountId, digest: record.digest, approved: status === 'approved' }),
    });
    if (!result.ok) return unavailable();
    if (!(await result.json()).length) {
      const current = await fetch(url + '/rest/v1/rpc/hcmp_image_screening_input', {
        method: 'POST', headers,
        body: JSON.stringify({ account_id: accountId, source, item: id, image_index: index }),
      });
      if (!current.ok) return unavailable();
      const [currentImage] = await current.json();
      return send(200, { status: currentImage?.status ?? 'pending', count: record.image_count });
    }
    return send(200, { status, count: record.image_count });
  } catch (error) {
    // Do not log uploaded data or actor identity.
    console.warn(error instanceof Error ? error.name : 'ImageScreeningError');
    return unavailable();
  }
});
