// Koblingen mellom spillserveren og Supabase. Bare serveren har nøkkelen. Mobilene kan ikke lese databasen.
import { createSky } from '../sky.js';

export function createHandler(env, { wait = p => p } = {}) {
  const url = env('SUPABASE_URL'), pick = (many, one) => { try { return JSON.parse(env(many)).default ?? env(one); } catch { return env(one); } };
  const secret = pick('SUPABASE_SECRET_KEYS', 'SUPABASE_SERVICE_ROLE_KEY'), open = pick('SUPABASE_PUBLISHABLE_KEYS', 'SUPABASE_ANON_KEY');
  const headers = { 'content-type': 'application/json', apikey: secret, ...(secret.startsWith('ey') ? { authorization: `Bearer ${secret}` } : {}) };
  const rpc = async (name, args = {}) => {
    const r = await fetch(`${url}/rest/v1/rpc/dekkord_${name}`, { method: 'POST', headers, body: JSON.stringify(args) });
    if (!r.ok) throw Object.assign(new Error(name), { name: 'Databasefeil', sted: `${name} ${r.status}` }); return r.json();
  };
  const lager = {
    klar: () => rpc('tid').then(t => t > 0, () => false), tid: () => rpc('tid'),
    forsok: (p_nokkel, p_maks, p_sek) => rpc('forsok', { p_nokkel, p_maks, p_sek }),
    ny: (p_kode, p_hot, p_cold, p_hash, p_maks) => rpc('ny', { p_kode, p_hot, p_cold, p_hash, p_maks }),
    se: (p_kode, p_hash, p_cold) => rpc('se', { p_kode, p_hash, p_cold }),
    lagre: (p_kode, p_v, p_hot, p_cold, p_hash) => rpc('lagre', { p_kode, p_v, p_hot, p_cold, p_hash }),
    slett: (p_kode, p_v) => rpc('slett', { p_kode, p_v }),
  };
  // Beskjeden sier bare at noe er nytt. Hver mobil henter så sitt eget bilde av rommet.
  const ring = (topic, seq) => wait(fetch(`${url}/realtime/v1/api/broadcast`, { method: 'POST', headers, body: JSON.stringify({ messages: [{ topic, event: 'nytt', payload: { seq }, private: false }] }) }).then(r => { if (!r.ok) console.error('Beskjeden kom ikke frem:', r.status); return r.body?.cancel(); }, () => {}));
  const sky = createSky({ lager, ring, salt: secret, linje: { url: url.replace(/^http/, 'ws') + '/realtime/v1/websocket', nokkel: open } });
  return req => sky(req, req.headers.get('cf-connecting-ip') ?? req.headers.get('x-forwarded-for')?.split(',')[0].trim());
}
