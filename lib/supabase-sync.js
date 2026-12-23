async function syncStateToSupabase(snapshot) {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_KEY;
  if (!url || !key) return;
  try {
    await fetch(`${url.replace(/\/$/, '')}/rest/v1/ht_store`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: key,
        Authorization: `Bearer ${key}`,
        Prefer: 'resolution=merge-duplicates'
      },
      body: JSON.stringify({
        id: 'hightech_state',
        payload: snapshot,
        updated_at: new Date().toISOString()
      })
    });
  } catch {}
}

module.exports = { syncStateToSupabase };
