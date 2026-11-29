import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { Resend } from 'resend';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const supabase = createClient(supabaseUrl, supabaseKey);

const resend = new Resend(process.env.RESEND_API_KEY);

const adminEmails = (process.env.AZPHUR_ADMIN_EMAILS || '')
  .split(',')
  .map((email) => email.trim().toLowerCase())
  .filter(Boolean);

const ADMIN_NOTIFY_LIST = [
  "seanne936@gmail.com",
  "azphur@gmail.com",
  "rhonjhonglenpaz@gmail.com"
];

type AuthUser = { id: string; email: string };
type PartnerIdentity = { name: string; email: string; type: 'provider' | 'installer' };

async function requireAuthUser(request: Request): Promise<AuthUser | null> {
  const authorization = request.headers.get('authorization');
  const accessToken = authorization?.startsWith('Bearer ') ? authorization.slice(7) : null;
  if (!accessToken) return null;

  const { data, error } = await supabase.auth.getUser(accessToken);
  const email = data.user?.email?.trim().toLowerCase();
  if (error || !data.user || !email) return null;
  return { id: data.user.id, email };
}

async function getPartnerIdentity(user: AuthUser, type: 'provider' | 'installer'): Promise<PartnerIdentity | null> {
  if (type === 'provider') {
    const { data } = await supabase
      .from('partner_whitelist')
      .select('email, provider_name')
      .eq('email', user.email)
      .maybeSingle();
    const name = data?.provider_name?.trim();
    if (!name || !data?.email) return null;
    return { name, email: data.email.trim().toLowerCase(), type };
  }

  const { data } = await supabase
    .from('installers_whitelist')
    .select('email, installer_name')
    .eq('email', user.email)
    .maybeSingle();
  const name = data?.installer_name?.trim();
  if (!name || !data?.email) return null;
  return { name, email: data.email.trim().toLowerCase(), type };
}

const isAdmin = (email: string) => adminEmails.includes(email);
const normalizeEntityName = (value: unknown) => String(value || '').replace(/[\[\]"]/g, '').toLowerCase().replace(/[\s_-]/g, '').trim();

function toList(value: unknown): string[] {
  if (Array.isArray(value)) return value.map(String);
  if (typeof value !== 'string' || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return value.split(',').map((item) => item.trim()).filter(Boolean);
  }
}

// Helper per recuperare la mail dalla whitelist in base al nome
async function getWhitelistEmail(name: string, type: 'provider' | 'installer'): Promise<string> {
  try {
    const table = type === 'provider' ? 'partner_whitelist' : 'installers_whitelist';
    const column = type === 'provider' ? 'provider_name' : 'installer_name';
    
    const normalizedSearchTerm = name.replace(/_/g, ' ').trim();

    let { data } = await supabase
      .from(table)
      .select('email')
      .ilike(column, `%${normalizedSearchTerm}%`)
      .maybeSingle();

    if (data?.email) return data.email.toLowerCase().trim();

    const { data: fallbackData } = await supabase
      .from(table)
      .select('email')
      .ilike(column, `%${name.trim()}%`)
      .maybeSingle();

    if (fallbackData?.email) return fallbackData.email.toLowerCase().trim();

  } catch (e) {
    console.error("Error fetching whitelist email:", e);
  }
  
  return type === 'provider' ? 'partner@azphur.com' : 'installer@azphur.com';
}

/**
 * ----------------------------------------------------------------
 * GET: RETRIEVE QUOTATIONS (CUSTOMER, PARTNERS, INSTALLERS & ADMIN)
 * ----------------------------------------------------------------
 */
export async function GET(request: Request) {
  try {
    const user = await requireAuthUser(request);
    if (!user) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });

    const { searchParams } = new URL(request.url);
    if (searchParams.get('action') === 'get_proposal') {
      const leadId = searchParams.get('lead_id');
      const type = searchParams.get('entity_type');
      const name = searchParams.get('entity_name') || '';
      if (!leadId || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(leadId) || (type !== 'provider' && type !== 'installer') || !name.trim() || name.length > 500) {
        return NextResponse.json({ error: 'Invalid proposal request.' }, { status: 400 });
      }
      const { data: lead, error: leadError } = await supabase.from('leads')
        .select('customer_email, quote_details').eq('id', leadId).maybeSingle();
      if (leadError) return NextResponse.json({ error: 'Unable to load proposal.' }, { status: 500 });
      const ownEmails = [lead?.customer_email, lead?.quote_details?.email]
        .filter((value): value is string => typeof value === 'string')
        .map(value => value.trim().toLowerCase());
      if (!lead || (!ownEmails.includes(user.email) && !isAdmin(user.email))) {
        return NextResponse.json({ error: 'Proposal not found.' }, { status: 404 });
      }
      const table = type === 'provider' ? 'provider_proposals' : 'installer_proposals';
      const { data: proposals, error: proposalError } = await supabase.from(table).select('*').eq('lead_id', leadId);
      if (proposalError) return NextResponse.json({ error: 'Unable to load proposal.' }, { status: 500 });
      const matches = (proposals || []).filter(p => normalizeEntityName(p.entity_name) === normalizeEntityName(name));
      if (matches.length !== 1) return NextResponse.json({ error: 'The selected partner proposal is not available yet.' }, { status: 404 });
      const proposal = matches[0];
      const whitelist = type === 'provider' ? 'partner_whitelist' : 'installers_whitelist';
      const nameColumn = type === 'provider' ? 'provider_name' : 'installer_name';
      const { data: contact } = await supabase.from(whitelist).select('email').eq(nameColumn, proposal.entity_name).maybeSingle();
      return NextResponse.json({ success: true, proposal, partner_email: contact?.email || '' }, { headers: { 'Cache-Control': 'private, no-store' } });
    }
    const email = searchParams.get('email');
    const userId = searchParams.get('user_id');

    if (!email && !userId) {
      return NextResponse.json(
        { error: 'User identifier (email or user_id) is required.' },
        { status: 400 }
      );
    }

    const emailClean = email ? email.toLowerCase().trim() : user.email;
    if (emailClean !== user.email && !isAdmin(user.email)) {
      return NextResponse.json({ error: 'You can only access your own quotations.' }, { status: 403 });
    }

    let query = supabase.from('leads').select('*');

    if (isAdmin(user.email)) {
      query = query.order('created_at', { ascending: false });
    } else {
      query = query.or(`customer_email.eq.${user.email},quote_details->>email.eq.${user.email}`);
    }

    const { data: leadsData, error } = await query;

    if (error) {
      console.error('--- PRIVATE AREA READ ERROR ---', error);
      return NextResponse.json({ error: 'Unable to retrieve quotations.' }, { status: 500 });
    }

    return NextResponse.json({ 
      success: true, 
      quotations: leadsData || [], 
      data: leadsData || [] 
    }, { status: 200 });

  } catch (error) {
    console.error('Internal GET Error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

/**
 * ----------------------------------------------------------------
 * POST: CREATE NEW LEAD (CUSTOMER INFLOW) + NOTIFY ALL PARTNERS & ADMINS
 * ----------------------------------------------------------------
 */
export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { 
      user_id, 
      customer_name, 
      full_name, 
      customer_email, 
      email, 
      customer_phone, 
      phone, 
      monthly_bill, 
      roof_type, 
      objective, 
      project_description,
      address,
      ai_recommendation,
      selected_partner,
      selected_items,
      quote_pdf_data,
      pdf_generated,
      site_photos // <-- AGGIUNTO QUI
    } = body;

    const resolvedName = customer_name || full_name;
    const resolvedEmail = customer_email || email;
    const resolvedPhone = customer_phone || phone;

    if (!resolvedName || !resolvedEmail || !resolvedPhone || monthly_bill === undefined || monthly_bill === '') {
      return NextResponse.json(
        { error: 'Name, Email, Phone, and Monthly Bill fields are required.' }, 
        { status: 400 }
      );
    }

    const emailClean = resolvedEmail.toLowerCase().trim();

    const inflowDetails = {
      full_name: resolvedName,
      email: emailClean,
      phone: resolvedPhone,
      monthly_bill,
      roof_type: roof_type || 'Flat',
      objective: objective || null, 
      project_description: project_description || null,
      address: address || null,     
      user_id: user_id || null,
      ai_recommendation: ai_recommendation || null,
      selected_partner: selected_partner || null,
      selected_items: selected_items || [],
      pdf_generated: pdf_generated || false,
      site_photos: site_photos || null // <-- SALVATO ANCHE NEI DETTAGLI JSON
    };

    const { data: leadData, error: leadError } = await supabase
      .from('leads')
      .insert([
        {
          customer_name: resolvedName,
          customer_email: emailClean,
          customer_phone: resolvedPhone,
          address: address || null,
          project_description: project_description || null,
          monthly_bill: monthly_bill !== undefined && monthly_bill !== '' ? Number(monthly_bill) : null,
          roof_type: roof_type || 'Flat',
          objective: objective || null,
          status: 'BROADCAST_ACTIVE',
          quote_details: inflowDetails,
          quote_pdf_data: quote_pdf_data || null,
          selected_partner: selected_partner || null,
          selected_items: selected_items || [], // <-- QUESTA VIRGOLA ERA QUELLA MANCANTE
          
          mdp_photos: site_photos?.mdp || [],
          house_photos: site_photos?.house || [],
          meter_photos: site_photos?.meter || [],
          inverter_photos: site_photos?.inverter || []
        }
      ])
      .select();
    if (leadError) {
      console.error('--- SUPABASE INSERTION ERROR ---', leadError.message);
      return NextResponse.json({ error: 'Failed to save lead.', details: leadError.message }, { status: 500 });
    }

    await supabase
      .from('solar_allowed_customer')
      .upsert({ email: emailClean }, { onConflict: 'email' });

    const createdLead = leadData && leadData[0] ? leadData[0] : null;

    const { data: providers } = await supabase.from('partner_whitelist').select('email');
    const { data: installers } = await supabase.from('installers_whitelist').select('email');

    const recipientEmails = new Set<string>([...ADMIN_NOTIFY_LIST]);

    if (providers && Array.isArray(providers)) {
      providers.forEach(p => { if (p.email) recipientEmails.add(p.email.toLowerCase().trim()); });
    }
    if (installers && Array.isArray(installers)) {
      installers.forEach(i => { if (i.email) recipientEmails.add(i.email.toLowerCase().trim()); });
    }

    try {
      const itemsHtml = selected_items && selected_items.length > 0
        ? selected_items.map((item: any) => `<li>${item.name || item.item_name} - Qty: ${item.quantity} (Price: PHP ${item.price || item.unitPrice})</li>`).join('')
        : '<li>None</li>';

      await resend.emails.send({
        from: 'AZPHUR Operations <notifications@azphur.com>', 
        to: Array.from(recipientEmails),
        subject: `🚨 New Solar Broadcast Lead: ${resolvedName}`,
        html: `
          <div style="font-family: Arial, sans-serif; color: #1d1d1f; max-width: 600px; margin: auto; padding: 25px; border: 2px solid #0891b2; border-radius: 12px; background: #ffffff;">
            <div style="border-bottom: 2px solid #0891b2; padding-bottom: 15px; margin-bottom: 20px;">
              <h1 style="margin: 0; font-size: 22px; color: #0891b2; letter-spacing: 2px; font-weight: 900;">AZPHUR</h1>
              <p style="margin: 4px 0 0; font-size: 11px; font-weight: 800; color: #475569; font-style: italic;">Shaping Sustainable Possibilities</p>
            </div>
            
            <h2 style="color: #0891b2; margin-top: 0; font-size: 16px;">Official Solar Quotation Broadcast</h2>
            <p style="font-size: 12px; color: #475569;">A new client request has been successfully generated and broadcasted across the network. Access your operations panel to claim it.</p>
            
            <div style="background: #f0f9fa; padding: 15px; border-radius: 8px; margin: 15px 0; font-size: 12px; line-height: 1.6;">
              <p style="margin: 0;"><strong>Customer / Entity:</strong> ${resolvedName}</p>
              <p style="margin: 0;"><strong>Corporate Email:</strong> ${emailClean}</p>
              <p style="margin: 0;"><strong>Mobile Phone:</strong> ${resolvedPhone}</p>
              <p style="margin: 0;"><strong>Installation Address:</strong> ${address || 'N/A'}</p>
              <p style="margin: 0;"><strong>Monthly Utility Bill:</strong> PHP ${Number(monthly_bill || 0).toLocaleString()}</p>
              <p style="margin: 0;"><strong>Roof Structure:</strong> ${roof_type || 'Flat'}</p>
              <p style="margin: 0;"><strong>Energy Objective:</strong> ${objective || 'N/A'}</p>
              ${project_description ? `<p style="margin: 0;"><strong>Project Description:</strong> ${project_description}</p>` : ''}
            </div>

            <p style="font-size: 11px; font-weight: bold; margin-top: 15px;">Selected Items / Products:</p>
            <ul style="font-size: 11px; color: #334155;">
              ${itemsHtml}
            </ul>

            <div style="font-size: 9px; color: #64748b; margin-top: 30px; border-top: 1px solid #cbd5e1; padding-top: 15px; text-align: center;">
              <p style="margin: 0 0 4px 0;">AZPHUR Distributed Network System</p>
              <p style="margin: 0; font-style: italic; color: #86868b;">Shaping Sustainable Possibilities.</p>
            </div>
          </div>
        `
      });
    } catch (resendError) {
      console.error('Resend email delivery failed:', resendError);
    }

    try {
      await resend.emails.send({
        from: 'AZPHUR Operations <notifications@azphur.com>',
        to: [emailClean],
        bcc: ADMIN_NOTIFY_LIST,
        subject: 'AZPHUR Solar Request Received',
        html: `
          <div style="font-family: Arial, sans-serif; color: #1d1d1f; max-width: 600px; margin: auto; padding: 25px; border: 2px solid #0891b2; border-radius: 12px; background: #ffffff;">
            <div style="border-bottom: 2px solid #0891b2; padding-bottom: 15px; margin-bottom: 20px;">
              <h1 style="margin: 0; font-size: 22px; color: #0891b2; letter-spacing: 2px; font-weight: 900;">AZPHUR</h1>
              <p style="margin: 4px 0 0; font-size: 11px; font-weight: 800; color: #475569; font-style: italic;">Shaping Sustainable Possibilities</p>
            </div>
            <h2 style="color: #0891b2; margin-top: 0; font-size: 16px;">Your Solar Request Is Live</h2>
            <p style="font-size: 12px; color: #475569;">Hi <strong>${resolvedName}</strong>, your solar project request has been received and shared with the AZPHUR provider and installer network.</p>
            <p style="font-size: 12px; color: #475569;">We will notify you whenever a verified partner confirms availability or submits new project information. Open AZPHUR to follow the request.</p>
            <div style="font-size: 9px; color: #64748b; margin-top: 30px; border-top: 1px solid #cbd5e1; padding-top: 15px; text-align: center;">
              <p style="margin: 0 0 4px 0;">AZPHUR Distributed Network System</p>
              <p style="margin: 0; font-style: italic; color: #86868b;">Shaping Sustainable Possibilities.</p>
            </div>
          </div>
        `
      });
    } catch (customerConfirmationError) {
      console.error('Failed to send lead confirmation email to customer:', customerConfirmationError);
    }

    return NextResponse.json({
      success: true,
      message: 'Lead inflow completed successfully and broadcast notification dispatched!',
      lead_id: createdLead ? createdLead.id : null
    }, { status: 201 });

  } catch (error: any) {
    console.error('Internal Server POST Error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

/**
 * ----------------------------------------------------------------
 * PUT: LEAD ACCEPTANCE BY PROVIDER OR INSTALLER
 * ----------------------------------------------------------------
 */
export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const { lead_id, selection_type } = body;

    if (!lead_id || !['provider', 'installer'].includes(selection_type)) {
      return NextResponse.json({ error: 'Missing or invalid lead acceptance data.' }, { status: 400 });
    }

    const user = await requireAuthUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }
    const identity = await getPartnerIdentity(user, selection_type);
    if (!identity) {
      return NextResponse.json({ error: 'Only the verified partner account can accept a lead.' }, { status: 403 });
    }
    const entity_name = identity.name;

    const { data: currentLead, error: fetchErr } = await supabase
      .from('leads')
      .select('*')
      .eq('id', lead_id)
      .maybeSingle();

    if (fetchErr || !currentLead) {
      return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
    }

    let updatePayload: Record<string, any> = {};
    let acceptanceWasNew = false;

    const normalizeEntityName = (value: any) => String(value || '').replace(/[\[\]"]/g, '').toLowerCase().replace(/[\s_-]/g, '').trim();

    if (selection_type === 'provider') {
      let existingAccepted: string[] = [];
      const rawAccepted = currentLead.partner_accepted_by;
      if (typeof rawAccepted === 'string' && rawAccepted.trim() !== '') {
        try { existingAccepted = JSON.parse(rawAccepted); } catch { existingAccepted = rawAccepted.split(',').map((s: string) => s.trim()); }
      } else if (Array.isArray(rawAccepted)) {
        existingAccepted = rawAccepted;
      }
      
      const alreadyAccepted = existingAccepted.some((acceptedName: string) =>
        normalizeEntityName(acceptedName) === normalizeEntityName(entity_name)
      );
      if (!alreadyAccepted) {
        existingAccepted.push(entity_name);
        acceptanceWasNew = true;
      }

      updatePayload = {
        partner_accepted_by: JSON.stringify(existingAccepted),
        status: 'ACCEPTED_BY_PROVIDER'
      };
    } else if (selection_type === 'installer') {
      let existingAcceptedInst: string[] = [];
      const rawAcceptedInst = currentLead.installer_accepted_by;
      if (typeof rawAcceptedInst === 'string' && rawAcceptedInst.trim() !== '') {
        try { existingAcceptedInst = JSON.parse(rawAcceptedInst); } catch { existingAcceptedInst = rawAcceptedInst.split(',').map((s: string) => s.trim()); }
      } else if (Array.isArray(rawAcceptedInst)) {
        existingAcceptedInst = rawAcceptedInst;
      }
       
      const alreadyAccepted = existingAcceptedInst.some((acceptedName: string) =>
        normalizeEntityName(acceptedName) === normalizeEntityName(entity_name)
      );
      if (!alreadyAccepted) {
        existingAcceptedInst.push(entity_name);
        acceptanceWasNew = true;
      }

      updatePayload = {
        installer_accepted_by: JSON.stringify(existingAcceptedInst),
        status: 'ACCEPTED_BY_INSTALLER'
      };
    } else {
      return NextResponse.json({ error: 'Invalid selection_type. Use provider or installer.' }, { status: 400 });
    }

    const { data, error } = await supabase
      .from('leads')
      .update(updatePayload)
      .eq('id', lead_id)
      .select();

    if (error) {
      console.error('--- DETAILED POSTGRES ERROR (PUT) ---', error);
      return NextResponse.json({ error: 'Database update failed.', details: error.message }, { status: 500 });
    }

    const updatedLead = data?.[0] || null;
    const partnerEmail = identity.email;
    const customerEmail = updatedLead?.customer_email || updatedLead?.quote_details?.email;
    const customerName = updatedLead?.customer_name || 'Valued Customer';

    try {
      if (customerEmail && acceptanceWasNew) {
        await resend.emails.send({
          from: 'AZPHUR Operations <notifications@azphur.com>',
          to: [customerEmail],
          bcc: ADMIN_NOTIFY_LIST,
          subject: `AZPHUR Update: ${entity_name} has accepted your solar request!`,
          html: `
            <div style="font-family: Arial, sans-serif; color: #1d1d1f; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
              <h2 style="color: #0891b2; margin-top: 0;">Partner Accepted Your Request!</h2>
              <p>Hi <strong>${customerName}</strong>,</p>
              <p><strong>${entity_name}</strong> has confirmed availability for your solar project.</p>
              <p><strong>Partner email:</strong> ${partnerEmail}</p>
              <p>Open AZPHUR to review this partner's information and compare the available proposals.</p>
              <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 15px 0;" />
              <p style="font-size: 10px; color: #64748b; text-align: center;">AZPHUR Distributed Network System</p>
            </div>
          `
        });
      }
    } catch (emailErr) {
      console.error('Failed to send partner acceptance email to customer:', emailErr);
    }

    return NextResponse.json({
      success: true,
      message: `${selection_type.toUpperCase()} successfully accepted lead!`,
      lead: updatedLead
    }, { status: 200 });

  } catch (error: any) {
    console.error('Internal Server PUT Error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

/**
 * ----------------------------------------------------------------
 * PATCH: SELEZIONE PARTNER, PROPOSTE, PROJECT PAYMENTS & HIDE RECORD
 * ----------------------------------------------------------------
 */
export async function PATCH(request: Request) {
  try {
    const body = await request.json();
    const { 
      lead_id, 
      action,
      entity_type,
      entity_name,
      partner_email,
      partner_name,
      panel_model,
      inverter_battery,
      base_price,
      recommended_price,
      extra_options,
      install_period,
      workmanship_terms,
      labor_cost,
      vat_registered,
      vat_rate,
      prices_include_tax,
      assigned_provider,
      assigned_installer,
      payment_target,
      deposit_amount,
      final_deal,
      deal_value,
      provider_downpayment,
      provider_downpayment_pct,
      provider_balance,
      installer_downpayment,
      installer_downpayment_pct,
      installer_balance,
      hide_for
    } = body;

    if (!lead_id) {
      return NextResponse.json({ error: 'Missing lead_id.' }, { status: 400 });
    }

    const { data: currentLead, error: currentLeadError } = await supabase
      .from('leads')
      .select('*')
      .eq('id', lead_id)
      .maybeSingle();

    if (currentLeadError || !currentLead) {
      return NextResponse.json({ error: 'Lead not found.' }, { status: 404 });
    }

    const user = await requireAuthUser(request);
    if (!user) {
      return NextResponse.json({ error: 'Authentication required.' }, { status: 401 });
    }
    const customerEmail = (currentLead.customer_email || currentLead.quote_details?.email || '').trim().toLowerCase();
    const isLeadCustomer = user.email === customerEmail;
    const isProjectPayment = payment_target === 'project_downpayment' || payment_target === 'project_final';
    const isCustomerAction = action === 'select_partner' || isProjectPayment;
    const isPartnerAction = action === 'save_quotation' || action === 'reject_lead' || action === 'set_balance_unlock';
    const partnerIdentity = entity_type === 'provider' || entity_type === 'installer'
      ? await getPartnerIdentity(user, entity_type)
      : null;

    if (isCustomerAction && !isLeadCustomer && !isAdmin(user.email)) {
      return NextResponse.json({ error: 'You are not authorized to update this project.' }, { status: 403 });
    }
    if (isPartnerAction && !partnerIdentity) {
      return NextResponse.json({ error: 'Only the verified partner account can update this lead.' }, { status: 403 });
    }
    if (!isCustomerAction && !isPartnerAction && !isAdmin(user.email)) {
      return NextResponse.json({ error: 'This action is restricted to AZPHUR administrators.' }, { status: 403 });
    }

    // Only the authenticated customer linked to the lead (or an AZPHUR admin)
    // may trigger a consolidated project payment, even in MOCK mode.
    if (isProjectPayment) {
      if (!currentLead.assigned_provider || !currentLead.assigned_installer) {
        return NextResponse.json({ error: 'Provider and installer must both be selected before payment.' }, { status: 409 });
      }

      if (currentLead.payment_method === 'financing_pending' || currentLead.payment_method === 'financing') {
        return NextResponse.json({ error: 'Direct payment is disabled while project financing is pending or active.' }, { status: 409 });
      }
    }

    const updateData: Record<string, any> = {};
    let quotationNotification: { entityName: string; entityType: 'provider' | 'installer' } | null = null;
    let selectionCompletesProjectTeam = false;
    const providerFinalPriceReadyBefore = Number(currentLead.provider_downpayment || 0) > 0 && Number(currentLead.provider_balance || 0) > 0;
    const installerFinalPriceReadyBefore = Number(currentLead.installer_downpayment || 0) > 0 && Number(currentLead.installer_balance || 0) > 0;

    if (action === 'reject_lead') {
      const column = entity_type === 'provider' ? 'partner_rejected_by' : 'installer_rejected_by';
      const rejected = toList(currentLead[column]);
      if (!rejected.some((name) => normalizeEntityName(name) === normalizeEntityName(partnerIdentity!.name))) {
        rejected.push(partnerIdentity!.name);
      }
      updateData[column] = rejected;
    }

    if (action === 'set_balance_unlock') {
      const column = entity_type === 'provider' ? 'provider_balance_unlocked' : 'installer_balance_unlocked';
      updateData[column] = body.should_unlock === true;
    }

    // 1. Gestione indipendente per nascondere il record completato al provider o all'installer
    if (hide_for) {
      if (hide_for === 'provider') updateData.provider_hidden = true;
      if (hide_for === 'installer') updateData.installer_hidden = true;
    }

    if (action === 'save_quotation') {
      const cleanEntityName = partnerIdentity!.name;
      const presentation: Record<string, string | null> = {};
      for (const key of ["proposal_description","inclusions","exclusions","valid_until","special_conditions","equipment_warranty"]) {
        if (key === 'equipment_warranty' && entity_type !== 'provider') continue;
        if (!Object.prototype.hasOwnProperty.call(body, key)) continue;
        if (typeof body[key] !== 'string' || body[key].length > 4000) return NextResponse.json({ error: 'Invalid proposal field: ' + key }, { status: 400 });
        const value = body[key].trim();
        if (key === 'valid_until' && value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) return NextResponse.json({ error: 'Invalid proposal validity date.' }, { status: 400 });
        presentation[key] = value || null;
      }
      if (Object.keys(presentation).length) {
        const table = entity_type === 'provider' ? 'partner_whitelist' : 'installers_whitelist';
        const { data: profile, error: profileError } = await supabase.from(table).select('partner_description').eq('email', partnerIdentity!.email).maybeSingle();
        if (profileError) return NextResponse.json({ error: 'Unable to read partner presentation.' }, { status: 500 });
        presentation.partner_description = profile?.partner_description || null;
      }

      const normalizedVatRegistered = vat_registered === true || vat_registered === 'true';
      const normalizedPricesIncludeTax = prices_include_tax === true || prices_include_tax === 'true';
      const normalizedVatRate = normalizedVatRegistered ? Number(vat_rate || 0) : 0;

      let proposalPayload: Record<string, any>;
      let targetTable: string;

      if (entity_type === 'provider') {
        targetTable = 'provider_proposals';
        proposalPayload = {
          lead_id: lead_id,
          entity_name: cleanEntityName,
          panel_model: panel_model || 'Standard Solar PV Modules',
          inverter_battery: inverter_battery || null,
          base_price: base_price !== undefined && base_price !== '' ? Number(base_price) : null,
          recommended_price: recommended_price !== undefined && recommended_price !== '' ? Number(recommended_price) : 0,
          extra_options: extra_options || [],
          vat_registered: normalizedVatRegistered,
          vat_rate: normalizedVatRate,
          prices_include_tax: normalizedPricesIncludeTax
        };
      } else {
        targetTable = 'installer_proposals';
        proposalPayload = {
          lead_id: lead_id,
          entity_name: cleanEntityName,
          install_period: install_period || '7-10 Working Days',
          workmanship_terms: workmanship_terms || 'Standard Workmanship Warranty',
          labor_cost: labor_cost !== undefined && labor_cost !== '' ? Number(labor_cost) : 0,
          vat_registered: normalizedVatRegistered,
          vat_rate: normalizedVatRate,
          prices_include_tax: normalizedPricesIncludeTax
        };
      }

      Object.assign(proposalPayload, presentation);
      const { error: propError } = await supabase
        .from(targetTable)
        .upsert(proposalPayload, { onConflict: 'lead_id,entity_name' });

      if (propError) {
        console.error(`--- ERROR SAVING TO ${targetTable.toUpperCase()} ---`, propError.message);
        return NextResponse.json({ error: `Database error: ${propError.message}` }, { status: 500 });
      }

      updateData.quote_pdf_data = JSON.stringify({
        partner_email: partnerIdentity!.email,
        partner_name: cleanEntityName,
        azphur_logo: 'AZPHUR',
        azphur_motto: 'Shaping Sustainable Possibilities',
        entity_type: entity_type,
        ...proposalPayload,
        updated_at: new Date().toISOString()
      });
      updateData.status = entity_type === 'provider' ? 'QUOTED_BY_PROVIDER' : 'QUOTED_BY_INSTALLER';
      quotationNotification = {
        entityName: cleanEntityName,
        entityType: entity_type === 'provider' ? 'provider' : 'installer'
      };

      const isFinalQuote = entity_type === 'provider'
        ? provider_downpayment !== undefined || provider_balance !== undefined
        : installer_downpayment !== undefined || installer_balance !== undefined;
      if (isFinalQuote) {
        if (entity_type === 'provider') {
          updateData.provider_downpayment = Number(provider_downpayment || 0);
          updateData.provider_downpayment_pct = Number(provider_downpayment_pct || 0);
          updateData.provider_balance = Number(provider_balance || 0);
          updateData.provider_vat_registered = normalizedVatRegistered;
          updateData.provider_vat_rate = normalizedVatRate;
          updateData.provider_prices_include_tax = normalizedPricesIncludeTax;
        } else {
          updateData.installer_downpayment = Number(installer_downpayment || 0);
          updateData.installer_downpayment_pct = Number(installer_downpayment_pct || 0);
          updateData.installer_balance = Number(installer_balance || 0);
          updateData.installer_vat_registered = normalizedVatRegistered;
          updateData.installer_vat_rate = normalizedVatRate;
          updateData.installer_prices_include_tax = normalizedPricesIncludeTax;
        }
        const lockKey = entity_type === 'provider' ? 'provider_final_quote_locked' : 'installer_final_quote_locked';
        updateData.quote_details = {
          ...(currentLead.quote_details && typeof currentLead.quote_details === 'object' ? currentLead.quote_details : {}),
          [lockKey]: true
        };
      }
    }

    if (action === 'select_partner') {
      const { partner_name, partner_type } = body;
      const cleanSelectedName = (partner_name || '').replace(/[\[\]"]/g, '').trim();
      const fetchedPartnerEmail = await getWhitelistEmail(cleanSelectedName, partner_type);

      const proposalTable = partner_type === 'provider'
        ? 'provider_proposals'
        : 'installer_proposals';
      const { data: selectedProposal, error: selectedProposalError } = await supabase
        .from(proposalTable)
        .select('vat_registered, vat_rate, prices_include_tax')
        .eq('lead_id', lead_id)
        .eq('entity_name', cleanSelectedName)
        .maybeSingle();

      if (selectedProposalError) {
        return NextResponse.json({ error: `Database error: ${selectedProposalError.message}` }, { status: 500 });
      }
      if (!selectedProposal) {
        return NextResponse.json({ error: 'Selected proposal not found.' }, { status: 404 });
      }

      if (partner_type === 'provider') {
        updateData.assigned_provider = cleanSelectedName;
        updateData.provider_email = fetchedPartnerEmail;
        updateData.provider_vat_registered = selectedProposal.vat_registered;
        updateData.provider_vat_rate = selectedProposal.vat_rate;
        updateData.provider_prices_include_tax = selectedProposal.prices_include_tax;
        updateData.status = 'provider_selected';
      } else {
        updateData.assigned_installer = cleanSelectedName;
        updateData.installer_email = fetchedPartnerEmail;
        updateData.installer_vat_registered = selectedProposal.vat_registered;
        updateData.installer_vat_rate = selectedProposal.vat_rate;
        updateData.installer_prices_include_tax = selectedProposal.prices_include_tax;
        updateData.status = 'installer_selected';
      }

      selectionCompletesProjectTeam = partner_type === 'provider'
        ? Boolean(cleanSelectedName && currentLead.assigned_installer && !currentLead.assigned_provider)
        : Boolean(cleanSelectedName && currentLead.assigned_provider && !currentLead.assigned_installer);

      const customerEmail = currentLead?.customer_email || currentLead?.quote_details?.email;
      const customerName = currentLead?.customer_name || 'Valued Customer';

      try {
        await resend.emails.send({
          from: 'AZPHUR Operations <notifications@azphur.com>',
          to: [fetchedPartnerEmail],
          bcc: ADMIN_NOTIFY_LIST,
          subject: `🎉 Congratulations! You have been selected by ${customerName}`,
          html: `
            <div style="font-family: Arial, sans-serif; color: #1d1d1f; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
              <h2 style="color: #0891b2; margin-top: 0;">Project Assigned!</h2>
              <p>The customer <strong>${customerName}</strong> (${customerEmail || 'email unavailable'}) has selected you as the official project ${partner_type}.</p>
              <p>Please open your AZPHUR partner area and begin the formal quotation phase.</p>
              <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 15px 0;" />
              <p style="font-size: 10px; color: #64748b; text-align: center;">AZPHUR Distributed Network System</p>
            </div>
          `
        });
      } catch (e) {
        console.error("Error sending email to selected partner:", e);
      }

      const rawAcceptedList = partner_type === 'provider' 
        ? currentLead?.partner_accepted_by 
        : currentLead?.installer_accepted_by;
      
      let acceptedList: string[] = [];
      if (typeof rawAcceptedList === 'string' && rawAcceptedList.trim() !== '') {
        try { acceptedList = JSON.parse(rawAcceptedList); } catch { acceptedList = rawAcceptedList.split(',').map((s: string) => s.trim()); }
      } else if (Array.isArray(rawAcceptedList)) {
        acceptedList = rawAcceptedList;
      }

      for (const unchosenName of acceptedList) {
        if (unchosenName && unchosenName.toLowerCase().trim() !== cleanSelectedName.toLowerCase().trim()) {
          const unchosenEmail = await getWhitelistEmail(unchosenName, partner_type);
          try {
            await resend.emails.send({
              from: 'AZPHUR Operations <notifications@azphur.com>',
              to: [unchosenEmail],
              bcc: ADMIN_NOTIFY_LIST,
              subject: `AZPHUR Network Update: Request Update for ${customerName}`,
              html: `
                <div style="font-family: Arial, sans-serif; color: #1d1d1f; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
                  <h2 style="color: #b45309; margin-top: 0;">Lead Status Update</h2>
                  <p>Thank you for confirming your availability for <strong>${customerName}</strong> (${customerEmail || 'email unavailable'}).</p>
                  <p>The customer selected another ${partner_type} for this project. Your account remains online and you can continue receiving and reviewing other AZPHUR leads.</p>
                  <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 15px 0;" />
                  <p style="font-size: 10px; color: #64748b; text-align: center;">AZPHUR Distributed Network System</p>
                </div>
              `
            });
          } catch (e) {
            console.error("Error sending email to unchosen partner:", e);
          }
        }
      }
    }

    if (action === 'assign_provider' && assigned_provider !== undefined) {
      updateData.assigned_provider = assigned_provider;
      updateData.status = 'CONTRACT_ACTIVE_PROVIDER';
    }
    if (action === 'assign_installer' && assigned_installer !== undefined) {
      updateData.assigned_installer = assigned_installer;
      updateData.status = 'CONTRACT_ACTIVE_INSTALLER';
    }

    if (deal_value !== undefined) updateData.deal_value = deal_value;
    if (deposit_amount !== undefined) updateData.provider_downpayment = deposit_amount;
    if (provider_downpayment !== undefined) updateData.provider_downpayment = provider_downpayment;
    if (final_deal !== undefined) updateData.provider_balance = final_deal;
    if (provider_balance !== undefined) updateData.provider_balance = provider_balance;

    if (installer_downpayment !== undefined) updateData.installer_downpayment = installer_downpayment;
    if (installer_balance !== undefined) updateData.installer_balance = installer_balance;

    let triggeredPaymentTarget: string | null = null;

    if (payment_target === 'project_downpayment') {
      const providerAmount = Number(currentLead.provider_downpayment || 0);
      const installerAmount = Number(currentLead.installer_downpayment || 0);

      if (providerAmount <= 0 || installerAmount <= 0) {
        return NextResponse.json({ error: 'Both project down-payment allocations must be greater than zero.' }, { status: 409 });
      }

      updateData.provider_paid = true;
      updateData.installer_paid = true;
      updateData.status = 'PROJECT_DOWNPAYMENT_PAID_MOCK';
      triggeredPaymentTarget = 'project_downpayment';
    } else if (payment_target === 'project_final') {
      const providerFinalAmount = Number(currentLead.provider_balance || 0);
      const installerFinalAmount = Number(currentLead.installer_balance || 0);

      if (!currentLead.provider_paid || !currentLead.installer_paid) {
        return NextResponse.json({ error: 'Project down payment must be completed first.' }, { status: 409 });
      }

      if (!currentLead.provider_balance_unlocked || !currentLead.installer_balance_unlocked) {
        return NextResponse.json({ error: 'Both final allocations must be approved before final payment.' }, { status: 409 });
      }

      if (providerFinalAmount <= 0 || installerFinalAmount <= 0) {
        return NextResponse.json({ error: 'Both final project allocations must be greater than zero.' }, { status: 409 });
      }

      updateData.provider_balance_paid = true;
      updateData.installer_balance_paid = true;
      updateData.status = 'PROJECT_COMPLETED_MOCK';
      triggeredPaymentTarget = 'project_final';
    } else if (['provider_initial', 'provider_final', 'installer_initial', 'installer_final'].includes(payment_target)) {
      return NextResponse.json({ error: 'Legacy split-payment targets are disabled. Use the consolidated AZPHUR project payment flow.' }, { status: 410 });
    }

    const { data, error } = await supabase
      .from('leads')
      .update(updateData)
      .eq('id', lead_id)
      .select();

    if (error) {
      console.error('--- SUPABASE PATCH UPDATE ERROR ---', error.message);
      return NextResponse.json({ 
        success: false, 
        error: `Database update failed: ${error.message}` 
      }, { status: 500 });
    }

    const updatedLead = data?.[0] || null;

    if (updatedLead && quotationNotification) {
      const customerEmail = updatedLead.customer_email || updatedLead.quote_details?.email;
      const customerName = updatedLead.customer_name || 'Valued Customer';
      if (customerEmail) {
        void resend.emails.send({
            from: 'AZPHUR Operations <notifications@azphur.com>',
            to: [customerEmail],
            bcc: ADMIN_NOTIFY_LIST,
            subject: `AZPHUR Update: ${quotationNotification.entityName} submitted project pricing`,
            html: `
              <div style="font-family: Arial, sans-serif; color: #1d1d1f; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
                <h2 style="color: #0891b2; margin-top: 0;">Project Pricing Submitted</h2>
                <p>Hi <strong>${customerName}</strong>,</p>
                <p><strong>${quotationNotification.entityName}</strong> has submitted its ${quotationNotification.entityType} pricing and project terms for your solar project.</p>
                <p>Open AZPHUR to review the updated proposal and track the remaining project pricing steps.</p>
                <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 15px 0;" />
                <p style="font-size: 10px; color: #64748b; text-align: center;">AZPHUR Distributed Network System</p>
              </div>
            `
          }).catch((proposalEmailError) => console.error('Failed to send pricing-submitted email:', proposalEmailError));
      }
    }

    const providerFinalPriceReadyNow = Number(updatedLead?.provider_downpayment || 0) > 0 && Number(updatedLead?.provider_balance || 0) > 0;
    const installerFinalPriceReadyNow = Number(updatedLead?.installer_downpayment || 0) > 0 && Number(updatedLead?.installer_balance || 0) > 0;
    const providerJustCompletedPricing = providerFinalPriceReadyNow && !providerFinalPriceReadyBefore;
    const installerJustCompletedPricing = installerFinalPriceReadyNow && !installerFinalPriceReadyBefore;
    const finalPriceJustBecameReady =
      providerFinalPriceReadyNow && installerFinalPriceReadyNow &&
      !(providerFinalPriceReadyBefore && installerFinalPriceReadyBefore);

    if (updatedLead && (providerJustCompletedPricing || installerJustCompletedPricing || finalPriceJustBecameReady)) {
      const customerEmail = updatedLead.customer_email || updatedLead.quote_details?.email;
      const customerName = updatedLead.customer_name || 'Valued Customer';
      const readyBy = [
        providerJustCompletedPricing ? updatedLead.assigned_provider || 'Provider' : null,
        installerJustCompletedPricing ? updatedLead.assigned_installer || 'Installer' : null
      ].filter(Boolean).join(' and ');

      if (customerEmail && readyBy) {
        void resend.emails.send({
          from: 'AZPHUR Operations <notifications@azphur.com>',
          to: [customerEmail],
          bcc: ADMIN_NOTIFY_LIST,
          subject: finalPriceJustBecameReady
            ? 'AZPHUR Final Project Price Is Ready'
            : `AZPHUR Pricing Update from ${readyBy}`,
          html: `
            <div style="font-family: Arial, sans-serif; color: #1d1d1f; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
              <h2 style="color: #0891b2; margin-top: 0;">${finalPriceJustBecameReady ? 'Final Project Price Available' : 'Project Pricing Updated'}</h2>
              <p>Hi <strong>${customerName}</strong>,</p>
              <p><strong>${readyBy}</strong> has completed its final project pricing for your AZPHUR solar project.</p>
              <p>${finalPriceJustBecameReady ? 'Both provider and installer final prices are now ready. Open AZPHUR to choose Pay Direct or Request Financing.' : 'The remaining project partner must still complete its final pricing before the full project total is available.'}</p>
              <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 15px 0;" />
              <p style="font-size: 10px; color: #64748b; text-align: center;">AZPHUR Distributed Network System</p>
            </div>
          `
        }).catch((finalPricingEmailError) => console.error('Failed to send final pricing email:', finalPricingEmailError));
      }

      if (finalPriceJustBecameReady) {
        void (async () => {
          const { data: contract } = await supabase
            .from('funding_contracts')
            .select('funding_partner_id')
            .eq('lead_id', updatedLead.id)
            .in('contract_status', ['pending_customer_acceptance', 'active'])
            .maybeSingle();
          if (!contract?.funding_partner_id) return;

          const { data: fundingPartner } = await supabase
            .from('funding_partner_whitelist')
            .select('email,display_name')
            .eq('id', contract.funding_partner_id)
            .maybeSingle();
          if (!fundingPartner?.email) return;

          await resend.emails.send({
            from: 'AZPHUR Operations <notifications@azphur.com>',
            to: [fundingPartner.email],
            bcc: ADMIN_NOTIFY_LIST,
            subject: 'AZPHUR Final Project Price Is Ready for Your Funded Deal',
            html: `
              <div style="font-family: Arial, sans-serif; color: #1d1d1f; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
                <h2 style="color: #0891b2; margin-top: 0;">Final Project Price Available</h2>
                <p>Hi <strong>${fundingPartner.display_name || 'Funding Partner'}</strong>,</p>
                <p>Both provider and installer final prices are ready for a project linked to your AZPHUR funding workflow.</p>
                <p>Open your funding portal to review the project and continue the authorized financing process.</p>
                <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 15px 0;" />
                <p style="font-size: 10px; color: #64748b; text-align: center;">AZPHUR Distributed Network System</p>
              </div>
            `
          });
        })().catch((fundingPartnerEmailError) => console.error('Failed to notify funding partner about final pricing:', fundingPartnerEmailError));
      }
    }

    if (updatedLead && selectionCompletesProjectTeam) {
      const customerEmail = updatedLead.customer_email || updatedLead.quote_details?.email;
      const projectRecipients = [...new Set([
        updatedLead.provider_email,
        updatedLead.installer_email,
        ...ADMIN_NOTIFY_LIST
      ].filter(Boolean))];
      if (customerEmail) {
        try {
          await resend.emails.send({
            from: 'AZPHUR Operations <notifications@azphur.com>',
            to: [customerEmail],
            bcc: projectRecipients,
            subject: 'Your AZPHUR Solar Project Team Is Confirmed',
            html: `
              <div style="font-family: Arial, sans-serif; color: #1d1d1f; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
                <h2 style="color: #0891b2; margin-top: 0;">Project Team Confirmed</h2>
                <p>Your selected AZPHUR project team is now complete.</p>
                <p><strong>Provider:</strong> ${updatedLead.assigned_provider}</p>
                <p><strong>Installer:</strong> ${updatedLead.assigned_installer}</p>
                <p>The project can now continue through quotation finalization and milestone payments inside AZPHUR.</p>
                <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 15px 0;" />
                <p style="font-size: 10px; color: #64748b; text-align: center;">AZPHUR Distributed Network System</p>
              </div>
            `
          });
        } catch (projectTeamEmailError) {
          console.error('Failed to send project-team confirmation email:', projectTeamEmailError);
        }
      }
    }

    if (triggeredPaymentTarget && updatedLead) {
      const customerEmail = updatedLead.customer_email || updatedLead.quote_details?.email;
      const provName = updatedLead.assigned_provider || 'Provider';
      const instName = updatedLead.assigned_installer || 'Installer';
      const isConsolidated = triggeredPaymentTarget.startsWith('project_');
      const senderEntity = triggeredPaymentTarget.startsWith('provider') ? provName : instName;
      const paymentLabel = triggeredPaymentTarget === 'project_downpayment'
        ? 'AZPHUR PROJECT DOWN PAYMENT'
        : triggeredPaymentTarget === 'project_final'
          ? 'AZPHUR PROJECT FINAL BALANCE'
          : triggeredPaymentTarget.toUpperCase();

      try {
        if (customerEmail) {
          await resend.emails.send({
            from: 'AZPHUR Operations <notifications@azphur.com>',
            to: [customerEmail],
            bcc: [...new Set([
              updatedLead.provider_email,
              updatedLead.installer_email,
              ...ADMIN_NOTIFY_LIST
            ].filter(Boolean))],
            subject: `AZPHUR Test Payment Update: ${paymentLabel}`,
            html: `
              <div style="font-family: Arial, sans-serif; color: #1d1d1f; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #e2e8f0; border-radius: 12px;">
                <h2 style="color: #0891b2; margin-top: 0;">Test Payment Milestone Confirmed</h2>
                <p>The mock <strong>${paymentLabel}</strong> has been recorded for your AZPHUR project.</p>
                ${isConsolidated
                  ? `<p>Internal allocation: <strong>${provName}</strong> (provider) + <strong>${instName}</strong> (installer).</p>`
                  : `<p>Connected partner: <strong>${senderEntity}</strong>.</p>`}
                <p style="padding: 10px; background: #fef9c3; color: #854d0e; border-radius: 6px; font-weight: bold;">TEST MODE - NO REAL MONEY MOVED. THIS IS NOT AN ESCROW CONFIRMATION.</p>
                <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 15px 0;" />
                <p style="font-size: 10px; color: #64748b; text-align: center;">AZPHUR Distributed Network System</p>
              </div>
            `
          });
        }
      } catch (payEmailErr) {
        console.error("Failed to send payment confirmation email:", payEmailErr);
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Lead updated successfully via server API.',
      payment_mode: triggeredPaymentTarget ? 'mock' : undefined,
      payment_target: triggeredPaymentTarget,
      updated_lead: updatedLead
    }, { status: 200 });

  } catch (error) {
    console.error('Internal Server PATCH Error:', error);
    return NextResponse.json({ error: 'Internal server error.' }, { status: 500 });
  }
}

/**
 * ----------------------------------------------------------------
 * DELETE: REMOVE LEAD
 * ----------------------------------------------------------------
 */
export async function DELETE(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const leadId = searchParams.get('lead_id');

    if (!leadId) {
      return NextResponse.json({ error: 'Missing lead_id parameter.' }, { status: 400 });
    }

    const { error } = await supabase
      .from('leads')
      .delete()
      .eq('id', leadId);

    if (error) {
      return NextResponse.json({ error: 'Failed to delete lead.' }, { status: 500 });
    }

    return NextResponse.json({ success: true, message: 'Record deleted.' }, { status: 200 });
  } catch (err: any) {
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

