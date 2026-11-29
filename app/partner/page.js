"use client";

function proposalPresentationHTML(proposal, provider) {
  const escape = (value) => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])).replace(/\r?\n/g, '<br/>');
  const fields = [['partner_description','About this partner'],['proposal_description','Proposed solution'],['inclusions','Included'],['exclusions','Excluded'],['valid_until','Proposal valid until'],['special_conditions','Special conditions'], ...(provider ? [['equipment_warranty','Equipment warranty']] : [])];
  return fields.filter(([key]) => String(proposal?.[key] ?? '').trim()).map(([key,label]) => '<div style="margin:12px 0;overflow-wrap:anywhere;page-break-inside:avoid"><strong>' + label + '</strong><div>' + escape(proposal[key]) + '</div></div>').join('');
}



import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { supabase } from '@/lib/supabase';

export default function PartnerDashboard() {
  const [shipments, setShipments] = useState([]);
  const [installerInventory, setInstallerInventory] = useState([]);
  const [incomingLeads, setIncomingLeads] = useState([]);
  const [selectedEntityName, setSelectedEntityName] = useState('');
  const [entityType, setEntityType] = useState(null); 
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [authError, setAuthError] = useState('');
  const [showNotificationsModal, setShowNotificationsModal] = useState(false);
  const [unlockedLeads, setUnlockedLeads] = useState({});
  const [leadActions, setLeadActions] = useState({});
  const [savingLeadIds, setSavingLeadIds] = useState({});
  const [taxProfile, setTaxProfile] = useState({
    vatRegistered: false,
    vatRate: 0,
    pricesIncludeTax: false
  });

  const [quoteInputs, setQuoteInputs] = useState({});
  const [partnerDescription, setPartnerDescription] = useState('');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileLoaded, setProfileLoaded] = useState(false);
  useEffect(() => {
    let active = true;
    setProfileLoaded(false);
    setPartnerDescription('');
    if (entityType !== 'provider' && entityType !== 'installer') return;
    (async () => {
      try {
        const { data } = await supabase.auth.getSession();
        if (!data.session) return;
        const response = await fetch('/api/v1/partner-profile?entity_type=' + entityType, { headers: { Authorization: 'Bearer ' + data.session.access_token }, cache: 'no-store' });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Unable to load partner profile.');
        if (active) { setPartnerDescription(result.partner_description || ''); setProfileLoaded(true); }
      } catch (error) { console.error('Partner profile load failed:', error); }
    })();
    return () => { active = false; };
  }, [entityType, selectedEntityName]);
  async function savePartnerDescription() {
    setProfileSaving(true);
    try {
      const { data } = await supabase.auth.getSession();
      if (!data.session) throw new Error('Authentication required.');
      const response = await fetch('/api/v1/partner-profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + data.session.access_token }, body: JSON.stringify({ entity_type: entityType, partner_description: partnerDescription }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Unable to save profile.');
      alert('Partner presentation saved. It will be used for new proposals.');
    } catch (error) { alert(error.message || 'Unable to save profile.'); }
    finally { setProfileSaving(false); }
  }

  const [savingItem, setSavingItem] = useState(false);
  const [formSku, setFormSku] = useState('');
  const [formName, setFormName] = useState('');
  const [formCategory, setFormCategory] = useState('SOLAR');
  const [formPrice, setFormPrice] = useState('');
  const [formQuantity, setFormQuantity] = useState('');
  const [formImage, setFormImage] = useState('');

  const [instFormSku, setInstFormSku] = useState('');
  const [instFormName, setInstFormName] = useState('');
  const [instFormCategory, setInstFormCategory] = useState('LABOR_AND_SERVICES');
  const [instFormPrice, setInstFormPrice] = useState('');
  const [instFormQuantity, setInstFormQuantity] = useState('');
  const [instFormDescription, setInstFormDescription] = useState('');
  const [savingInstItem, setSavingInstItem] = useState(false);


  // Header "detach" on scroll: presentation only (toggles a CSS class on the nav).
  useEffect(() => {
    let raf = 0;
    let floating = false;
    const apply = () => {
      raf = 0;
      const y = window.scrollY || document.documentElement.scrollTop || 0;
      const next = floating ? y > 6 : y > 36;
      if (next !== floating) {
        floating = next;
        const nav = document.querySelector('.nav-partner');
        if (nav) nav.classList.toggle('is-floating', floating);
      }
    };
    const onScroll = () => { if (!raf) raf = window.requestAnimationFrame(apply); };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    onScroll();
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, [mounted, checkingAuth]);

  useEffect(() => {
    setMounted(true);
    checkActiveSession();
  }, []);

  useEffect(() => {
    if (!mounted || (!isAdmin && (!entityType || !selectedEntityName))) return;

    const leadsChannel = supabase
      .channel(`partner-leads-${entityType || 'admin'}`)
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'leads' },
        () => fetchIncomingLeads(entityType, selectedEntityName, isAdmin)
      )
      .subscribe();

    return () => {
      supabase.removeChannel(leadsChannel);
    };
  }, [mounted, entityType, selectedEntityName, isAdmin]);

  const normalizeTaxProfile = (record = {}) => ({
    vatRegistered: Boolean(record.vat_registered ?? record.is_vat_registered ?? false),
    vatRate: Math.max(Number(record.vat_rate ?? 0) || 0, 0),
    pricesIncludeTax: Boolean(record.prices_include_tax ?? false)
  });

  const normalizeEntityName = (value = '') =>
    String(value || '').replace(/[\[\]"]/g, '').toLowerCase().replace(/[\s_-]/g, '').trim();

  const parseEntityList = (raw) => {
    if (Array.isArray(raw)) return raw;
    if (typeof raw === 'string' && raw.trim() !== '') {
      try {
        const parsed = JSON.parse(raw);
        return Array.isArray(parsed) ? parsed : [parsed];
      } catch {
        return raw.split(',').map(item => item.trim()).filter(Boolean);
      }
    }
    return raw ? [raw] : [];
  };

  const addCurrentEntityToLeadList = (lead, column, entityName) => {
    const entries = parseEntityList(lead?.[column]);
    if (!entries.some(entry => normalizeEntityName(entry) === normalizeEntityName(entityName))) {
      entries.push(entityName);
    }
    return entries;
  };

  const calculateTaxBreakdown = (amount, profile = taxProfile) => {
    const safeAmount = Math.max(Number(amount) || 0, 0);
    const rate = profile.vatRegistered ? Math.max(Number(profile.vatRate) || 0, 0) : 0;

    if (rate === 0) return { base: safeAmount, vat: 0, total: safeAmount };

    if (profile.pricesIncludeTax) {
      const base = safeAmount / (1 + rate / 100);
      return { base, vat: safeAmount - base, total: safeAmount };
    }

    const vat = safeAmount * (rate / 100);
    return { base: safeAmount, vat, total: safeAmount + vat };
  };

  const hiddenLeadStorageKey = (userId, role) => `azphur:hidden-leads:${userId}:${role}`;

  const readLocalHiddenLeadIds = (userId, role) => {
    if (typeof window === 'undefined' || !userId || !role) return new Set();
    try {
      const saved = JSON.parse(window.localStorage.getItem(hiddenLeadStorageKey(userId, role)) || '[]');
      return new Set(Array.isArray(saved) ? saved : []);
    } catch {
      return new Set();
    }
  };

  const rememberLocallyHiddenLead = (userId, role, leadId) => {
    if (typeof window === 'undefined' || !userId || !role) return;
    const hiddenIds = readLocalHiddenLeadIds(userId, role);
    hiddenIds.add(leadId);
    window.localStorage.setItem(hiddenLeadStorageKey(userId, role), JSON.stringify([...hiddenIds]));
  };

  // Hide only from the current account's dashboard. The original lead is never deleted.
  const handleDeleteLead = async (leadId) => {
    if (!window.confirm("Are you sure you want to clear this completed record from your dashboard? This action will not affect other parties.")) {
      return;
    }

    try {
      const { data: authData } = await supabase.auth.getSession();
      const currentUser = authData.session?.user;
      if (!currentUser || !entityType) throw new Error('Authenticated partner profile required.');

      // Keep the view clean immediately, even if the optional cloud hide record
      // has not yet been configured with its Supabase table/RLS policy.
      rememberLocallyHiddenLead(currentUser.id, entityType, leadId);
      setIncomingLeads(prev => prev.filter(q => q.id !== leadId));

      const { error } = await supabase
        .from('partner_hidden_leads')
        .insert({
          lead_id: leadId,
          user_id: currentUser.id,
          partner_email: currentUser.email?.toLowerCase().trim() || null,
          entity_type: entityType
        });

      // A duplicate means this account already hid the record before; it is safe.
      if (error && error.code !== '23505') {
        console.warn('Cloud hide record was not saved; local view preference is active.', error.message || error);
      }
      alert("RECORD_HIDDEN: This project was removed only from your dashboard. The database record and other partner views were not affected.");
    } catch (err) {
      console.warn("Hide request fallback:", err?.message || err);
      alert("HIDE_ERROR: Please sign in again before removing a project from your view.");
    }
  };

  const generateAndDownloadOfficialPDF = async (lead = {}, proposalData = {}, type = 'provider') => {
    if (typeof window === 'undefined') return;

    try {
      const html2pdfModule = await import('html2pdf.js');
      const html2pdf = html2pdfModule.default || html2pdfModule;

      const customerName = lead?.customer_name || lead?.full_name || 'Valued Customer';
      const address = lead?.address || lead?.installation_address || 'Manila';
      
      const entityNameDisplay = proposalData?.entity_name || selectedEntityName || 'AZPHUR Partner';
      
      const panelModel = proposalData?.panel_model || 'N/A';
      const inverterBattery = proposalData?.inverter_battery || 'N/A';
      const basePrice = Number(proposalData?.base_price) || 0;
      const recommendedPrice = Number(proposalData?.recommended_price) || 0;
      
      const installPeriod = proposalData?.install_period || 'N/A';
      const workmanshipTerms = proposalData?.workmanship_terms || 'Standard Terms';
      const laborCost = Number(proposalData?.labor_cost) || 0;
      const proposalTaxProfile = {
        vatRegistered: Boolean(proposalData?.vat_registered),
        vatRate: Number(proposalData?.vat_rate) || 0,
        pricesIncludeTax: Boolean(proposalData?.prices_include_tax)
      };
      const proposalAmount = type === 'provider' ? basePrice : laborCost;
      const taxBreakdown = calculateTaxBreakdown(proposalAmount, proposalTaxProfile);
      
      const currentDate = new Date().toLocaleDateString();

      const element = document.createElement('div');
      element.innerHTML = `
        <div style="padding: 40px; font-family: Arial, sans-serif; color: #1d1d1f; max-width: 700px; margin: auto; background: #ffffff; border: 1px solid #e2e8f0;">
          <div style="border-bottom: 3px solid #0891b2; padding-bottom: 20px; margin-bottom: 25px; display: flex; justify-content: space-between; align-items: flex-start;">
            <div>
              <h1 style="margin: 0; font-size: 24px; color: #0891b2; letter-spacing: 2px; font-weight: 900;">AZPHUR</h1>
              <p style="margin: 4px 0 0; font-size: 11px; font-weight: 800; color: #475569; font-style: italic;">Shaping Sustainable Possibilities</p>
            </div>
            <div style="text-align: right; font-size: 10px; color: #64748b; font-family: monospace;">
              <p style="margin: 0; font-weight: bold; color: #0891b2;">PARTNER PROPOSAL // ${type.toUpperCase()}</p>
              <p style="margin: 2px 0;">DATE: ${currentDate}</p>
            </div>
          </div>

          <div style="background: #f8fafc; padding: 20px; border-radius: 10px; margin-bottom: 20px; font-size: 12px; line-height: 1.8; border: 1px solid #e2e8f0;">
            <p style="margin: 0;"><strong>CUSTOMER NAME:</strong> ${customerName}</p>
            <p style="margin: 0;"><strong>PROJECT ADDRESS:</strong> ${address}</p>
            <p style="margin: 0;"><strong>VERIFIED ${type.toUpperCase()}:</strong> ${entityNameDisplay}</p>
            <hr style="border: 0; border-top: 1px solid #cbd5e1; margin: 12px 0;" />
            
            ${type === 'provider' ? `
              <p style="margin: 0;"><strong>PANEL MODEL:</strong> ${panelModel}</p>
              <p style="margin: 0;"><strong>INVERTER / BATTERY:</strong> ${inverterBattery}</p>
              <p style="margin: 0;"><strong>BASE PRICE:</strong>  ₱ ${taxBreakdown.base.toLocaleString(undefined, {minimumFractionDigits: 2})}</p>
              <p style="margin: 0;"><strong>RECOMMENDED PRICE:</strong>  ₱ ${recommendedPrice.toLocaleString()}</p>
            ` : `
              <p style="margin: 0;"><strong>INSTALLATION PERIOD:</strong> ${installPeriod}</p>
              <p style="margin: 0;"><strong>WORKMANSHIP TERMS:</strong> ${workmanshipTerms}</p>
              <p style="margin: 0;"><strong>LABOR COST:</strong>  ₱ ${taxBreakdown.base.toLocaleString(undefined, {minimumFractionDigits: 2})}</p>
            `}
            ${proposalPresentationHTML(proposalData, type === 'provider')}
            <p style="margin: 8px 0 0;"><strong>TAX PROFILE:</strong> ${proposalTaxProfile.vatRegistered ? `VAT ${proposalTaxProfile.vatRate}%` : 'NON-VAT'}</p>
            <p style="margin: 0;"><strong>VAT AMOUNT:</strong>  ₱ ${taxBreakdown.vat.toLocaleString(undefined, {minimumFractionDigits: 2})}</p>
            <p style="margin: 0;"><strong>PARTNER PAYABLE TOTAL:</strong>  ₱ ${taxBreakdown.total.toLocaleString(undefined, {minimumFractionDigits: 2})}</p>
          </div>

          <div style="font-size: 10px; color: #475569; line-height: 1.6; border-top: 1px solid #cbd5e1; padding-top: 15px; text-align: center;">
            <p style="margin: 0;">AZPHUR Network: This document represents an active proposal from the verified partner network.</p>
          </div>
        </div>
      `;

      document.body.appendChild(element);

      const fileIdSnippet = lead?.id ? lead.id.split('-')[0].toUpperCase() : 'PROPOSAL';
      const opt = {
        margin: 10,
        filename: `AZPHUR Proposal ${type} ${entityNameDisplay.replace(/\s+/g, ' ')} ${fileIdSnippet}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };

      await html2pdf().set(opt).from(element).save();
      document.body.removeChild(element);

    } catch (err) {
      console.error("Errore generazione PDF:", err);
      alert("PDF_GENERATION_FAILED: " + err.message);
    }
  };
  
  async function saveDetailedQuotation(leadId, currentEntityType, isFinalQuote = false) {
    const inputState = quoteInputs[leadId] || {};
    let cleanEntityName = (selectedEntityName || '').trim();

    let proposalPayload = currentEntityType === 'provider' ? {
      lead_id: leadId,
      entity_name: cleanEntityName,
      panel_model: inputState.panelModel || '',
      inverter_battery: inputState.inverterBattery || '',
      base_price: inputState.basePrice ? Number(inputState.basePrice) : null,
      recommended_price: Number(inputState.recommendedPrice || 0),
      extra_options: inputState.extraOptions || [],
      vat_registered: taxProfile.vatRegistered,
      vat_rate: taxProfile.vatRate,
      prices_include_tax: taxProfile.pricesIncludeTax
    } : {
      lead_id: leadId,
      entity_name: cleanEntityName,
      install_period: inputState.installPeriod || '',
      workmanship_terms: inputState.workmanshipTerms || '',
      labor_cost: Number(inputState.laborCost || 0),
      vat_registered: taxProfile.vatRegistered,
      vat_rate: taxProfile.vatRate,
      prices_include_tax: taxProfile.pricesIncludeTax
    };

    const partnerBaseAmount = currentEntityType === 'provider'
      ? Number(inputState.basePrice || 0)
      : Number(inputState.laborCost || 0);
    const dpPercentVal = inputState.downpaymentPercent !== undefined ? Number(inputState.downpaymentPercent) : 30;

    // FINAL QUOTE: the selected provider/installer must set a fresh final price here.
    // Do not reuse the earlier proposal price as the final contract price.
    if (!Number.isFinite(partnerBaseAmount) || partnerBaseAmount <= 0) {
      alert('Enter the final project price before locking the quote.');
      return;
    }
    const partnerTaxBreakdown = calculateTaxBreakdown(partnerBaseAmount);
    const calculatedDownpayment = (partnerTaxBreakdown.total * dpPercentVal) / 100;
    const calculatedBalance = partnerTaxBreakdown.total - calculatedDownpayment;

    let leadUpdatePayload = currentEntityType === 'provider' ? {
      provider_downpayment: calculatedDownpayment,
      provider_downpayment_pct: dpPercentVal,
      provider_balance: calculatedBalance,
      provider_vat_registered: taxProfile.vatRegistered,
      provider_vat_rate: taxProfile.vatRate,
      provider_prices_include_tax: taxProfile.pricesIncludeTax
    } : {
      installer_downpayment: calculatedDownpayment,
      installer_downpayment_pct: dpPercentVal,
      installer_balance: calculatedBalance,
      installer_vat_registered: taxProfile.vatRegistered,
      installer_vat_rate: taxProfile.vatRate,
      installer_prices_include_tax: taxProfile.pricesIncludeTax
    };

    // UX-only state: prevent duplicate clicks and show immediate feedback while the
    // existing quotation flow completes. No payloads, links or database logic change.
    setSavingLeadIds(prev => ({ ...prev, [leadId]: true }));

    try {
      const { data: authData } = await supabase.auth.getSession();
      const accessToken = authData.session?.access_token;
      if (!accessToken) throw new Error('Authentication required.');

      const notificationResponse = await fetch('/api/v1/solar-leads', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          action: 'save_quotation',
          entity_type: currentEntityType,
          ...proposalPayload,
          ...(!isFinalQuote ? Object.fromEntries(["proposal_description","inclusions","exclusions","valid_until","special_conditions","equipment_warranty"].filter(key => entityType === 'provider' || key !== 'equipment_warranty').map(key => [key, inputState[key] || ''])) : {}),
          ...(isFinalQuote ? leadUpdatePayload : {})
        })
      });
      const notificationResult = await notificationResponse.json();
      if (!notificationResponse.ok || !notificationResult.success) {
        throw new Error(notificationResult.error || 'Unable to finalize the quotation notification.');
      }

      alert(isFinalQuote
        ? `${currentEntityType.toUpperCase()} final quote and payment pricing successfully saved & locked!`
        : `${currentEntityType.toUpperCase()} proposal successfully saved!`);
      
      setUnlockedLeads(prev => ({ ...prev, [`saved_${leadId}`]: true }));
      await fetchIncomingLeads();

    } catch (err) {
      alert("Error while saving proposal: " + err.message);
    } finally {
      setSavingLeadIds(prev => {
        const next = { ...prev };
        delete next[leadId];
        return next;
      });
    }
  }

  async function checkActiveSession() {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!session || !session.user?.email) {
        setAuthError('ACCESS DENIED: Please sign in with an authorized partner or installer account.');
        setCheckingAuth(false);
        return;
      }

      const userEmail = session.user.email.toLowerCase().trim();

      if (userEmail.includes('admin') || userEmail === 'admin@azphur.com') {
        setIsAdmin(true);
        setEntityType('admin');
        fetchAllPartnersOverview();
        fetchAllInstallersOverview();
        fetchIncomingLeads('admin', '', true);
        setCheckingAuth(false);
        return;
      }

      const { data: providerData } = await supabase
        .from('partner_whitelist')
        .select('*')
        .eq('email', userEmail)
        .maybeSingle();

      if (providerData) {
        const formattedProvider = providerData.provider_name.trim();
        setSelectedEntityName(formattedProvider);
        setEntityType('provider');
        setTaxProfile(normalizeTaxProfile(providerData));
        fetchPartnerCargo(formattedProvider);
        fetchIncomingLeads('provider', formattedProvider, false);
        setCheckingAuth(false);
        return;
      }

      const { data: installerData } = await supabase
        .from('installers_whitelist')
        .select('*')
        .eq('email', userEmail)
        .maybeSingle();

      if (installerData) {
        const rawName = installerData.installer_name || installerData.name || userEmail.split('@')[0];
        const formattedInstaller = rawName.trim();
        setSelectedEntityName(formattedInstaller);
        setEntityType('installer');
        setTaxProfile(normalizeTaxProfile(installerData));
        fetchInstallerCargo(formattedInstaller);
        fetchIncomingLeads('installer', formattedInstaller, false);
        setCheckingAuth(false);
        return;
      }

      setAuthError(`ACCESS_DENIED: The email (${userEmail}) is not registered in partner or installer whitelist tables.`);
    } catch (err) {
      console.error("Auth session check error:", err);
      setAuthError('SYSTEM_ERROR: Failed to verify session against database.');
    } finally {
      setCheckingAuth(false);
    }
  }

  function handleQuoteInputChange(leadId, field, value) {
    setQuoteInputs(prev => ({
      ...prev,
      [leadId]: {
        ...(prev[leadId] || { basePrice: '', recommendedPrice: '', downpaymentPercent: 30 }),
        [field]: value
      }
    }));
  }

  async function fetchAllPartnersOverview() {
    setLoading(true);
    try {
      const { data } = await supabase.from('provider_inventory').select('*');
      if (data && Array.isArray(data)) setShipments(data);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  async function fetchAllInstallersOverview() {
    try {
      const { data } = await supabase.from('installer_data_inventory').select('*');
      if (data && Array.isArray(data)) setInstallerInventory(data);
    } catch (err) {
      console.error(err);
    }
  }

  async function fetchPartnerCargo(name) {
    if (!name) return;
    setLoading(true);
    try {
      const cleanName = name.trim();
      const { data, error } = await supabase
        .from('provider_inventory')
        .select('*')
        .ilike('provider_name', `%${cleanName}%`);

      if (error) throw error;
      setShipments(data || []);
    } catch (err) {
      console.error("Error fetching partner cargo:", err);
      setShipments([]);
    } finally {
      setLoading(false);
    }
  }

  async function fetchInstallerCargo(name) {
    if (!name) return;
    setLoading(true);
    try {
      const cleanName = name.trim();
      const { data, error } = await supabase
        .from('installer_data_inventory')
        .select('*')
        .ilike('installer_name', `%${cleanName}%`);

      if (error) throw error;
      setInstallerInventory(data || []);
    } catch (err) {
      console.error("Error fetching installer cargo:", err);
      setInstallerInventory([]);
    } finally {
      setLoading(false);
    }
  }

  function generateAndDownloadClientBroadcastPDF(lead) {
    let pdfData = {};
    try {
      pdfData = typeof lead.quote_pdf_data === 'string' ? JSON.parse(lead.quote_pdf_data) : (lead.quote_pdf_data || {});
    } catch (e) {
      pdfData = {};
    }

    const clientName = lead.customer_name || pdfData.full_name || 'Customer';
    const clientEmail = lead.customer_email || pdfData.corporate_email || 'N/A';
    const clientPhone = lead.customer_phone || pdfData.mobile_phone || 'N/A';
    const clientAddress = lead.address || pdfData.installation_address || 'N/A';
    const monthlyBill = lead.monthly_bill || pdfData.monthly_utility_bill || '0';
    const roofType = lead.roof_type || pdfData.roof_structure || 'N/A';
    const objective = lead.objective || pdfData.energy_objective || 'N/A';
    const projectDesc = lead.project_description || lead.notes || 'N/A';
    const txId = lead.id ? lead.id.split('-')[0].toUpperCase() : 'BROADCAST';
    
    const today = new Date();
    const currentDate = String(today.getDate()).padStart(2, '0') + '/' + 
                        String(today.getMonth() + 1).padStart(2, '0') + '/' + 
                        today.getFullYear();

    const htmlContent = `
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8">
          <meta name="viewport" content="width=device-width, initial-scale=1.0">
          <title>AZPHUR Solar Quotation Broadcast - ${clientName}</title>
          <style>
            body { 
              font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; 
              padding: 20px; 
              margin: 0;
              color: #1e293b; 
              background-color: #f8fafc;
            }
            .container {
              max-width: 600px;
              margin: 0 auto;
              background: #ffffff;
              padding: 24px;
              border-radius: 12px;
              box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.05);
            }
            .header { 
              text-align: center; 
              border-bottom: 2px solid #0891b2; 
              padding-bottom: 18px; 
              margin-bottom: 24px; 
            }
            .header h1 { 
              color: #0891b2; 
              margin: 0 0 8px 0; 
              font-size: 22px; 
              letter-spacing: 0.5px;
            }
            .header p {
              margin: 0;
              font-size: 13px;
              color: #475569;
              line-height: 1.5;
            }
            .section { 
              margin-bottom: 18px; 
              font-size: 13px; 
              line-height: 1.6; 
              background: #f8fafc;
              padding: 12px 16px;
              border-radius: 8px;
              border-left: 4px solid #0891b2;
            }
            .label { 
              font-weight: 700; 
              color: #334155; 
              display: block;
              margin-bottom: 4px;
              font-size: 11px;
              text-transform: uppercase;
              letter-spacing: 0.5px;
            }
            .value {
              color: #0f172a;
              font-size: 14px;
              font-weight: 500;
            }
            .meta-date {
              text-align: right;
              font-size: 11px;
              color: #64748b;
              margin-bottom: 16px;
              font-family: monospace;
            }
            .footer { 
              margin-top: 30px; 
              font-size: 11px; 
              color: #64748b; 
              text-align: center; 
              border-top: 1px solid #e2e8f0; 
              padding-top: 16px; 
              line-height: 1.5;
            }
          </style>
        </head>
        <body>
          <div class="container">
            <div class="header">
              <h1>AZPHUR INC</h1>
              <p>Shaping Sustainable Possibilities<br/><strong>SOLAR QUOTATION BROADCAST</strong></p>
            </div>
            
            <div class="meta-date">TX ID: <strong>${txId}</strong> | DATE: <strong>${currentDate}</strong></div>

            <div class="section">
              <span class="label">Full Name / Entity</span>
              <span class="value">${clientName}</span>
            </div>

            <div class="section">
              <span class="label">Corporate Email</span>
              <span class="value">${clientEmail}</span>
            </div>

            <div class="section">
              <span class="label">Mobile Phone</span>
              <span class="value">${clientPhone}</span>
            </div>

            <div class="section">
              <span class="label">Installation Address</span>
              <span class="value">${clientAddress}</span>
            </div>

            <div class="section">
              <span class="label">Monthly Utility Bill</span>
              <span class="value"> ₱ ${monthlyBill}</span>
            </div>

            <div class="section">
              <span class="label">Roof Structure</span>
              <span class="value">${roofType}</span>
            </div>

            <div class="section">
              <span class="label">Energy Objective</span>
              <span class="value">${objective}</span>
            </div>

            <div class="section">
              <span class="label">Project Description</span>
              <span class="value">${projectDesc}</span>
            </div>

            <div class="footer">
              <p>Notice: Official broadcasted document across the AZPHUR ecosystem.<br/>AZPHUR Distributed Network System.</p>
            </div>
          </div>
        </body>
      </html>
    `;

    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `AZPHUR Broadcast ${clientName.replace(/\s+/g, ' ')}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  async function handleAcceptLead(leadId) {
    if (!window.confirm(`CONFIRM AVAILABILITY:\nExpress interest in handling this request as ${selectedEntityName}?`)) return;

    const cleanName = selectedEntityName.trim();
    const acceptedColumn = entityType === 'provider' ? 'partner_accepted_by' : 'installer_accepted_by';
    const previousLeads = incomingLeads;

    // Show the proposal form instantly; the same server confirmation continues in the background.
    setLeadActions(prev => ({ ...prev, [leadId]: 'accepting' }));
    setIncomingLeads(prev => prev.map(lead =>
      lead.id === leadId
        ? { ...lead, [acceptedColumn]: addCurrentEntityToLeadList(lead, acceptedColumn, cleanName) }
        : lead
    ));

    try {
      const { data: authData } = await supabase.auth.getSession();
      const accessToken = authData.session?.access_token;
      if (!accessToken) throw new Error('Authentication required.');

      const response = await fetch('/api/v1/solar-leads', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({
          lead_id: leadId,
          selection_type: entityType,
          entity_name: cleanName
        })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to accept this lead.');
      setLeadActions(prev => {
        const next = { ...prev };
        delete next[leadId];
        return next;
      });
      void fetchIncomingLeads();

    } catch (err) {
      setIncomingLeads(previousLeads);
      setLeadActions(prev => {
        const next = { ...prev };
        delete next[leadId];
        return next;
      });
      console.error("Error in lead acceptance:", err);
      alert("System error during acceptance: " + err.message);
    }
  }

  async function fetchIncomingLeads(roleOverride = entityType, entityNameOverride = selectedEntityName, adminOverride = isAdmin) {
    try {
      const activeEntityType = roleOverride;
      const activeIsAdmin = adminOverride;
      const cleanEntityName = (entityNameOverride || '').toLowerCase().replace(/[\s_-]/g, '').trim();

      const { data: authData } = await supabase.auth.getSession();
      const currentUserId = authData.session?.user?.id;
      const { data: hiddenRows, error: hiddenRowsError } = currentUserId && activeEntityType
        ? await supabase
            .from('partner_hidden_leads')
            .select('lead_id')
            .eq('user_id', currentUserId)
            .eq('entity_type', activeEntityType)
        : { data: [], error: null };

      if (hiddenRowsError) {
        console.warn('Cloud hidden-record sync unavailable; using this account\'s local view preference.');
      }

      const localHiddenIds = readLocalHiddenLeadIds(currentUserId, activeEntityType);
      const personalHiddenIds = new Set([
        ...(hiddenRows || []).map(row => row.lead_id),
        ...localHiddenIds
      ]);

      const accessToken = authData.session?.access_token;
      if (!accessToken) throw new Error('Authentication required.');
      const leadResponse = await fetch('/api/v1/partner-leads', {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      const leadPayload = await leadResponse.json();
      if (!leadResponse.ok || !leadPayload.success) {
        throw new Error(leadPayload.error || 'Unable to load partner leads.');
      }
      const leadsData = leadPayload.leads || [];
      if (!leadsData || !Array.isArray(leadsData)) {
        setIncomingLeads([]);
        return;
      }

      const allProviders = leadPayload.provider_proposals || [];
      const allInstallers = leadPayload.installer_proposals || [];

      const filteredLeads = leadsData
        .filter(lead => {
          if (personalHiddenIds.has(lead.id)) return false;
          if (activeIsAdmin) return true;
          
          const assignedProv = (lead.assigned_provider || '').toLowerCase().replace(/[\s_-]/g, '').trim();
          const assignedInst = (lead.assigned_installer || '').toLowerCase().replace(/[\s_-]/g, '').trim();

          if (activeEntityType === 'provider') {
            if (assignedProv && assignedProv !== cleanEntityName) {
              return false;
            }
          } else if (activeEntityType === 'installer') {
            if (assignedInst && assignedInst !== cleanEntityName) {
              return false;
            }
          }

          return true;
        })
        .map(lead => {
          return {
            ...lead,
            provider_proposals: allProviders.filter(p => p.lead_id === lead.id),
            installer_proposals: allInstallers.filter(i => i.lead_id === lead.id)
          };
        });

      setIncomingLeads(filteredLeads);

    } catch (err) {
      console.warn("Unable to refresh the incoming leads pool:", err?.message || err);
      setIncomingLeads([]);
    }
  }

  const handleOpenNotificationsModal = async () => {
    setShowNotificationsModal(true);
    if (typeof fetchIncomingLeads === 'function') {
      await fetchIncomingLeads();
    }
  };

  async function handleRejectLead(leadId) {
    if (!window.confirm("Are you sure you want to decline this request?")) return;

    const previousLeads = incomingLeads;
    setLeadActions(prev => ({ ...prev, [leadId]: 'declining' }));
    setIncomingLeads(prev => prev.filter(lead => lead.id !== leadId));

    try {
      const { data: authData } = await supabase.auth.getSession();
      const accessToken = authData.session?.access_token;
      if (!accessToken) throw new Error('Authentication required.');
      const response = await fetch('/api/v1/solar-leads', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
        body: JSON.stringify({ lead_id: leadId, action: 'reject_lead', entity_type: entityType })
      });
      const result = await response.json();
      if (!response.ok || !result.success) throw new Error(result.error || 'Unable to decline this lead.');

      setLeadActions(prev => {
        const next = { ...prev };
        delete next[leadId];
        return next;
      });
      void fetchIncomingLeads();

    } catch (err) {
      setIncomingLeads(previousLeads);
      setLeadActions(prev => {
        const next = { ...prev };
        delete next[leadId];
        return next;
      });
      console.error("Error rejecting lead:", err);
      alert("Error during decline: " + err.message);
    }
  }

  async function handleProviderQuantityChange(id, delta) {
    const updated = shipments.map(s => s.id === id ? { ...s, quantity: Math.max(0, Number(s.quantity || 0) + delta) } : s);
    setShipments(updated);
    const target = updated.find(s => s.id === id);
    if (target) await supabase.from('provider_inventory').update({ quantity: target.quantity }).eq('id', id);
  }

  async function handleProviderPriceChange(id, currentPrice) {
    const newPriceInput = prompt(`CURRENT PRICE:  ₱ ${currentPrice}\nEnter new price:`, currentPrice);
    if (newPriceInput === null) return;
    const parsedPrice = parseFloat(newPriceInput);
    if (isNaN(parsedPrice) || parsedPrice < 0) return alert("Invalid price.");

    const updated = shipments.map(s => s.id === id ? { ...s, price: parsedPrice } : s);
    setShipments(updated);
    await supabase.from('provider_inventory').update({ price: parsedPrice }).eq('id', id);
    alert("Price updated successfully!");
  }

  async function handleDeleteProviderItem(id, name) {
    if (!window.confirm(`Delete "${name}" from inventory?`)) return;
    const { error } = await supabase.from('provider_inventory').delete().eq('id', id);
    if (!error) fetchPartnerCargo(selectedEntityName);
  }

  async function handleSaveProduct(e) {
    e.preventDefault();
    if (!formSku || !formName || !formPrice) return alert("Fill required fields.");

    setSavingItem(true);
    const payload = {
      id: formSku,
      provider_name: selectedEntityName,
      name: formName,
      category: formCategory,
      price: parseFloat(formPrice),
      quantity: parseInt(formQuantity || 0, 10),
      image_url: formImage || 'https://images.unsplash.com/photo-1508514177221-188b1cf16e9d?w=200',
      updated_at: new Date().toISOString()
    };

    const { error } = await supabase.from('provider_inventory').upsert(payload);
    setSavingItem(false);

    if (error) {
      alert("Error: " + error.message);
    } else {
      setFormSku(''); setFormName(''); setFormPrice(''); setFormQuantity(''); setFormImage('');
      fetchPartnerCargo(selectedEntityName);
      alert("Product saved successfully!");
    }
  }

  async function handleInstallerQuantityChange(id, delta) {
    const updated = installerInventory.map(i => i.id === id ? { ...i, quantity: Math.max(0, Number(i.quantity || 0) + delta) } : i);
    setInstallerInventory(updated);
    const target = updated.find(i => i.id === id);
    if (target) await supabase.from('installer_data_inventory').update({ quantity: target.quantity }).eq('id', id);
  }

  async function handleInstallerPriceChange(id, currentPrice) {
    const newPriceInput = prompt(`CURRENT PRICE:  ₱ ${currentPrice}\nEnter new price:`, currentPrice);
    if (newPriceInput === null) return;
    const parsedPrice = parseFloat(newPriceInput);
    if (isNaN(parsedPrice) || parsedPrice < 0) return alert("Invalid price.");

    const updated = installerInventory.map(i => i.id === id ? { ...i, price: parsedPrice } : i);
    setInstallerInventory(updated);
    await supabase.from('installer_data_inventory').update({ price: parsedPrice }).eq('id', id);
    alert("Price updated successfully!");
  }

  async function handleDeleteInstallerItem(id, name) {
    if (!window.confirm(`Delete "${name}"?`)) return;
    const { error } = await supabase.from('installer_data_inventory').delete().eq('id', id);
    if (!error) fetchInstallerCargo(selectedEntityName);
  }

  async function handleSaveInstallerItem(e) {
    e.preventDefault();
    if (!instFormSku || !instFormName || !instFormPrice) return alert("Fill required fields.");

    setSavingInstItem(true);
    const payload = {
      id: instFormSku,
      installer_name: selectedEntityName,
      item_name: instFormName,
      category: instFormCategory,
      price: parseFloat(instFormPrice),
      quantity: parseInt(instFormQuantity || 0, 10),
      description: instFormDescription || 'Professional solar installation service.'
    };

    const { error } = await supabase.from('installer_data_inventory').upsert(payload);
    setSavingInstItem(false);

    if (error) {
      alert("Error: " + error.message);
    } else {
      setInstFormSku(''); setInstFormName(''); setInstFormPrice(''); setInstFormQuantity(''); setInstFormDescription('');
      fetchInstallerCargo(selectedEntityName);
      alert("Service saved successfully!");
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    window.location.href = '/';
  }

  if (!mounted) return null;
  if (checkingAuth) return <div style={{ background: '#fdfbf7', minHeight: '100vh', fontFamily: 'monospace', padding: '40px', color: '#0891b2' }}>VERIFYING_SECURE_UPLINK...</div>;

 const cleanCurrentEntity = (selectedEntityName || '').toLowerCase().replace(/[\s_-]/g, '').trim();

  const newIncomingLeadsCount = incomingLeads.filter(lead => {
    // Escludiamo subito i lead già assegnati o scelti
    const assignedEntity = entityType === 'provider' ? lead.assigned_provider : lead.assigned_installer;
    if ((assignedEntity || '').toLowerCase().replace(/[\s_-]/g, '').trim() === cleanCurrentEntity) {
      return false;
    }

    const rejectedList = parseEntityList(entityType === 'provider' ? lead.partner_rejected_by : lead.installer_rejected_by);
    const isRejectedByMe = rejectedList.some(item => normalizeEntityName(item) === cleanCurrentEntity);
    if (isRejectedByMe) return false;

    const myProposal = entityType === 'provider'
      ? (lead.provider_proposals || []).find(p => (p.entity_name || '').toLowerCase().replace(/[\s_-]/g, '').trim() === cleanCurrentEntity)
      : (lead.installer_proposals || []).find(p => (p.entity_name || '').toLowerCase().replace(/[\s_-]/g, '').trim() === cleanCurrentEntity);

    // Soglia > 100 per ignorare il vecchio "3" di test e sbloccare l'input
    const hasThisEntitySubmitted = Boolean(
      myProposal && 
      (Number(myProposal.base_price) > 100 || Number(myProposal.labor_cost) > 100)
    );
    if (hasThisEntitySubmitted) return false;

    const acceptedList = parseEntityList(entityType === 'provider' ? lead.partner_accepted_by : lead.installer_accepted_by);
    const isAcceptedByMe = acceptedList.some(item => normalizeEntityName(item) === cleanCurrentEntity);

    return !isAcceptedByMe;
  }).length;

 const pendingAcceptedLeadsList = incomingLeads.filter(lead => {
    const assignedEntity = entityType === 'provider' ? lead.assigned_provider : lead.assigned_installer;
    
    if (assignedEntity && assignedEntity.toLowerCase().replace(/[\s_-]/g, '').trim() !== cleanCurrentEntity) {
      return false;
    }

    const acceptedList = parseEntityList(entityType === 'provider' ? lead.partner_accepted_by : lead.installer_accepted_by);
    const isAcceptedByMe = acceptedList.some(item => normalizeEntityName(item) === cleanCurrentEntity);

    if (!isAcceptedByMe) return false;

    const myProposal = entityType === 'provider'
      ? (lead.provider_proposals || []).find(p => normalizeEntityName(p.entity_name) === cleanCurrentEntity)
      : (lead.installer_proposals || []).find(p => normalizeEntityName(p.entity_name) === cleanCurrentEntity);

    // FIX: Usiamo la stessa soglia pulita (> 100) ed eliminiamo il >= 0 sulla manodopera
    const hasThisEntitySubmitted = Boolean(
      myProposal && 
      (Number(myProposal.base_price) > 100 || Number(myProposal.labor_cost) > 100)
    );
    
    return !hasThisEntitySubmitted;
  });

return (
    <div className={`partner-canvas${entityType === 'provider' ? ' theme-provider' : entityType === 'installer' ? ' theme-installer' : ''}`}>
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Inter:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@500;700;800&display=swap');

        /* =====================================================================
           CORPORATE PASS (allineato alla Home) — palette navy / cyan / panna.
           Solo stile e movimento: nessuna modifica a funzioni, route o dati.
           ===================================================================== */

        html, body {
          background-color: #f7f2e8 !important;
          background-image:
            linear-gradient(rgba(10, 31, 61, .045) 1px, transparent 1px),
            linear-gradient(90deg, rgba(10, 31, 61, .045) 1px, transparent 1px) !important;
          background-size: 56px 56px !important;
          background-attachment: scroll !important;
          margin: 0; padding: 0; min-width: 320px;
          font-family: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif;
          scroll-behavior: smooth; overflow-x: hidden;
        }

        /* Aloni morbidi cyan / navy che si muovono piano dietro tutto */
        body::before, body::after { content: ""; position: fixed; z-index: 0; pointer-events: none; border-radius: 50%; filter: blur(95px); }
        body::before { width: 44vw; height: 44vw; left: -14vw; top: 6vh; background: rgba(6, 182, 212, .26); animation: blobA 22s ease-in-out infinite alternate; }
        body::after { width: 40vw; height: 40vw; right: -12vw; bottom: -8vh; background: rgba(18, 55, 97, .2); animation: blobB 26s ease-in-out infinite alternate; }
        @keyframes blobA { 0% { transform: translate(0, 0) scale(1); } 100% { transform: translate(16vw, 24vh) scale(1.2); } }
        @keyframes blobB { 0% { transform: translate(0, 0) scale(1); } 100% { transform: translate(-18vw, -22vh) scale(1.15); } }

        .partner-canvas {
          --navy: var(--navy); --navy-2: var(--navy-2); --cyan: var(--cyan); --cyan-d: var(--cyan-d); --cyan-soft: var(--cyan-soft); --cyan-mid: #bfe9f0;
          --cream: #f7f2e8; --cream-2: #fbf8f1; --line: rgba(10, 31, 61, .14); --text: #3b4a63;
          --display: "Plus Jakarta Sans", "Inter", sans-serif;
          position: relative; z-index: 1; background: transparent !important; min-height: 100vh; color: var(--navy);
          box-sizing: border-box; overflow-x: hidden; overflow-x: clip; width: 100%;
        }
        .partner-canvas ::selection { background: var(--cyan); color: var(--navy); }

        @keyframes dropIn { from { opacity: 0; transform: translateY(-18px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes popIn { from { opacity: 0; transform: translateY(20px) scale(.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes cardIn { from { opacity: 0; transform: translateY(28px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes pickerIn { from { opacity: 0; transform: translateY(30px) scale(.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes fadeOverlay { from { opacity: 0; } to { opacity: 1; } }
        @keyframes shine { 0%, 55% { left: -60%; } 100% { left: 130%; } }
        @keyframes lineGrow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        @keyframes lead-alert-pulse { 0%, 100% { opacity: 0.35; transform: scale(0.8); } 50% { opacity: 1; transform: scale(1.25); box-shadow: 0 0 8px currentColor; } }
        @keyframes orbPing { 0% { box-shadow: 0 0 0 0 rgba(6, 182, 212, .6); } 100% { box-shadow: 0 0 0 10px rgba(6, 182, 212, 0); } }

        /* ---------------- NAV ---------------- */
        .nav-partner {
          display: flex; justify-content: space-between; align-items: center; position: sticky; top: 0; z-index: 50;
          max-width: none; width: 100%; margin: 0 auto; box-sizing: border-box; padding: 14px clamp(20px, 5vw, 76px);
          background: rgba(251, 248, 241, .82); backdrop-filter: blur(16px) saturate(1.3); -webkit-backdrop-filter: blur(16px) saturate(1.3);
          border-bottom: 1px solid var(--line); animation: dropIn .8s cubic-bezier(.2,.9,.3,1) backwards;
        }
        .main-logo { height: 28px; cursor: pointer; max-width: 140px; transition: transform .35s cubic-bezier(.2,1.4,.4,1); }
        .main-logo:hover { transform: scale(1.08) rotate(-3deg); }
        .logo-group { display: flex; align-items: center; gap: 10px; min-width: 0; }
        .logo-motto { font-family: var(--display); font-size: 14px; font-weight: 700; letter-spacing: -.2px; color: var(--cyan); white-space: nowrap; }
        .status-orb { width: 8px; height: 8px; background: var(--cyan); border-radius: 50%; flex: 0 0 auto; animation: orbPing 2s ease-out infinite; }
        .btn-back {
          min-height: 38px; display: inline-flex; align-items: center; justify-content: center; font-family: "Inter", sans-serif;
          font-size: 11px; font-weight: 700; color: var(--navy); text-decoration: none; letter-spacing: .6px;
          border: 1px solid rgba(10, 31, 61, .28); padding: 8px 16px; border-radius: 10px; background: transparent; white-space: nowrap;
          transition: transform .18s ease, background .18s ease, color .18s ease, border-color .18s ease;
        }
        .btn-back:hover { background: var(--navy); color: #fff; border-color: var(--navy); transform: translateY(-2px); }
        .btn-back:active { transform: translateY(0) scale(.97); }


        /* Il header deve restare incollato mentre scrolli: overflow hidden su html/body bloccava lo sticky */
        html, body { overflow-x: clip !important; }
        .nav-partner { position: sticky !important; top: 0 !important; }

        /* ---------------- HEADER FLOTTANTE ---------------- */
        .nav-partner {
          width: 100%; max-width: 100%; will-change: transform;
          transition: transform .55s cubic-bezier(.2,1.15,.3,1), width .55s cubic-bezier(.2,1.05,.3,1), max-width .55s cubic-bezier(.2,1.05,.3,1),
                      border-radius .45s ease, background .35s ease, box-shadow .45s ease, border-color .35s ease;
          border-radius: 0; animation: dropIn .8s cubic-bezier(.2,.9,.3,1) backwards;
        }
        .nav-partner::after { content: ""; position: absolute; left: 0; right: 0; bottom: -1px; height: 2px; pointer-events: none; opacity: 0; background: linear-gradient(90deg, transparent, var(--cyan), transparent); transition: opacity .4s ease; }
        .nav-partner.is-floating {
          transform: translateY(12px); width: calc(100% - 28px); max-width: 1180px; border-radius: 22px;
          background: rgba(251, 248, 241, .92); border: 1px solid var(--line);
          box-shadow: 0 22px 50px rgba(10, 31, 61, .16), 0 2px 0 rgba(255, 255, 255, .7) inset;
        }
        .nav-partner.is-floating::after { opacity: .9; }
        .nav-partner .logo-group { position: relative; }
        .nav-partner .logo-motto { background: linear-gradient(90deg, var(--navy-2), var(--cyan-d)); -webkit-background-clip: text; background-clip: text; -webkit-text-fill-color: transparent; color: transparent; }
        .nav-partner .main-logo { padding-right: 10px; border-right: 1px solid var(--line); height: 28px; box-sizing: content-box; }
        .az-role-chip {
          flex: 0 0 auto; padding: 4px 11px; border-radius: 999px; font-family: 'JetBrains Mono', monospace; font-size: 9px; font-weight: 800; letter-spacing: 1.4px; text-transform: uppercase;
          color: var(--navy-2); background: var(--cyan-soft); border: 1px solid var(--cyan-mid);
        }
        .nav-partner .btn-back { border-radius: 999px; padding: 8px 18px; }
        @media (max-width: 768px) {
          .nav-partner.is-floating { transform: translateY(8px); width: calc(100% - 16px); border-radius: 18px; }
          .nav-partner .main-logo { padding-right: 8px; }
          .az-role-chip { font-size: 8px; padding: 3px 8px; letter-spacing: 1px; }
        }
        @media (prefers-reduced-motion: reduce) { .nav-partner { transition: none; } }

        /* ---------------- TEMI PER RUOLO ---------------- */
        /* Provider: verde chiaro / menta. Installer: verde scuro / foresta. */
        .partner-canvas.theme-provider {
          --navy: #14586b; --navy-2: #1f7a90; --cyan: #7fdbe8; --cyan-d: #1aa6bf; --cyan-soft: #e0f5f8; --cyan-mid: #b8e6ee;
          --cream: #e8f6f9; --cream-2: #f3fbfc; --line: rgba(20, 88, 107, .18); --text: #3d6573;
        }
        .partner-canvas.theme-installer {
          --navy: #081a36; --navy-2: #102a52; --cyan: #2a5fa8; --cyan-d: #1d4a8a; --cyan-soft: #d9e3f2; --cyan-mid: #a9bfdf;
          --cream: #e6ebf3; --cream-2: #f0f3f8; --line: rgba(8, 26, 54, .2); --text: #33466a;
        }
        body:has(.theme-provider) { background-color: #e6f5f8 !important; background-image: linear-gradient(rgba(20, 88, 107, .06) 1px, transparent 1px), linear-gradient(90deg, rgba(20, 88, 107, .06) 1px, transparent 1px) !important; }
        body:has(.theme-provider)::before { background: rgba(127, 219, 232, .45); }
        body:has(.theme-provider)::after { background: rgba(26, 166, 191, .22); }
        body:has(.theme-installer) { background-color: #e2e8f1 !important; background-image: linear-gradient(rgba(8, 26, 54, .07) 1px, transparent 1px), linear-gradient(90deg, rgba(8, 26, 54, .07) 1px, transparent 1px) !important; }
        body:has(.theme-installer)::before { background: rgba(42, 95, 168, .28); }
        body:has(.theme-installer)::after { background: rgba(8, 26, 54, .3); }
        .theme-provider .nav-partner:not(.is-floating) { background: rgba(243, 251, 252, .85); }
        .theme-installer .nav-partner:not(.is-floating) { background: rgba(240, 243, 248, .86); }
        .theme-provider .nav-partner.is-floating { background: rgba(243, 251, 252, .94); }
        .theme-installer .nav-partner.is-floating { background: rgba(240, 243, 248, .95); }
        .theme-provider .status-orb, .theme-installer .status-orb { background: var(--cyan); }
        .theme-provider .az-pres::after, .theme-installer .az-pres::after { background: radial-gradient(circle, color-mix(in srgb, var(--cyan) 22%, transparent), transparent 70%); }

        .container { max-width: 1200px; margin: 0 auto; padding: 0 15px 60px; box-sizing: border-box; width: 100%; }


        /* ---------------- PARTNER PRESENTATION ---------------- */
        .partner-canvas .az-pres {
          position: relative; overflow: hidden; box-sizing: border-box; width: calc(100% - 30px); max-width: 1170px; margin: 6px auto 8px;
          padding: 24px 26px 26px; border-radius: 26px; background: var(--cream-2); border: 1px solid var(--line);
          box-shadow: 0 24px 56px rgba(10, 31, 61, .10); animation: dropIn .7s cubic-bezier(.2,.9,.3,1) backwards;
        }
        .partner-canvas .az-pres::before { content: ""; position: absolute; left: 0; top: 0; bottom: 0; width: 4px; background: linear-gradient(180deg, var(--cyan), var(--navy-2)); }
        .partner-canvas .az-pres::after { content: ""; position: absolute; right: -70px; top: -70px; width: 200px; height: 200px; border-radius: 50%; background: radial-gradient(circle, rgba(6,182,212,.16), transparent 70%); pointer-events: none; }
        .partner-canvas .az-pres h3 {
          position: relative; margin: 0 0 6px; font-family: var(--display); font-size: 20px; font-weight: 800; letter-spacing: -.6px; color: var(--navy);
          display: flex; align-items: center; gap: 10px;
        }
        .partner-canvas .az-pres h3::before { content: ""; width: 22px; height: 2px; border-radius: 2px; background: var(--cyan); flex: 0 0 auto; }
        .partner-canvas .az-pres p { position: relative; margin: 0 0 16px; max-width: 720px; font-size: 13px; line-height: 1.6; color: var(--text); }
        .partner-canvas .az-pres textarea {
          position: relative; display: block; width: 100%; box-sizing: border-box; padding: 14px 16px; border-radius: 16px; resize: vertical; min-height: 110px;
          border: 1px solid var(--line); background: #fff; color: var(--navy); font-family: 'Inter', sans-serif; font-size: 14px; line-height: 1.55;
          transition: border-color .18s ease, box-shadow .18s ease;
        }
        .partner-canvas .az-pres textarea:focus { outline: none; border-color: var(--cyan); box-shadow: 0 0 0 4px rgba(6,182,212,.16); }
        .partner-canvas .az-pres textarea:disabled { background: var(--cyan-soft); opacity: .7; }
        .partner-canvas .az-pres button {
          position: relative; margin-top: 14px; padding: 12px 22px; border: 0; border-radius: 999px; cursor: pointer;
          background: linear-gradient(135deg, var(--navy) 0%, var(--navy-2) 100%); color: #fff;
          font-family: 'Inter', sans-serif; font-size: 12px; font-weight: 800; letter-spacing: .6px;
          box-shadow: 0 10px 22px rgba(10, 31, 61, .22);
        }
        .partner-canvas .az-pres button:hover:not(:disabled) { transform: translateY(-2px); box-shadow: 0 14px 28px rgba(10, 31, 61, .28); }
        @media (max-width: 768px) {
          .partner-canvas .az-pres { padding: 20px 18px 22px; border-radius: 22px; }
          .partner-canvas .az-pres button { width: 100%; }
        }
        @media (prefers-reduced-motion: reduce) { .partner-canvas .az-pres { animation: none; } }

        /* ---------------- AUTH CARD ---------------- */
        .auth-card {
          max-width: 450px; width: 100%; margin: 40px auto; background: var(--cream-2); padding: 34px 22px; border-radius: 26px;
          border: 1px solid var(--line); box-shadow: 0 30px 70px rgba(10, 31, 61, .16); text-align: center; box-sizing: border-box;
          animation: pickerIn .7s cubic-bezier(.2,.9,.3,1) both;
        }
        .phase-label {
          font-family: 'JetBrains Mono', monospace; font-size: 10px; font-weight: 800; color: var(--cyan-d); letter-spacing: 1.6px;
          margin-bottom: 8px; display: flex; align-items: center; gap: 9px; text-transform: uppercase;
        }
        .phase-label::before { content: ""; width: 22px; height: 2px; border-radius: 2px; background: var(--cyan); transform-origin: left; animation: lineGrow 1s .3s cubic-bezier(.2,.8,.2,1) backwards; flex: 0 0 auto; }
        .auth-card .phase-label { justify-content: center; }
        .title-cyan { font-family: var(--display); color: var(--navy); font-weight: 800; font-size: 22px; letter-spacing: -.8px; margin-bottom: 20px; word-break: break-word; }

        /* ---------------- BANNER NOTIFICHE ---------------- */
        .notification-banner {
          position: relative; overflow: hidden; margin-top: 30px;
          background: linear-gradient(135deg, var(--navy) 0%, var(--navy-2) 100%); color: #fff; padding: 18px 20px; border-radius: 22px;
          display: flex; flex-direction: column; gap: 12px; margin-bottom: 28px; box-sizing: border-box;
          border: 1px solid rgba(103, 232, 249, .28); box-shadow: 0 24px 60px rgba(10, 31, 61, .22);
          animation: cardIn .85s .1s cubic-bezier(.2,.9,.3,1) both;
        }
        .notification-banner::after { content: ""; position: absolute; top: 0; bottom: 0; width: 40%; left: -60%; background: linear-gradient(100deg, transparent, rgba(255,255,255,.14), transparent); animation: shine 4.2s ease-in-out infinite; pointer-events: none; }
        .flicker-dot { width: 7px; height: 7px; border-radius: 999px; display: inline-block; animation: lead-alert-pulse 1.2s ease-in-out infinite; }

        /* ---------------- DASHBOARD ---------------- */
        .partner-canvas .dashboard-content { max-width: 1200px; margin: 0 auto; }
        .partner-canvas .dashboard-content > div { animation: popIn .7s cubic-bezier(.2,.9,.3,1) backwards; }
        .partner-canvas .dashboard-content > div:nth-child(2) { animation-delay: .12s; }
        .partner-canvas .dashboard-content > div:nth-child(3) { animation-delay: .24s; }
        .partner-canvas .dashboard-content > div:nth-child(4) { animation-delay: .36s; }
        .partner-canvas .dashboard-content h3 { font-family: var(--display); font-weight: 800; letter-spacing: -.6px; }
        .partner-canvas .dashboard-content h4 { font-family: var(--display); font-weight: 700; letter-spacing: -.3px; }

        .partner-canvas .lead-card {
          border-radius: 20px !important; box-shadow: 0 12px 28px rgba(10, 31, 61, .08);
          animation: popIn .6s cubic-bezier(.2,.9,.3,1) backwards;
          transition: transform .25s cubic-bezier(.2,1.2,.3,1), box-shadow .25s ease, border-color .25s ease;
        }
        .partner-canvas .lead-card:hover { transform: translateY(-4px); box-shadow: 0 22px 44px rgba(10, 31, 61, .14); border-color: rgba(6, 182, 212, .55) !important; }
        .partner-canvas .inventory-item-row {
          border-radius: 14px !important; box-shadow: 0 6px 16px rgba(10, 31, 61, .05); animation: popIn .55s cubic-bezier(.2,.9,.3,1) backwards;
          transition: transform .22s cubic-bezier(.2,1.2,.3,1), box-shadow .22s ease, border-color .22s ease;
        }
        .partner-canvas .inventory-item-row:hover { transform: translateY(-3px); box-shadow: 0 16px 30px rgba(10, 31, 61, .11); border-color: rgba(6, 182, 212, .55) !important; }

        /* ---------------- BOTTONI / INPUT ---------------- */
        .partner-canvas button { font-family: inherit; min-height: 34px; touch-action: manipulation; -webkit-tap-highlight-color: transparent; transition: transform .16s ease, box-shadow .16s ease, filter .16s ease, opacity .16s ease, background .16s ease; }
        .partner-canvas button:not(:disabled):active { transform: translateY(1px) scale(.98); }
        .partner-canvas button:disabled { cursor: wait !important; opacity: .72; }
        .partner-canvas button:not(:disabled):hover { transform: translateY(-2px); filter: brightness(1.06); box-shadow: 0 10px 22px rgba(10, 31, 61, .18); }
        .partner-canvas input, .partner-canvas select, .partner-canvas textarea { font-family: inherit; transition: border-color .2s ease, box-shadow .2s ease, transform .2s ease; }
        .partner-canvas input:focus, .partner-canvas select:focus, .partner-canvas textarea:focus { border-color: var(--cyan) !important; box-shadow: 0 0 0 4px rgba(6, 182, 212, .14); outline: none; }
        .partner-canvas button:focus-visible, .partner-canvas a:focus-visible { outline: 3px solid rgba(34, 211, 238, .5); outline-offset: 3px; }
        .partner-canvas label { font-family: 'JetBrains Mono', monospace; letter-spacing: .2px; }

        .partner-canvas .lead-action { transition: transform .16s ease, box-shadow .16s ease, filter .16s ease; }
        .partner-canvas .lead-action:hover { transform: translateY(-2px); filter: brightness(.98); box-shadow: 0 10px 18px rgba(10, 31, 61, .18); }
        .partner-canvas .lead-action--accept { box-shadow: 0 5px 12px rgba(16, 185, 129, .22); }
        .partner-canvas .lead-action--reject { box-shadow: 0 5px 12px rgba(239, 68, 68, .16); }
        .lead-sync-note { margin: 0 0 10px; padding: 8px 10px; border-radius: 10px; background: var(--cyan-soft); border: 1px solid rgba(8, 145, 178, .3); color: var(--navy); font-size: 9px; font-weight: 900; letter-spacing: .3px; font-family: 'JetBrains Mono', monospace; animation: popIn .4s ease backwards; }

        /* ---------------- MODALE ---------------- */
        .modal-overlay {
          position: fixed; top: 0; left: 0; right: 0; bottom: 0; display: flex; justify-content: center; align-items: center; z-index: 1000; padding: 10px; box-sizing: border-box;
          background: rgba(10, 31, 61, .66) !important; backdrop-filter: blur(7px); -webkit-backdrop-filter: blur(7px); animation: fadeOverlay .3s ease both;
        }
        .modal-overlay .modal-content {
          background: var(--cream-2) !important; border: 1px solid var(--line); border-radius: 26px !important; box-shadow: 0 40px 90px rgba(3, 10, 25, .45);
          animation: pickerIn .6s cubic-bezier(.2,.9,.3,1) both;
        }

        @media (max-width: 768px) {
          .nav-partner { padding: 12px 15px; }
          .main-logo { height: 24px; }
          .logo-motto { font-size: 11px; white-space: normal; line-height: 1.15; max-width: 120px; }
          .btn-back { min-height: 36px; padding: 6px 10px; font-size: 10px; }
          .container { padding: 0 10px 40px; }
          .auth-card { margin: 24px auto; padding: 24px 14px; }
          .notification-banner { padding: 14px; border-radius: 18px; }
          .partner-canvas input, .partner-canvas select, .partner-canvas textarea { font-size: 16px !important; }
          .partner-canvas .lead-action { min-height: 42px !important; }
        }

        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; scroll-behavior: auto !important; }
        }

      `}</style>

      <nav className="nav-partner">
        <div className="logo-group">
          <img src="/logo-azphur.avif" alt="AZPHUR" className="main-logo" onClick={() => window.location.href='/'} />
          <span className="logo-motto">Shaping Sustainable Possibilities</span>
          <span className="status-orb"></span>
          {(entityType === 'provider' || entityType === 'installer') && <span className="az-role-chip">{entityType === 'provider' ? 'Provider' : 'Installer'}</span>}
        </div>
        <Link href="/" className="btn-back" aria-label="Back to AZPHUR main page">← BACK</Link>
      </nav>
      {(entityType === 'provider' || entityType === 'installer') && <section className="az-pres">
        <h3>Your partner presentation</h3><p>Describe your company and expertise. This presentation is shared with customers in new proposals.</p>
        <textarea rows={4} maxLength={4000} disabled={!profileLoaded || profileSaving} value={partnerDescription} onChange={e => setPartnerDescription(e.target.value)} />
        <button type="button" disabled={!profileLoaded || profileSaving} onClick={savePartnerDescription}>{profileSaving ? 'Saving…' : 'Save partner presentation'}</button>
      </section>}

      <div className="container">
        {authError ? (
          <div className="auth-card">
            <span className="phase-label">SECURITY ALERT</span>
            <h2 className="title-cyan">UNAUTHORIZED ACCESS</h2>
            <p style={{fontSize: '12px', color: '#4a5568', marginBottom: '25px', fontFamily: 'monospace', wordBreak: 'break-word'}}>{authError}</p>
            <Link href="/" className="btn-back">RETURN TO HOME</Link>
          </div>
        ) : (!selectedEntityName && !isAdmin) ? (
          <div className="auth-card">
            <span className="phase-label">NODE AUTHENTICATION</span>
            <h2 className="title-cyan">VERIFYING WHITELIST...</h2>
          </div>
        ) : (
          <div className="dashboard-content">
            
         {!isAdmin && (
              <div className="notification-banner">
                <div style={{display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '15px'}}>
                  <div style={{display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1}}>
                    <span style={{fontSize: '22px', flexShrink: 0}}>🔔</span>
                    <div style={{minWidth: 0}}>
                      <strong style={{fontSize: '12px', display: 'block', wordBreak: 'break-word'}}>Client Request Pool & Independent Hub</strong>
                      
                      <div style={{display: 'flex', gap: '10px', marginTop: '6px', fontSize: '10px', fontFamily: 'monospace', flexWrap: 'wrap'}}>
                        <span style={{display: 'flex', alignItems: 'center', gap: '5px', background: 'rgba(255,255,255,0.15)', padding: '3px 8px', borderRadius: '6px'}}>
                          <span className="flicker-dot" style={{background: '#22c55e'}}></span>
                          <strong style={{color: '#86efac'}}>{newIncomingLeadsCount}</strong> incoming {newIncomingLeadsCount === 1 ? 'lead' : 'leads'}
                        </span>

                        <span style={{display: 'flex', alignItems: 'center', gap: '5px', background: 'rgba(255,255,255,0.15)', padding: '3px 8px', borderRadius: '6px'}}>
                          <span className="flicker-dot" style={{background: '#facc15'}}></span>
                          <strong style={{color: '#fde047'}}>{pendingAcceptedLeadsList.filter(lead => {
                            const cleanCurrentEntity = (selectedEntityName || '').toLowerCase().replace(/[\s_-]/g, '').trim();
                            const assignedEntity = entityType === 'provider' ? lead.assigned_provider : lead.assigned_installer;
                            if (assignedEntity && assignedEntity.toLowerCase().replace(/[\s_-]/g, '').trim() !== cleanCurrentEntity) {
                              return false;
                            }
                            return true;
                            }).length}</strong> pending {pendingAcceptedLeadsList.length === 1 ? 'lead' : 'leads'}
                        </span>
                      </div>
                    </div>
                  </div>

               <button 
  type="button"
  onClick={async (e) => {
    e.preventDefault();
    // 1. Apri subito la modale all'istante
    setShowNotificationsModal(true);
    
    // 2. Carica i dati in sottofondo senza bloccare l'apertura
    if (typeof fetchIncomingLeads === 'function') {
      fetchIncomingLeads();
    }
  }} 
  style={{
    background: '#fff', 
    color: 'var(--cyan-d)', 
    border: 'none', 
    padding: '8px 14px', 
    borderRadius: '8px', 
    fontWeight: 900, 
    fontSize: '10px', 
    cursor: 'pointer', 
    whiteSpace: 'nowrap',
    zIndex: 10,
    position: 'relative',
    width: '100%',
    maxWidth: 'none',
    textAlign: 'center'
  }}
>
  VIEW INCOMING LEADS POOL
</button>
                </div>
              </div>
            )}

         {!isAdmin && (
  <div style={{marginBottom: '40px', boxSizing: 'border-box', width: '100%'}}>
    <div style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', flexWrap: 'wrap', gap: '8px'}}>
      <h3 style={{fontSize: '15px', color: 'var(--navy)', margin: 0, wordBreak: 'break-word'}}>
        💷 Active Client Quotations & Payments Hub
      </h3>
      <span style={{fontSize: '10px', color: '#3b4a63', fontFamily: 'monospace'}}>
        Clients who have officially selected you
      </span>
    </div>

    {incomingLeads.filter(lead => {
      const cleanCurrentEntity = (selectedEntityName || '').toLowerCase().trim();
      const assignedEntity = entityType === 'provider' ? lead.assigned_provider : lead.assigned_installer;
      return (assignedEntity || '').toLowerCase().trim() === cleanCurrentEntity;
    }).length === 0 ? (
      <div style={{background: '#fff', border: '1px dashed rgba(10,31,61,.16)', padding: '20px 15px', borderRadius: '12px', textAlign: 'center', boxSizing: 'border-box'}}>
        <p style={{fontSize: '11px', color: '#3b4a63', fontFamily: 'monospace', margin: 0, lineHeight: '1.5'}}>
          No officially assigned clients yet. Once a client selects you, the quotation and AZPHUR project-payment allocation hub will appear here automatically.
        </p>
      </div>
    ) : (
      incomingLeads
        .filter(lead => {
          const cleanCurrentEntity = (selectedEntityName || '').toLowerCase().trim();
          const assignedEntity = entityType === 'provider' ? lead.assigned_provider : lead.assigned_installer;
          return (assignedEntity || '').toLowerCase().trim() === cleanCurrentEntity;
        })
        .map(lead => {
          let existingQuoteData = {};
          try {
            existingQuoteData = lead.quote_pdf_data ? JSON.parse(lead.quote_pdf_data) : {};
          } catch (e) {
            existingQuoteData = {};
          }

          const cleanCurrentEntity = (selectedEntityName || '').toLowerCase().trim();
          
          const myProposal = entityType === 'provider'
            ? (lead.provider_proposals || []).find(p => (p.entity_name || '').toLowerCase().trim() === cleanCurrentEntity)
            : (lead.installer_proposals || []).find(p => (p.entity_name || '').toLowerCase().trim() === cleanCurrentEntity);

          const currentInput = quoteInputs[lead.id] || {};
          const isProvider = entityType === 'provider';
          const finalDownpayment = isProvider ? lead.provider_downpayment : lead.installer_downpayment;
          const finalBalance = isProvider ? lead.provider_balance : lead.installer_balance;
          const finalPercent = isProvider ? lead.provider_downpayment_pct : lead.installer_downpayment_pct;
          const finalQuoteLockKey = isProvider ? 'provider_final_quote_locked' : 'installer_final_quote_locked';
          const hasThisEntitySubmitted = Boolean(lead.quote_details?.[finalQuoteLockKey]);
          const savedFinalTotal = hasThisEntitySubmitted
            ? Number(finalDownpayment || 0) + Number(finalBalance || 0)
            : '';

          // Initial proposal values are only for customer selection.
          // The ACTIVE PROJECT final quote is independent and starts blank.
          const inputState = {
            basePrice: currentInput.basePrice !== undefined
              ? currentInput.basePrice
              : (isProvider && hasThisEntitySubmitted ? savedFinalTotal : ''),
            recommendedPrice: currentInput.recommendedPrice ?? '',
            downpaymentPercent: currentInput.downpaymentPercent ?? (hasThisEntitySubmitted ? Number(finalPercent) : 30),
            panelModel: currentInput.panelModel ?? '',
            inverterBattery: currentInput.inverterBattery ?? '',
            installPeriod: currentInput.installPeriod ?? '',
            workmanshipTerms: currentInput.workmanshipTerms ?? '',
            laborCost: currentInput.laborCost !== undefined
              ? currentInput.laborCost
              : (!isProvider && hasThisEntitySubmitted ? savedFinalTotal : '')
          };
          
          const isDbUnlocked = entityType === 'provider' ? lead.provider_balance_unlocked : lead.installer_balance_unlocked;
          const isManuallyUnlocked = Boolean(unlockedLeads[`${lead.id} ${cleanCurrentEntity}`] ?? isDbUnlocked);

          const customerName = lead.customer_name || lead.full_name || lead.quote_details?.full_name || 'Valued Customer';
          const customerEmail = lead.customer_email || lead.email || lead.quote_details?.email || 'N/A';
          const customerAddress = lead.address || lead.installation_address || lead.quote_details?.address || 'N/A';
          const customerBill = lead.monthly_bill || lead.quote_details?.monthly_bill || lead.average_monthly_bill || '0';
          const roofType = lead.roof_type || lead.quote_details?.roof_type || '';

          const downpayment = isProvider ? (lead.provider_downpayment || 0) : (lead.installer_downpayment || 0);
          const balance = isProvider ? (lead.provider_balance || 0) : (lead.installer_balance || 0);
          const isPaidInitial = isProvider ? lead.provider_paid : lead.installer_paid;
          const isPaidBalance = isProvider ? lead.provider_balance_paid : lead.installer_balance_paid;

          const baseNumeric = isProvider
            ? Number(inputState.basePrice || 0)
            : Number(inputState.laborCost || 0);
          const liveTaxBreakdown = calculateTaxBreakdown(baseNumeric);
          const dpPercent = Number(inputState.downpaymentPercent || 30);
          const calculatedDownpayment = (liveTaxBreakdown.total * dpPercent) / 100;
          const calculatedBalance = liveTaxBreakdown.total - calculatedDownpayment;
          const displayedDownpayment = hasThisEntitySubmitted ? Number(downpayment || 0) : calculatedDownpayment;
          const displayedBalance = hasThisEntitySubmitted ? Number(balance || 0) : calculatedBalance;

          const isPriceLocked = Boolean(hasThisEntitySubmitted) || Boolean(isPaidInitial);

          const handleToggleBalanceUnlock = async (leadId, shouldUnlock) => {
            setUnlockedLeads(prev => ({ ...prev, [`${leadId} ${cleanCurrentEntity}`]: shouldUnlock }));
            try {
              const { data: authData } = await supabase.auth.getSession();
              const accessToken = authData.session?.access_token;
              if (!accessToken) throw new Error('Authentication required.');
              const response = await fetch('/api/v1/solar-leads', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${accessToken}` },
                body: JSON.stringify({ lead_id: leadId, action: 'set_balance_unlock', entity_type: entityType, should_unlock: shouldUnlock })
              });
              const result = await response.json();
              if (!response.ok || !result.success) {
                console.error('Errore aggiornamento sblocco:', result.error);
              } else if (typeof fetchIncomingLeads === 'function') {
                await fetchIncomingLeads();
              }
            } catch (err) {
              console.error('Errore di rete:', err);
            }
          };

          return (
            <div key={lead.id} className="lead-card" style={{ background: '#fff', border: '2px solid var(--cyan)', padding: '15px', borderRadius: '16px', marginBottom: '15px', boxSizing: 'border-box', position: 'relative', overflow: 'hidden', width: '100%' }}>
              <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: '6px', background: 'var(--cyan-d)' }}></div>
              
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', paddingLeft: '8px', flexWrap: 'wrap', gap: '5px' }}>
                <span style={{ fontSize: '10px', color: 'var(--cyan-d)', fontWeight: 900, fontFamily: 'monospace' }}>TX REF: {lead.id?.split('-')[0].toUpperCase()}</span>
                <span style={{ background: '#dcfce7', color: '#166534', padding: '3px 8px', borderRadius: '6px', fontSize: '8px', fontWeight: 900 }}>OFFICIALLY SELECTED</span>
              </div>

              <div style={{ paddingLeft: '8px', marginBottom: '15px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '8px' }}>
                  <h4 style={{ margin: '0 0 4px 0', fontSize: '15px', color: 'var(--navy)', wordBreak: 'break-word', flex: 1, minWidth: '150px' }}>{customerName}</h4>
                  <span style={{ background: hasThisEntitySubmitted ? 'var(--cyan-soft)' : '#dcfce7', color: hasThisEntitySubmitted ? 'var(--navy-2)' : '#166534', padding: '3px 8px', borderRadius: '6px', fontSize: '9px', fontWeight: 900, fontFamily: 'monospace', whiteSpace: 'nowrap' }}>
                    {hasThisEntitySubmitted ? 'LOCKED' : 'NEW'}
                  </span>
                </div>
                <div style={{ fontSize: '11px', color: '#3b4a63', marginBottom: '6px', lineHeight: '1.6', wordBreak: 'break-word' }}>
                  Email: <strong>{customerEmail}</strong><br/>
                  Monthly Bill: <strong>₱{Number(customerBill).toLocaleString()}</strong> | Roof Type: <strong>{roofType || 'N/A'}</strong>
                </div>

                <div style={{ fontSize: '11px', color: 'var(--cyan-d)', fontWeight: 700, fontFamily: 'monospace', wordBreak: 'break-word' }}>
                  📍 INSTALLATION ADDRESS: {customerAddress}
                </div>
              </div>

              <div style={{ background: '#fbf8f1', border: '1px solid rgba(10,31,61,.12)', borderRadius: '12px', padding: '12px', marginBottom: '15px', boxSizing: 'border-box' }}>
                <div style={{ fontSize: '10px', fontWeight: 900, color: 'var(--navy-2)', letterSpacing: '0.5px', marginBottom: '10px', fontFamily: 'monospace', wordBreak: 'break-word' }}>
                  GENERATE_OFFICIAL_QUOTE ({taxProfile.vatRegistered ? `VAT ${taxProfile.vatRate}%` : 'NON-VAT'})
                </div>

                <div style={{ marginBottom: '12px' }}>
                  <input 
                    type="number" 
                    placeholder={isProvider ? 'Hardware Base Price (PHP)' : 'Installation Labor Cost (PHP)'}
                    value={isProvider ? inputState.basePrice : inputState.laborCost}
                    onChange={e => handleQuoteInputChange(lead.id, isProvider ? 'basePrice' : 'laborCost', e.target.value)}
                    disabled={isPriceLocked}
                    style={{ 
                      width: '100%', 
                      padding: '10px', 
                      borderRadius: '8px', 
                      border: '1px solid rgba(10,31,61,.18)', 
                      fontSize: '12px', 
                      background: isPriceLocked ? '#f7f2e8' : '#fff', 
                      boxSizing: 'border-box', 
                      fontFamily: 'monospace',
                      cursor: isPriceLocked ? 'not-allowed' : 'text'
                    }}
                  />
                </div>

                {hasThisEntitySubmitted && (
                  <div style={{ fontSize: '10px', fontWeight: 900, color: 'var(--navy-2)', marginBottom: '10px', fontFamily: 'monospace' }}>
                    🔒 YOUR QUOTE LOCKED (PRICE FIXED)
                  </div>
                )}

                <div style={{ marginBottom: '15px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <span style={{ fontSize: '10px', fontWeight: 900, color: 'var(--navy)', fontFamily: 'monospace' }}>INITIAL_DOWN_PAYMENT:</span>
                    <span style={{ fontSize: '11px', fontWeight: 900, color: 'var(--navy-2)', fontFamily: 'monospace' }}>{dpPercent}%</span>
                  </div>
                  <input 
                    type="range" 
                    min="1" 
                    max="100" 
                    step="1"
                    value={dpPercent} 
                    onChange={e => handleQuoteInputChange(lead.id, 'downpaymentPercent', Number(e.target.value))}
                    disabled={isPriceLocked}
                    style={{ 
                      width: '100%', 
                      accentColor: 'var(--navy-2)', 
                      cursor: isPriceLocked ? 'not-allowed' : 'pointer' 
                    }}
                  />
                </div>

                <button 
                  onClick={() => {
                    if (isPriceLocked) return;
                    saveDetailedQuotation(lead.id, entityType, true);
                  }}
                  disabled={isPriceLocked || Boolean(savingLeadIds[lead.id])}
                  aria-busy={Boolean(savingLeadIds[lead.id])}
                  style={{ 
                    width: '100%', 
                    background: isPriceLocked ? 'rgba(10,31,61,.18)' : 'var(--navy)', 
                    color: isPriceLocked ? '#3b4a63' : '#fff', 
                    border: 'none', 
                    padding: '12px', 
                    borderRadius: '8px', 
                    fontWeight: 900, 
                    fontSize: '11px', 
                    cursor: isPriceLocked ? 'not-allowed' : 'pointer', 
                    fontFamily: 'monospace', 
                    letterSpacing: '0.5px', 
                    boxShadow: isPriceLocked ? 'none' : '0 4px 12px rgba(14, 165, 233, 0.2)',
                    boxSizing: 'border-box',
                    textAlign: 'center'
                  }}
                >
                  {savingLeadIds[lead.id] ? 'SAVING QUOTE…' : (isPaidInitial ? 'LOCKED (DEPOSIT PAID)' : (hasThisEntitySubmitted ? 'QUOTE LOCKED' : 'EMIT_QUOTE_V2'))}
                </button>
              </div>

              <div style={{ background: '#fbf8f1', border: '1px solid rgba(10,31,61,.18)', padding: '12px', borderRadius: '12px', marginBottom: '15px', boxSizing: 'border-box' }}>
                <div style={{ fontSize: '10px', fontWeight: 900, color: 'var(--navy-2)', letterSpacing: '0.5px', marginBottom: '10px', fontFamily: 'monospace', wordBreak: 'break-word' }}>
                  YOUR ALLOCATION IN THE AZPHUR PROJECT PAYMENT
                </div>
                
                <div style={{ fontSize: '10px', color: '#3b4a63', fontFamily: 'monospace', marginBottom: '12px', wordBreak: 'break-word', lineHeight: '1.5' }}>
                  BASE: ₱{liveTaxBreakdown.base.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} | VAT: ₱{liveTaxBreakdown.vat.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}<br/>
                  YOUR DOWN-PAYMENT ALLOCATION: ₱{displayedDownpayment.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})} | YOUR FINAL ALLOCATION: ₱{displayedBalance.toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 2})}
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', fontSize: '10px', color: '#3b4a63', gap: '8px', marginBottom: '15px' }}>
                  <div style={{ width: '100%', background: '#fff', padding: '10px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.12)', boxSizing: 'border-box' }}>
                    <span style={{ fontWeight: 700, color: 'var(--navy)' }}>Project Down Payment - Your Allocation:</span>
                    <span style={{ display: 'block', marginTop: '6px', fontSize: '10px', padding: '3px 8px', borderRadius: '6px', background: isPaidInitial ? '#dcfce7' : '#fee2e2', color: isPaidInitial ? '#166534' : '#991b1b', fontWeight: 900, textAlign: 'center' }}>
                      {isPaidInitial ? '✓ Paid' : '⏳ Pending Deposit'}
                    </span>
                  </div>
                  <div style={{ width: '100%', background: '#fff', padding: '10px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.12)', boxSizing: 'border-box' }}>
                    <span style={{ fontWeight: 700, color: 'var(--navy)' }}>Project Final Balance - Your Allocation:</span>
                    <span style={{ display: 'block', marginTop: '6px', fontSize: '10px', padding: '3px 8px', borderRadius: '6px', background: isPaidBalance ? '#dcfce7' : '#fee2e2', color: isPaidBalance ? '#166534' : '#991b1b', fontWeight: 900, textAlign: 'center' }}>
                      {isPaidBalance ? '✓ Paid' : '⏳ Pending Balance'}
                    </span>
                  </div>
                </div>

                {(hasThisEntitySubmitted || isPaidInitial) && (
                  <div style={{ marginTop: '15px' }}>
                    {!isManuallyUnlocked ? (
                      <button 
                        onClick={() => handleToggleBalanceUnlock(lead.id, true)}
                        style={{ width: '100%', background: 'var(--navy)', color: '#fff', border: 'none', padding: '10px', borderRadius: '8px', fontWeight: 900, fontSize: '10px', cursor: 'pointer', fontFamily: 'monospace', letterSpacing: '0.5px', boxSizing: 'border-box' }}
                      >
                        APPROVE YOUR FINAL ALLOCATION FOR PROJECT PAYMENT
                      </button>
                    ) : (
                      <div style={{ background: 'var(--cyan-soft)', border: '1px solid var(--navy-2)', padding: '10px', borderRadius: '8px', textAlign: 'center', boxSizing: 'border-box' }}>
                        <span style={{ fontSize: '10px', fontWeight: 900, color: 'var(--navy-2)', fontFamily: 'monospace', display: 'block', marginBottom: '6px', wordBreak: 'break-word' }}>
                          🔓 YOUR FINAL ALLOCATION APPROVED FOR CUSTOMER PROJECT PAYMENT
                        </span>
                        <button 
                          onClick={() => handleToggleBalanceUnlock(lead.id, false)}
                          style={{ background: '#3b4a63', color: '#fff', border: 'none', padding: '6px 12px', borderRadius: '6px', fontWeight: 900, fontSize: '9px', cursor: 'pointer', fontFamily: 'monospace' }}
                        >
                          LOCK AGAIN
                        </button>
                      </div>
                    )}
                  </div>
                )}
                
                {isPaidBalance && (
                  <div style={{ marginTop: '12px' }}>
                    <button 
                      onClick={(e) => {
                        e.stopPropagation();
                        const targetId = lead.id;
                        handleDeleteLead(targetId);
                      }}
                      style={{ 
                        width: '100%', 
                        background: '#fee2e2', 
                        color: '#991b1b', 
                        border: 'none', 
                        padding: '10px', 
                        borderRadius: '6px', 
                        fontWeight: 900, 
                        fontSize: '10px', 
                        cursor: 'pointer', 
                        fontFamily: 'monospace',
                        position: 'relative',
                        zIndex: 10,
                        pointerEvents: 'auto',
                        boxSizing: 'border-box'
                      }}
                    >
                      REMOVE COMPLETED RECORD FROM MY VIEW
                    </button>
                  </div>
                )}
              </div>
            </div>
          );
        })
    )}
  </div>
)}
            
            
            {(entityType === 'provider' || isAdmin) && (
              <div style={{marginBottom: '40px', boxSizing: 'border-box', width: '100%'}}>
                <h3 style={{fontSize: '15px', color: 'var(--navy)', marginBottom: '15px', wordBreak: 'break-word'}}>
                  {isAdmin ? 'Global Hardware Provider Inventory' : `Hardware Catalog for ${selectedEntityName}`}
                </h3>
                
                {entityType === 'provider' && (
                  <div style={{background: '#fff', border: '3px solid var(--cyan)', borderRadius: '16px', padding: '15px', marginBottom: '25px', boxSizing: 'border-box', width: '100%'}}>
                    <span className="phase-label">ADD / UPDATE HARDWARE ITEM</span>
                    <form onSubmit={handleSaveProduct}>
                      <div style={{display: 'grid', gridTemplateColumns: '1fr', gap: '12px', marginTop: '12px'}}>
                        <input type="text" placeholder="SKU ID (e.g. AZ-PANEL-01)" value={formSku} onChange={e => setFormSku(e.target.value)} required style={{padding: '10px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.16)', fontSize: '11px', width: '100%', boxSizing: 'border-box'}} />
                        <input type="text" placeholder="Product Name" value={formName} onChange={e => setFormName(e.target.value)} required style={{padding: '10px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.16)', fontSize: '11px', width: '100%', boxSizing: 'border-box'}} />
                        <select value={formCategory} onChange={e => setFormCategory(e.target.value)} style={{padding: '10px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.16)', fontSize: '11px', background: '#fff', width: '100%', boxSizing: 'border-box'}}>
                          <option value="SOLAR">Solar Modules / Panels</option>
                          <option value="STORAGE_BATTERIES">Storage Batteries</option>
                          <option value="INVERTERS">Inverter / Micro-inverter</option>
                          <option value="EV">EV Charger</option>
                        </select>
                        <input type="number" step="0.01" placeholder="Price (₱)" value={formPrice} onChange={e => setFormPrice(e.target.value)} required style={{padding: '10px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.16)', fontSize: '11px', width: '100%', boxSizing: 'border-box'}} />
                        <input type="number" placeholder="Quantity" value={formQuantity} onChange={e => setFormQuantity(e.target.value)} required style={{padding: '10px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.16)', fontSize: '11px', width: '100%', boxSizing: 'border-box'}} />
                      </div>
                      <button type="submit" disabled={savingItem} style={{marginTop: '15px', background: 'var(--cyan-d)', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '8px', fontWeight: 900, fontSize: '10px', cursor: 'pointer', width: '100%', boxSizing: 'border-box'}}>
                        {savingItem ? 'SAVING...' : 'PUBLISH TO INVENTORY'}
                      </button>
                    </form>
                  </div>
                )}

                {shipments.length === 0 ? (
                  <p style={{fontSize: '11px', color: '#3b4a63', fontFamily: 'monospace'}}>No hardware items found in database for this node.</p>
                ) : (
                  shipments.map(s => (
                    <div key={s.id} className="inventory-item-row" style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fff', padding: '12px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.16)', marginBottom: '10px', flexWrap: 'wrap', gap: '10px', boxSizing: 'border-box', width: '100%'}}>
                      <div style={{minWidth: 0, flex: 1}}>
                        <strong style={{wordBreak: 'break-word'}}>{s.name}</strong> <span style={{fontSize: '11px', color: '#3b4a63', wordBreak: 'break-word'}}>({s.provider_name})</span>
                        <div style={{fontSize: '10px', color: 'var(--cyan-d)', fontFamily: 'monospace', marginTop: '3px', wordBreak: 'break-word'}}>SKU: {s.id} | Category: {s.category || 'SOLAR'} | Price: <strong>₱{s.price}</strong></div>
                      </div>
                      <div className="inventory-actions" style={{display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap'}}>
                        <span style={{fontSize: '11px', whiteSpace: 'nowrap'}}>Qty: <strong>{s.quantity}</strong></span>
                        {entityType === 'provider' && (
                          <div style={{display: 'flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap'}}>
                            <button onClick={() => handleProviderQuantityChange(s.id, -1)} style={{padding: '6px 10px', cursor: 'pointer', borderRadius: '4px', border: '1px solid rgba(10,31,61,.16)', background: '#fff'}}>-</button>
                            <button onClick={() => handleProviderQuantityChange(s.id, 1)} style={{padding: '6px 10px', cursor: 'pointer', borderRadius: '4px', border: '1px solid rgba(10,31,61,.16)', background: '#fff'}}>+</button>
                            <button onClick={() => handleProviderPriceChange(s.id, s.price)} style={{fontSize: '9px', padding: '8px 10px', background: 'var(--cyan-d)', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'}}>Edit Price</button>
                            <button onClick={() => handleDeleteProviderItem(s.id, s.name)} className="btn-delete" style={{fontSize: '9px', padding: '8px 10px', background: '#fee2e2', color: '#991b1b', border: 'none', borderRadius: '6px', fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'}}>Delete</button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

            {(entityType === 'installer' || isAdmin) && (
              <div style={{marginBottom: '40px', boxSizing: 'border-box', width: '100%'}}>
                <h3 style={{fontSize: '15px', color: 'var(--navy)', marginBottom: '15px', wordBreak: 'break-word'}}>
                  {isAdmin ? 'Global Installer Labor Catalog' : `Installer Services Catalog for ${selectedEntityName}`}
                </h3>

                {entityType === 'installer' && (
                  <div style={{background: '#fff', border: '3px solid var(--navy-2)', borderRadius: '16px', padding: '15px', marginBottom: '25px', boxSizing: 'border-box', width: '100%'}}>
                    <span className="phase-label" style={{color: 'var(--navy-2)'}}>ADD / UPDATE INSTALLATION SERVICE</span>
                    <form onSubmit={handleSaveInstallerItem}>
                      <div style={{display: 'grid', gridTemplateColumns: '1fr', gap: '12px', marginTop: '12px'}}>
                        <input type="text" placeholder="Item Code (e.g. LAB-01)" value={instFormSku} onChange={e => setInstFormSku(e.target.value)} required style={{padding: '10px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.18)', fontSize: '11px', width: '100%', boxSizing: 'border-box'}} />
                        <input type="text" placeholder="Service Name" value={instFormName} onChange={e => setInstFormName(e.target.value)} required style={{padding: '10px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.18)', fontSize: '11px', width: '100%', boxSizing: 'border-box'}} />
                        <select value={instFormCategory} onChange={e => setInstFormCategory(e.target.value)} style={{padding: '10px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.18)', fontSize: '11px', background: '#fff', width: '100%', boxSizing: 'border-box'}}>
                          <option value="TECHNICAL_SURVEY">Technical Survey Inspection</option>
                          <option value="ROOF_LABOR">Roof Mounting Labor</option>
                          <option value="ELECTRICAL_LABOR">Electrical Wiring Labor</option>
                        </select>
                        <input type="number" step="0.01" placeholder="Fee (₱)" value={instFormPrice} onChange={e => setInstFormPrice(e.target.value)} required style={{padding: '10px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.18)', fontSize: '11px', width: '100%', boxSizing: 'border-box'}} />
                        <input type="number" placeholder="Capacity / Slots" value={instFormQuantity} onChange={e => setInstFormQuantity(e.target.value)} required style={{padding: '10px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.18)', fontSize: '11px', width: '100%', boxSizing: 'border-box'}} />
                      </div>
                      <input type="text" placeholder="Description..." value={instFormDescription} onChange={e => setInstFormDescription(e.target.value)} style={{width: '100%', marginTop: '12px', padding: '10px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.18)', fontSize: '11px', boxSizing: 'border-box'}} />
                      <button type="submit" disabled={savingInstItem} style={{marginTop: '15px', background: 'var(--navy-2)', color: '#fff', border: 'none', padding: '10px 20px', borderRadius: '8px', fontWeight: 900, fontSize: '10px', cursor: 'pointer', width: '100%', boxSizing: 'border-box'}}>
                        {savingInstItem ? 'SAVING...' : 'PUBLISH SERVICE'}
                      </button>
                    </form>
                  </div>
                )}

                {installerInventory.length === 0 ? (
                  <p style={{fontSize: '11px', color: '#3b4a63', fontFamily: 'monospace'}}>No service items found in database for this node.</p>
                ) : (
                  installerInventory.map(item => (
                    <div key={item.id} className="inventory-item-row" style={{display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: '#fff', padding: '12px', borderRadius: '8px', border: '1px solid rgba(10,31,61,.18)', marginBottom: '10px', flexWrap: 'wrap', gap: '10px', boxSizing: 'border-box', width: '100%'}}>
                      <div style={{minWidth: 0, flex: 1}}>
                        <strong style={{wordBreak: 'break-word'}}>{item.item_name}</strong> <span style={{fontSize: '11px', color: '#3b4a63', wordBreak: 'break-word'}}>({item.installer_name})</span>
                        <div style={{fontSize: '10px', color: 'var(--navy-2)', fontFamily: 'monospace', marginTop: '3px', wordBreak: 'break-word'}}>Code: {item.id} | Price: <strong>₱{item.price}</strong></div>
                      </div>
                      <div className="inventory-actions" style={{display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap'}}>
                        <span style={{fontSize: '11px', whiteSpace: 'nowrap'}}>Slots: <strong>{item.quantity}</strong></span>
                        {entityType === 'installer' && (
                          <div style={{display: 'flex', gap: '5px', alignItems: 'center', flexWrap: 'wrap'}}>
                            <button onClick={() => handleInstallerQuantityChange(item.id, -1)} style={{padding: '6px 10px', cursor: 'pointer', borderRadius: '4px', border: '1px solid rgba(10,31,61,.18)', background: '#fff'}}>-</button>
                            <button onClick={() => handleInstallerQuantityChange(item.id, 1)} style={{padding: '6px 10px', cursor: 'pointer', borderRadius: '4px', border: '1px solid rgba(10,31,61,.18)', background: '#fff'}}>+</button>
                            <button onClick={() => handleInstallerPriceChange(item.id, item.price)} style={{fontSize: '9px', padding: '8px 10px', background: 'var(--navy-2)', color: '#fff', border: 'none', borderRadius: '6px', fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'}}>Edit Price</button>
                            <button onClick={() => handleDeleteInstallerItem(item.id, item.item_name)} className="btn-delete" style={{fontSize: '9px', padding: '8px 10px', background: '#fee2e2', color: '#991b1b', border: 'none', borderRadius: '6px', fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap'}}>Delete</button>
                          </div>
                        )}
                      </div>
                    </div>
                  ))
                )}
              </div>
            )}

          </div>
        )}
      </div>



 {showNotificationsModal && (
  <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, width: '100vw', height: '100vh', background: 'rgba(0,0,0,0.5)', display: 'flex', justifyContent: 'center', alignItems: 'center', zIndex: 9999, boxSizing: 'border-box', padding: '15px' }}>
    <div className="modal-content" style={{ maxWidth: '650px', width: '95%', background: '#fff', padding: '20px', borderRadius: '16px', maxHeight: '85vh', overflowY: 'auto', boxSizing: 'border-box' }}>
      
      {/* Intestazione fissa del Modale */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', borderBottom: '1px solid rgba(10,31,61,.12)', paddingBottom: '10px' }}>
        <h3 style={{ fontSize: '15px', color: 'var(--navy)', margin: 0, fontWeight: 900, fontFamily: 'monospace' }}>📋 INCOMING CUSTOMER LEADS POOL</h3>
        <button 
          onClick={() => setShowNotificationsModal(false)}
          style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '6px 10px', borderRadius: '6px', fontWeight: 'bold', cursor: 'pointer', fontSize: '11px' }}
        >
          ✕ Close
        </button>
      </div>

      {/* Controllo e mapping dei lead */}
      {(!incomingLeads || incomingLeads.length === 0) ? (
        <p style={{ fontFamily: 'monospace', fontSize: '12px', color: '#3b4a63', textAlign: 'center', padding: '20px' }}>
          No customer leads found in network pool.
        </p>
      ) : (
        incomingLeads.map(lead => {
          if (!lead) return null;

          const cleanCurrentEntity = (selectedEntityName || '').toLowerCase().replace(/[\s_-]/g, '').trim();
          const assignedEntityForThisRole = entityType === 'provider' ? lead.assigned_provider : lead.assigned_installer;

          if (assignedEntityForThisRole && assignedEntityForThisRole.toLowerCase().replace(/[\s_-]/g, '').trim() !== cleanCurrentEntity) {
            return null;
          }

          let pdfData = {};
          try {
            pdfData = typeof lead.quote_pdf_data === 'string' ? JSON.parse(lead.quote_pdf_data) : (lead.quote_pdf_data || {});
          } catch (e) {
            pdfData = {};
          }

          const customerName = lead.customer_name || lead.full_name || pdfData.full_name || pdfData.entity_name || lead.quote_details?.full_name || 'Valued Customer';
          const customerEmail = lead.customer_email || lead.email || pdfData.email || pdfData.corporate_email || lead.quote_details?.email || 'N/A';
          
          const rawBill = lead.monthly_bill || pdfData.monthly_bill || pdfData.monthly_utility_bill || lead.quote_details?.monthly_bill || lead.average_monthly_bill || '0';
          const cleanBillNumber = String(rawBill).replace(/[^0-9.]/g, '');
          const customerBill = Number(cleanBillNumber) || 0;

          const customerAddress = lead.address || lead.installation_address || pdfData.address || pdfData.installation_address || lead.quote_details?.address || 'N/A';
          const roofType = lead.roof_type || lead.roof_structure || pdfData.roof_type || pdfData.roof_structure || lead.quote_details?.roof_type || 'N/A';
          const projectDesc = lead.project_description || pdfData.project_description || lead.notes || 'N/A';
          const energyObjective = lead.objective || pdfData.energy_objective || 'N/A';
          
          const rawAcceptedList = entityType === 'provider' ? lead.partner_accepted_by : lead.installer_accepted_by;
          let acceptedList = [];
          try {
            if (Array.isArray(rawAcceptedList)) {
              acceptedList = rawAcceptedList;
            } else if (typeof rawAcceptedList === 'string') {
              acceptedList = rawAcceptedList.startsWith('[') ? JSON.parse(rawAcceptedList) : [rawAcceptedList];
            } else if (rawAcceptedList) {
              acceptedList = [rawAcceptedList];
            }
          } catch (e) {
            acceptedList = rawAcceptedList ? [String(rawAcceptedList)] : [];
          }

          const isCurrentEntityAccepted = acceptedList.some(item => {
            let itemName = typeof item === 'string' ? item : JSON.stringify(item);
            let cleanItem = itemName.replace(/[\[\]"]/g, '').toLowerCase().replace(/[\s_-]/g, '').trim();
            return cleanItem === cleanCurrentEntity;
          });

          const proposalsArray = entityType === 'provider' ? (lead.provider_proposals || []) : (lead.installer_proposals || []);
          const myProposal = proposalsArray.find(p => {
            const propName = (p.entity_name || p.provider_name || p.installer_name || p.name || '').toLowerCase().replace(/[\s_-]/g, '').trim();
            return propName === cleanCurrentEntity;
          });

          const isProposalSaved = Boolean(
            myProposal && 
            (
              String(myProposal.panel_model || '').trim() !== '' ||
              String(myProposal.install_period || '').trim() !== '' ||
              Number(myProposal.base_price || 0) > 0 || 
              Number(myProposal.labor_cost || 0) > 0 || 
              Number(myProposal.recommended_price || 0) > 0
            )
          );

          const currentInput = quoteInputs[lead.id] || {};
          const inputState = {
            panelModel: currentInput.panelModel ?? myProposal?.panel_model ?? '',
            inverterBattery: currentInput.inverterBattery ?? myProposal?.inverter_battery ?? '',
            basePrice: currentInput.basePrice ?? myProposal?.base_price ?? '',
            recommendedPrice: currentInput.recommendedPrice ?? myProposal?.recommended_price ?? '',
            installPeriod: currentInput.installPeriod ?? myProposal?.install_period ?? '',
            workmanshipTerms: currentInput.workmanshipTerms ?? myProposal?.workmanship_terms ?? 'Standard Terms',
            laborCost: currentInput.laborCost ?? myProposal?.labor_cost ?? ''
          };

          return (
            <div key={lead.id} className="lead-card" style={{ border: '1px solid rgba(10,31,61,.18)', padding: '12px', borderRadius: '10px', marginBottom: '15px', background: '#fbf8f1', boxSizing: 'border-box', width: '100%' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                <div style={{ fontSize: '10px', color: 'var(--cyan-d)', fontWeight: 900, fontFamily: 'monospace' }}>TX: {lead.id?.split('-')[0].toUpperCase()}</div>
                
                <button
                  onClick={() => {
                    if (typeof generateAndDownloadClientBroadcastPDF === 'function') {
                      generateAndDownloadClientBroadcastPDF(lead);
                    } else {
                      alert(`Downloading client request broadcast PDF for: ${customerName}`);
                    }
                  }}
                  style={{ background: '#3b4a63', color: '#fff', border: 'none', padding: '4px 8px', borderRadius: '4px', fontSize: '9px', fontWeight: 'bold', cursor: 'pointer', fontFamily: 'monospace', whiteSpace: 'nowrap' }}
                >
                  📄 VIEW CLIENT BROADCAST PDF
                </button>
              </div>

              <h4 style={{ margin: '6px 0', fontSize: '14px', wordBreak: 'break-word' }}>{customerName} ({customerEmail})</h4>
              
              <div style={{ fontSize: '11px', color: '#3b4a63', marginBottom: '12px', lineHeight: '1.6', wordBreak: 'break-word' }}>
                Monthly Bill: <strong>₱{customerBill.toLocaleString()}</strong><br/>
                Address: <strong>{customerAddress}</strong> | Roof Type: <strong>{roofType}</strong><br/>
                Objective: <strong>{energyObjective}</strong> | Notes: <em>{projectDesc}</em>
              </div>

              {/* --- SITE SURVEY PHOTOS --- */}
              {(() => {
                const photos = lead.site_photos || lead.quote_details?.site_photos || {};
                const mdpList = photos.mdp || [];
                const houseList = photos.house || [];
                const meterList = photos.meter || [];
                const inverterList = photos.inverter || [];

                const hasAnyPhoto = mdpList.length > 0 || houseList.length > 0 || meterList.length > 0 || inverterList.length > 0;

                if (!hasAnyPhoto) return null;

const renderThumbnails = (arr, label) => {
                  if (!arr || arr.length === 0) return null;
                  return (
                    <div style={{ marginTop: '6px' }}>
                      <span style={{ fontSize: '10px', fontWeight: 'bold', color: 'var(--cyan-d)' }}>{label}:</span>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', marginTop: '3px' }}>
                        {arr.map((imgSrc, idx) => (
                          <a 
                            key={idx} 
                            href={imgSrc} 
                            target="_blank" 
                            rel="noopener noreferrer" 
                            title="Click to view full size"
                            onClick={(e) => {
                              if (imgSrc && imgSrc.startsWith('data:image')) {
                                e.preventDefault();
                                const newWindow = window.open();
                                if (newWindow) {
                                  newWindow.document.write(`<iframe src="${imgSrc}" frameborder="0" style="border:0; top:0; left:0; bottom:0; right:0; width:100%; height:100%;" allowfullscreen></iframe>`);
                                }
                              } else if (!imgSrc || !imgSrc.startsWith('http')) {
                                e.preventDefault();
                                alert("Image not available or invalid link.");
                              }
                            }}
                          >
                            <img 
                              src={imgSrc} 
                              alt="Site Survey" 
                              style={{ width: '45px', height: '45px', objectFit: 'cover', borderRadius: '4px', border: '1px solid rgba(10,31,61,.18)', cursor: 'pointer' }} 
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                            />
                          </a>
                        ))}
                      </div>
                    </div>
                  );
                };

                return (
                  <div style={{ background: '#f7f2e8', padding: '10px', borderRadius: '6px', marginBottom: '12px', border: '1px solid rgba(10,31,61,.12)', boxSizing: 'border-box' }}>
                    <p style={{ margin: '0 0 6px 0', fontSize: '10px', fontWeight: 'bold', color: 'var(--navy)' }}>📸 Site Survey Photos (Click to view):</p>
                    {renderThumbnails(mdpList, 'MDP Panel')}
                    {renderThumbnails(houseList, 'House / Roof')}
                    {renderThumbnails(meterList, 'Electric Meter')}
                    {renderThumbnails(inverterList, 'Inverter Area')}
                  </div>
                );
              })()}

              {!isCurrentEntityAccepted ? (
                <div style={{ background: '#fef9c3', border: '1px solid #facc15', padding: '12px', borderRadius: '8px', textAlign: 'center', boxSizing: 'border-box' }}>
                  <span style={{ fontSize: '10px', fontWeight: 800, color: '#854d0e', display: 'block', marginBottom: '8px', wordBreak: 'break-word' }}>
                    ⏳ NEW CUSTOMER REQUEST - PENDING YOUR ACCEPTANCE
                  </span>
                  <div style={{ display: 'flex', gap: '8px', justifyContent: 'center', flexWrap: 'wrap' }}>
                    <button 
                      onClick={() => handleAcceptLead(lead.id)}
                      className="lead-action lead-action--accept"
                      disabled={Boolean(leadActions[lead.id])}
                      aria-busy={leadActions[lead.id] === 'accepting'}
                      style={{ background: '#10b981', color: '#fff', border: 'none', padding: '8px 12px', borderRadius: '6px', fontWeight: 900, fontSize: '10px', cursor: leadActions[lead.id] ? 'wait' : 'pointer', flex: 1, minWidth: '110px' }}
                    >
                      {leadActions[lead.id] === 'accepting' ? 'CLAIMING…' : '✓ ACCEPT & CLAIM'}
                    </button>
                    <button 
                      onClick={() => handleRejectLead(lead.id)}
                      className="lead-action lead-action--reject"
                      disabled={Boolean(leadActions[lead.id])}
                      aria-busy={leadActions[lead.id] === 'declining'}
                      style={{ background: '#ef4444', color: '#fff', border: 'none', padding: '8px 12px', borderRadius: '6px', fontWeight: 900, fontSize: '10px', cursor: leadActions[lead.id] ? 'wait' : 'pointer', minWidth: '110px' }}
                    >
                      {leadActions[lead.id] === 'declining' ? 'DECLINING…' : '✕ REJECT / NO THANKS'}
                    </button>
                  </div>
                </div>
              ) : !isProposalSaved ? (
                <div style={{ background: 'var(--cyan-soft)', border: '1px solid var(--navy-2)', padding: '12px', borderRadius: '8px', boxSizing: 'border-box' }}>
                  {leadActions[lead.id] === 'accepting' && (
                    <div className="lead-sync-note">✓ Availability recorded - preparing your proposal form</div>
                  )}
                  <span style={{ fontSize: '11px', fontWeight: 900, color: 'var(--navy-2)', display: 'block', marginBottom: '10px', wordBreak: 'break-word' }}>
                    📜 COMPLIANCE & PRICING FORM (Required before submission)
                  </span>
                  <div style={{ marginBottom: '10px', padding: '8px', borderRadius: '6px', background: '#fff', border: '1px solid rgba(10,31,61,.16)', fontSize: '10px', fontWeight: 800, color: 'var(--navy-2)' }}>
                    TAX PROFILE: {taxProfile.vatRegistered ? `VAT REGISTERED (${taxProfile.vatRate}%)` : 'NON-VAT'} · PRICE MODE: {taxProfile.pricesIncludeTax ? 'TAX INCLUDED' : 'TAX EXCLUDED'}
                  </div>

                  {entityType === 'provider' ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '11px' }}>
                      <div>
                        <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '2px' }}>Panel Model:</label>
                        <input 
                          type="text" 
                          value={inputState.panelModel} 
                          onChange={(e) => handleQuoteInputChange(lead.id, 'panelModel', e.target.value)}
                          placeholder="e.g. Trina Solar 550W Tier-1"
                          style={{ width: '100%', padding: '6px', borderRadius: '4px', border: '1px solid rgba(10,31,61,.18)', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '2px' }}>Inverter & Battery Specs:</label>
                        <input 
                          type="text" 
                          value={inputState.inverterBattery} 
                          onChange={(e) => handleQuoteInputChange(lead.id, 'inverterBattery', e.target.value)}
                          placeholder="e.g. Huawei Hybrid 5kW + LiFePO4"
                          style={{ width: '100%', padding: '6px', borderRadius: '4px', border: '1px solid rgba(10,31,61,.18)', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '2px' }}>Base Price (₱ {taxProfile.pricesIncludeTax ? 'Tax Included' : 'Tax Excluded'}):</label>
                        <input 
                          type="number" 
                          value={inputState.basePrice} 
                          onChange={(e) => handleQuoteInputChange(lead.id, 'basePrice', e.target.value)}
                          placeholder="150000"
                          style={{ width: '100%', padding: '6px', borderRadius: '4px', border: '1px solid rgba(10,31,61,.18)', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '2px' }}>Recommended Price (₱):</label>
                        <input 
                          type="number" 
                          value={inputState.recommendedPrice} 
                          onChange={(e) => handleQuoteInputChange(lead.id, 'recommendedPrice', e.target.value)}
                          placeholder="168000"
                          style={{ width: '100%', padding: '6px', borderRadius: '4px', border: '1px solid rgba(10,31,61,.18)', boxSizing: 'border-box' }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '11px' }}>
                      <div>
                        <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '2px' }}>Installation Period:</label>
                        <input 
                          type="text" 
                          value={inputState.installPeriod} 
                          onChange={(e) => handleQuoteInputChange(lead.id, 'installPeriod', e.target.value)}
                          placeholder="e.g. 3-5 Working Days"
                          style={{ width: '100%', padding: '6px', borderRadius: '4px', border: '1px solid rgba(10,31,61,.18)', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '2px' }}>Workmanship Terms:</label>
                        <input 
                          type="text" 
                          value={inputState.workmanshipTerms} 
                          onChange={(e) => handleQuoteInputChange(lead.id, 'workmanshipTerms', e.target.value)}
                          placeholder="Standard Terms & Structural Warranty"
                          style={{ width: '100%', padding: '6px', borderRadius: '4px', border: '1px solid rgba(10,31,61,.18)', boxSizing: 'border-box' }}
                        />
                      </div>
                      <div>
                        <label style={{ fontWeight: 'bold', display: 'block', marginBottom: '2px' }}>Labor Cost (₱ {taxProfile.pricesIncludeTax ? 'Tax Included' : 'Tax Excluded'}):</label>
                        <input 
                          type="number" 
                          value={inputState.laborCost} 
                          onChange={(e) => handleQuoteInputChange(lead.id, 'laborCost', e.target.value)}
                          placeholder="25000"
                          style={{ width: '100%', padding: '6px', borderRadius: '4px', border: '1px solid rgba(10,31,61,.18)', boxSizing: 'border-box' }}
                        />
                      </div>
                    </div>
                  )}

                  <div style={{ marginTop: '12px' }}><label style={{ display: 'block', marginBottom: '8px', fontSize: '11px', fontWeight: 'bold' }}>Proposal description
<textarea maxLength={4000} rows={3} value={currentInput.proposal_description ?? myProposal?.proposal_description ?? ''} onChange={e => handleQuoteInputChange(lead.id, 'proposal_description', e.target.value)} style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }} /></label>
<label style={{ display: 'block', marginBottom: '8px', fontSize: '11px', fontWeight: 'bold' }}>Included in this proposal
<textarea maxLength={4000} rows={3} value={currentInput.inclusions ?? myProposal?.inclusions ?? ''} onChange={e => handleQuoteInputChange(lead.id, 'inclusions', e.target.value)} style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }} /></label>
<label style={{ display: 'block', marginBottom: '8px', fontSize: '11px', fontWeight: 'bold' }}>Excluded from this proposal
<textarea maxLength={4000} rows={3} value={currentInput.exclusions ?? myProposal?.exclusions ?? ''} onChange={e => handleQuoteInputChange(lead.id, 'exclusions', e.target.value)} style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }} /></label>
<label style={{ display: 'block', marginBottom: '8px', fontSize: '11px', fontWeight: 'bold' }}>Proposal valid until
<input type="date" value={currentInput.valid_until ?? myProposal?.valid_until ?? ''} onChange={e => handleQuoteInputChange(lead.id, 'valid_until', e.target.value)} style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }} /></label>
<label style={{ display: 'block', marginBottom: '8px', fontSize: '11px', fontWeight: 'bold' }}>Special conditions
<textarea maxLength={4000} rows={3} value={currentInput.special_conditions ?? myProposal?.special_conditions ?? ''} onChange={e => handleQuoteInputChange(lead.id, 'special_conditions', e.target.value)} style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }} /></label>
{entityType === 'provider' && (<label style={{ display: 'block', marginBottom: '8px', fontSize: '11px', fontWeight: 'bold' }}>Equipment warranty
<textarea maxLength={4000} rows={3} value={currentInput.equipment_warranty ?? myProposal?.equipment_warranty ?? ''} onChange={e => handleQuoteInputChange(lead.id, 'equipment_warranty', e.target.value)} style={{ width: '100%', padding: '6px', boxSizing: 'border-box' }} /></label>)}</div>
                  <button
                    onClick={() => saveDetailedQuotation(lead.id, entityType)}
                    disabled={Boolean(savingLeadIds[lead.id])}
                    aria-busy={Boolean(savingLeadIds[lead.id])}
                    style={{ background: 'var(--navy-2)', color: '#fff', border: 'none', padding: '10px', borderRadius: '6px', fontWeight: 900, fontSize: '11px', cursor: savingLeadIds[lead.id] ? 'wait' : 'pointer', width: '100%', marginTop: '12px', boxSizing: 'border-box' }}
                  >
                    {savingLeadIds[lead.id] ? 'SAVING PROPOSAL…' : '💾 SAVE & LOCK PROPOSAL'}
                  </button>
                </div>
              ) : (
                <div style={{ background: '#fef9c3', border: '1px solid #facc15', padding: '12px', borderRadius: '8px', textAlign: 'center', boxSizing: 'border-box' }}>
                  <span style={{ fontSize: '10px', fontWeight: 800, color: '#854d0e', display: 'block', marginBottom: '6px', wordBreak: 'break-word' }}>
                    ✅ CLAIMED & PENDING CLIENT SELECTION
                  </span>
                  <p style={{ fontSize: '10px', color: '#713f12', marginBottom: '10px', wordBreak: 'break-word' }}>
                    Proposal submitted to network pool. Waiting for client confirmation.
                  </p>
                </div>
              )}
            </div>
          );
        })
      )}
     </div>
    </div>
 )}
 </div>
)}

