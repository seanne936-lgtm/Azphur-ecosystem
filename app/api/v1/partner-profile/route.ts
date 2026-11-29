import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

async function access(request: Request, type: unknown) {
  if (type !== 'provider' && type !== 'installer') return null;
  const token = request.headers.get('authorization')?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return null;
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data, error } = await db.auth.getUser(token);
  const email = data.user?.email?.trim().toLowerCase();
  if (error || !email) return null;
  const table = type === 'provider' ? 'partner_whitelist' : 'installers_whitelist';
  const { data: profile, error: readError } = await db.from(table).select('id, partner_description').eq('email', email).maybeSingle();
  if (readError) throw readError;
  return profile ? { db, table, profile } : null;
}

export async function GET(request: Request) {
  try {
    const identity = await access(request, new URL(request.url).searchParams.get('entity_type'));
    if (!identity) return NextResponse.json({ error: 'Partner authentication required.' }, { status: 401 });
    return NextResponse.json({ partner_description: identity.profile.partner_description || '' }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch { return NextResponse.json({ error: 'Unable to load partner presentation.' }, { status: 500 }); }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const identity = await access(request, body.entity_type);
    if (!identity) return NextResponse.json({ error: 'Partner authentication required.' }, { status: 401 });
    if (typeof body.partner_description !== 'string' || body.partner_description.length > 4000) return NextResponse.json({ error: 'Presentation must contain at most 4000 characters.' }, { status: 400 });
    const { error } = await identity.db.from(identity.table).update({ partner_description: body.partner_description.trim() || null }).eq('id', identity.profile.id);
    if (error) throw error;
    return NextResponse.json({ success: true });
  } catch { return NextResponse.json({ error: 'Unable to save partner presentation.' }, { status: 500 }); }
}