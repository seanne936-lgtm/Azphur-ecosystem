// [Complete Integrated SolarQuoteMarketplacePage Component - Synchronized with Partner Whitelists, Quotes, and Escrow Financials]
"use client";

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import AZPHURFundingOptionsPanel from './AZPHUR_FundingOptionsPanel';


function proposalPresentationHTML(proposal: any, provider: boolean) {
  const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escape = (value: unknown) => String(value ?? '').replace(/[&<>"']/g, c => entities[c]).replace(/\r?\n/g, '<br/>');
  const fields = [['partner_description','About this partner'],['proposal_description','Proposed solution'],['inclusions','Included'],['exclusions','Excluded'],['valid_until','Proposal valid until'],['special_conditions','Special conditions'], ...(provider ? [['equipment_warranty','Equipment warranty']] : [])];
  return fields.filter(([key]) => String(proposal?.[key] ?? '').trim()).map(([key,label]) => '<div style="margin:12px 0;overflow-wrap:anywhere;page-break-inside:avoid"><strong>' + label + '</strong><div>' + escape(proposal[key]) + '</div></div>').join('');
}

export default function SolarQuoteMarketplacePage() {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  
  // Public Form
  const [fullName, setFullName] = useState('');
  const [emailForm, setEmailForm] = useState('');
  const [phone, setPhone] = useState('');
  const [monthlyBill, setMonthlyBill] = useState('');
  const [roofType, setRoofType] = useState('Flat');
  const [objective, setObjective] = useState('');
  const [address, setAddress] = useState(''); 
  const [projectDescription, setProjectDescription] = useState('');         
  const [loadingForm, setLoadingForm] = useState(false);
  const [successForm, setSuccessForm] = useState(false);
  const [isSubmitUnlocked, setIsSubmitUnlocked] = useState(false);
  const [mdpPhotos, setMdpPhotos] = useState<FileList | null>(null);
const [housePhotos, setHousePhotos] = useState<FileList | null>(null);
const [meterPhotos, setMeterPhotos] = useState<FileList | null>(null);
const [inverterPhotos, setInverterPhotos] = useState<FileList | null>(null);

  // Auth States
  const [session, setSession] = useState<any>(null);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [loadingAuth, setLoadingAuth] = useState(false);
  const [showLogin, setShowLogin] = useState(false); // Corretto lo stato setShowLogin
const totalPhotosCount = (mdpPhotos?.length || 0) + (housePhotos?.length || 0) + (meterPhotos?.length || 0) + (inverterPhotos?.length || 0);

  // Private Data States
  const [myQuotations, setMyQuotations] = useState<any[]>([]);
  const [loadingQuotes, setLoadingQuotes] = useState(false);
  const [paymentLoading, setPaymentLoading] = useState<Record<string, boolean>>({});
  const [isAuthorizedCustomer, setIsAuthorizedCustomer] = useState<boolean>(false);
  const [, setDebugStatus] = useState<string>("Waiting...");

  // Active Chat State
  const [activeChatQuoteId, setActiveChatQuoteId] = useState<string | null>(null);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [chatTargetType, setChatTargetType] = useState<'provider' | 'installer'>('provider');

  useEffect(() => {
    setMounted(true);
    
    supabase.auth.getSession().then(async ({ data: { session } }) => {
      setSession(session);
      if (session?.user?.email) {
        await verifyMarketplaceAccess(session.user.email.toLowerCase().trim());
      }
    });

    

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (_event, session) => {
      setSession(session);
      if (session?.user?.email) {
        await verifyMarketplaceAccess(session.user.email.toLowerCase().trim());
      } else {
        setMyQuotations([]);
        setIsAuthorizedCustomer(false);
        setDebugStatus("No active user session");
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  

  const parseEntityName = (item: any): string => {
    if (!item) return '';
    let current = item;
    
    for (let i = 0; i < 5; i++) {
      if (typeof current === 'string') {
        try {
          current = JSON.parse(current);
          continue;
        } catch (e) {
          current = current.replace(/[\[\]"'\\]/g, '').trim();
          break;
        }
      } else if (Array.isArray(current)) {
        current = current.length > 0 ? current[0] : '';
      } else {
        break;
      }
    }

    return String(current || '').replace(/[\[\]"'\\]/g, '').trim() || 'Verified Partner';
  };

  const verifyMarketplaceAccess = async (userEmail: string): Promise<boolean> => {
    const emailClean = userEmail.toLowerCase().trim();
    setLoadingQuotes(true);
    
    try {
      const { data: authData } = await supabase.auth.getSession();
      const accessToken = authData.session?.access_token;
      if (!accessToken) throw new Error('Authentication required.');

      const response = await fetch(`/api/v1/solar-leads?email=${encodeURIComponent(emailClean)}`, {
        headers: { Authorization: `Bearer ${accessToken}` }
      });
      const resData = await response.json();
      
      if (response.ok && resData.success) {
        const quotations = resData.quotations || [];

        setDebugStatus(`Connected - Records: ${quotations.length}`);
        setIsAuthorizedCustomer(true);
        setMyQuotations(quotations);
        return true;
      } else {
        setDebugStatus("No records found for email");
        setIsAuthorizedCustomer(false);
        setMyQuotations([]);
        return false;
      }
    } catch (err: any) {
      setDebugStatus(`Error: ${err.message}`);
      setIsAuthorizedCustomer(false);
      return false;
    } finally {
      setLoadingQuotes(false);
    }
  };

  const fetchWhitelistEmailForPartner = async (partnerName: string, type: 'provider' | 'installer'): Promise<string> => {
    try {
      const cleanTarget = (partnerName || '').toLowerCase().replace(/[_]/g, ' ').trim();
      if (type === 'provider') {
        const { data, error } = await supabase
          .from('partner_whitelist')
          .select('email, provider_name')
          .maybeSingle();
        if (!error && data?.email) return data.email;
      } else {
        const { data, error } = await supabase
          .from('installers_whitelist')
          .select('email, installer_name')
          .maybeSingle();
        if (!error && data?.email) return data.email;
      }
    } catch (e) {
      console.error("Error fetching whitelist email:", e);
    }
    return type === 'provider' ? 'partner@azphur.com' : 'installer@azphur.com';
  };

// 1. Funzione per caricare le foto su Supabase Storage (definita una sola volta)
const handleUploadAllPhotos = async () => {
  const uploadCategoryFiles = async (files: FileList | null, folderName: string) => {
    const urls: string[] = [];
    if (!files || files.length === 0) return urls;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const filePath = `${folderName}/${Date.now()}_${file.name}`;
      
      const { error: uploadError } = await supabase.storage
        .from('site-surveys')
        .upload(filePath, file);

      if (uploadError) {
        console.error(`Error uploading ${file.name}:`, uploadError.message);
        continue;
      }

      const { data: publicUrlData } = supabase.storage
        .from('site-surveys')
        .getPublicUrl(filePath);

      if (publicUrlData?.publicUrl) {
        urls.push(publicUrlData.publicUrl);
      }
    }
    return urls;
  };

  const [mdpUrls, houseUrls, meterUrls, inverterUrls] = await Promise.all([
    uploadCategoryFiles(mdpPhotos, 'mdp'),
    uploadCategoryFiles(housePhotos, 'house'),
    uploadCategoryFiles(meterPhotos, 'meter'),
    uploadCategoryFiles(inverterPhotos, 'inverter')
  ]);

  return {
    mdp: mdpUrls,
    house: houseUrls,
    meter: meterUrls,
    inverter: inverterUrls
  };
};

// 2. Form submission function connected to your real states
const handleSubmitLead = async (e: React.FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  setLoadingForm(true);

  try {
    // 1. Upload photos to Supabase Storage and obtain public URLs (https://...)
    const sitePhotosPayload = await handleUploadAllPhotos();

    // 2. Save data into the Supabase database using the exact state names
    const { error } = await supabase
      .from('leads')
      .insert([
        {
          customer_name: fullName,
          customer_email: emailForm,
          phone: phone,
          monthly_bill: monthlyBill !== undefined && monthlyBill !== '' ? Number(monthlyBill) : null,
          roof_type: roofType || 'Flat',
          objective: objective || null,
          address: address || null,
          project_description: projectDescription || null,
          
          // Saving the correct public links into Supabase columns
          mdp_photos: sitePhotosPayload.mdp,
          house_photos: sitePhotosPayload.house,
          meter_photos: sitePhotosPayload.meter,
          inverter_photos: sitePhotosPayload.inverter,
        }
      ]);

    if (error) {
      throw error;
    }

    setSuccessForm(true);
    alert('Request and photos successfully submitted!');
  } catch (err: any) {
    console.error('Error during save:', err.message);
    alert('Error sending data. Please try again.');
  } finally {
    setLoadingForm(false);
  }
};


  type ProjectPaymentStage = 'downpayment' | 'final';

  const calculatePayableAmount = (
    baseAmount: number,
    vatRegistered: boolean,
    vatRate: number,
    pricesIncludeTax: boolean
  ) => {
    const safeBase = Number.isFinite(baseAmount) ? Math.max(baseAmount, 0) : 0;
    const safeRate = vatRegistered && Number.isFinite(vatRate) ? Math.max(vatRate, 0) : 0;

    if (!vatRegistered || safeRate === 0) {
      return { base: safeBase, vat: 0, total: safeBase };
    }

    if (pricesIncludeTax) {
      const netBase = safeBase / (1 + safeRate / 100);
      return { base: netBase, vat: safeBase - netBase, total: safeBase };
    }

    const vat = safeBase * (safeRate / 100);
    return { base: safeBase, vat, total: safeBase + vat };
  };

  // MOCK ONLY: one AZPHUR project payment updates both internal allocations.
  // When Xendit is connected, replace this function with a backend-created
  // checkout session. Never accept the amount or beneficiary from the browser.
  const handleSimulatedProjectPayment = async (leadId: string, stage: ProjectPaymentStage) => {
    const paymentKey = `${leadId}:${stage}`;
    setPaymentLoading(prev => ({ ...prev, [paymentKey]: true }));

    try {
      const paymentTarget = stage === 'downpayment' ? 'project_downpayment' : 'project_final';

      const response = await fetch('/api/v1/solar-leads', {
        method: 'PATCH',
       headers: {
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${session?.access_token}`
},
        body: JSON.stringify({ lead_id: leadId, payment_target: paymentTarget })
      });

      const data = await response.json();

      if (response.ok && data.success) {
        setMyQuotations(prev => prev.map(q => {
          if (q.id === leadId) {
            return stage === 'downpayment'
              ? { ...q, provider_paid: true, installer_paid: true }
              : { ...q, provider_balance_paid: true, installer_balance_paid: true };
          }
          return q;
        }));

        if (session?.user?.email) {
          await verifyMarketplaceAccess(session.user.email.toLowerCase().trim());
        }

        alert(`TEST PAYMENT CONFIRMED: AZPHUR PROJECT ${stage.toUpperCase()}. NO REAL MONEY MOVED.`);
      } else {
        alert(`TEST_PAYMENT_FAILED: ${data.error || 'Mock allocation failed'}`);
      }
    } catch (err) {
      alert("TEST_PAYMENT_ERROR");
    } finally {
      setPaymentLoading(prev => {
        const next = { ...prev };
        delete next[paymentKey];
        return next;
      });
    }
  };

  const handleDownloadProjectReceipt = async (q: any, stage: ProjectPaymentStage) => {
    if (typeof window === 'undefined') return;

    const isDownpayment = stage === 'downpayment';
    const isPaid = isDownpayment
      ? Boolean(q.provider_paid && q.installer_paid)
      : Boolean(q.provider_balance_paid && q.installer_balance_paid);

    if (!isPaid) {
      alert('RECEIPT_LOCKED: The complete AZPHUR project payment is not confirmed.');
      return;
    }

    const providerBase = Number(isDownpayment ? q.provider_downpayment : q.provider_balance) || 0;
    const installerBase = Number(isDownpayment ? q.installer_downpayment : q.installer_balance) || 0;
    const providerTax = calculatePayableAmount(
      providerBase,
      Boolean(q.provider_vat_registered),
      Number(q.provider_vat_rate) || 0,
      Boolean(q.provider_prices_include_tax)
    );
    const installerTax = calculatePayableAmount(
      installerBase,
      Boolean(q.installer_vat_registered),
      Number(q.installer_vat_rate) || 0,
      Boolean(q.installer_prices_include_tax)
    );
    const projectTotal = providerTax.total + installerTax.total;

    try {
      const html2pdfModule = await import('html2pdf.js');
      const html2pdf = html2pdfModule.default || html2pdfModule;
      const element = document.createElement('div');
      element.innerHTML = `
        <div style="padding:35px;font-family:Arial,sans-serif;color:#1d1d1f;max-width:700px;margin:auto;background:#fff;">
          <div style="border-bottom:2px solid #0891b2;padding-bottom:18px;margin-bottom:20px;display:flex;justify-content:space-between;gap:20px;">
            <div><h1 style="margin:0;color:#0891b2;letter-spacing:2px;">AZPHUR</h1><p style="margin:4px 0;font-size:10px;">Shaping Sustainable Possibilities</p></div>
            <div style="text-align:right;font-size:10px;"><strong>TEST PROJECT PAYMENT RECEIPT</strong><br/>${stage.toUpperCase()}<br/>TX: ${q.id?.split('-')[0].toUpperCase()}</div>
          </div>
          <div style="background:#f0f9fa;padding:15px;border-radius:8px;font-size:11px;line-height:1.7;margin-bottom:18px;">
            <strong>Customer:</strong> ${q.customer_name || 'Valued Customer'}<br/>
            <strong>Project address:</strong> ${q.address || 'N/A'}<br/>
            <strong>Payment status:</strong> TEST CONFIRMED - NO REAL MONEY MOVED
          </div>
          <table style="width:100%;border-collapse:collapse;font-size:11px;">
            <thead><tr style="background:#0891b2;color:#fff;"><th style="padding:9px;text-align:left;">Allocation</th><th style="padding:9px;text-align:right;">Base</th><th style="padding:9px;text-align:right;">VAT</th><th style="padding:9px;text-align:right;">Payable</th></tr></thead>
            <tbody>
              <tr style="border-bottom:1px solid #ddd;"><td style="padding:9px;">Provider - ${parseEntityName(q.assigned_provider)}</td><td style="padding:9px;text-align:right;">₱${providerTax.base.toLocaleString(undefined,{minimumFractionDigits:2})}</td><td style="padding:9px;text-align:right;">₱${providerTax.vat.toLocaleString(undefined,{minimumFractionDigits:2})}</td><td style="padding:9px;text-align:right;">₱${providerTax.total.toLocaleString(undefined,{minimumFractionDigits:2})}</td></tr>
              <tr style="border-bottom:1px solid #ddd;"><td style="padding:9px;">Installer - ${parseEntityName(q.assigned_installer)}</td><td style="padding:9px;text-align:right;">₱${installerTax.base.toLocaleString(undefined,{minimumFractionDigits:2})}</td><td style="padding:9px;text-align:right;">₱${installerTax.vat.toLocaleString(undefined,{minimumFractionDigits:2})}</td><td style="padding:9px;text-align:right;">₱${installerTax.total.toLocaleString(undefined,{minimumFractionDigits:2})}</td></tr>
            </tbody>
          </table>
          <div style="margin-top:16px;padding:14px;background:#ecfeff;border:1px solid #0891b2;border-radius:8px;text-align:right;font-size:14px;font-weight:bold;">PROJECT ${stage.toUpperCase()} TOTAL: ₱${projectTotal.toLocaleString(undefined,{minimumFractionDigits:2})}</div>
          <p style="margin-top:20px;font-size:9px;color:#64748b;">Test document generated in PAYMENT_PROVIDER=mock mode. This is not a tax invoice, official receipt, escrow confirmation, or proof of movement of real funds.</p>
        </div>`;

      await (html2pdf() as any).set({
        margin: 10,
        filename: `AZPHUR TEST Project ${stage} ${q.id?.split('-')[0].toUpperCase()}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: { scale: 2 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      }).from(element).save();
    } catch (err) {
      console.error('Project receipt generation error:', err);
      alert('PROJECT RECEIPT GENERATION FAILED');
    }
  };

  const handleSendMessage = async (e: React.FormEvent, leadId: string) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    try {
      const payload = {
        lead_id: leadId,
        sender_type: 'customer',
        target_entity: chatTargetType,
        message: chatInput.trim()
      };

      const response = await fetch('/api/v1/solar-chat', {
        method: 'POST',
     headers: {
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${session?.access_token}`
},
        body: JSON.stringify(payload)
      });

      const data = await response.json();
      if (response.ok && data.success) {
        setChatMessages(prev => [...prev, data.message]);
        setChatInput('');
      } else {
        alert("CHAT_SEND_ERROR");
      }
    } catch (err) {
      alert("CHAT_NETWORK_ERROR");
    }
  };

  const loadChatHistory = async (leadId: string, target: 'provider' | 'installer') => {
    setActiveChatQuoteId(leadId);
    setChatTargetType(target);
    try {
      const response = await fetch(`/api/v1/solar-chat?lead_id=${leadId}&target=${target}`);
      const data = await response.json();
      if (response.ok && data.success) {
        setChatMessages(data.messages || []);
      }
    } catch (err) {
      setChatMessages([]);
    }
  };

const handleDownloadPDF = async (q: any, type: 'provider' | 'installer', cleanNameOrMilestone?: string, milestone?: 'initial' | 'final') => {
    if (typeof window === 'undefined') return;

    const isProv = type === 'provider';
    const assignedEntity = isProv ? q.assigned_provider : q.assigned_installer;
    const isAssigned = Boolean(assignedEntity);

    // ==========================================
    // PARTE 1: DOWNLOAD DELLA PROPOSTA DEL PARTNER (NON ANCORA ASSEGNATO)
    // ==========================================
    if (!isAssigned) {
      try {
        const html2pdfModule = await import('html2pdf.js');
        const html2pdf = html2pdfModule.default || html2pdfModule;

        const cleanName = cleanNameOrMilestone || (isProv ? q.partner_accepted_by : q.installer_accepted_by) || '';
        const normalizedEntityName = String(Array.isArray(cleanName) ? cleanName[0] : cleanName).toLowerCase().replace(/[\s_-]/g, '').trim();

        const { data: authData } = await supabase.auth.getSession();
        if (!authData.session) throw new Error('Please sign in to download your proposal.');
        const params = new URLSearchParams({ action: 'get_proposal', lead_id: q.id, entity_type: type, entity_name: parseEntityName(cleanName) });
        const response = await fetch('/api/v1/solar-leads?' + params.toString(), {
          headers: { Authorization: 'Bearer ' + authData.session.access_token }, cache: 'no-store'
        });
        const result = await response.json();
        if (!response.ok || !result.proposal) throw new Error(result.error || 'Unable to load this proposal.');
        const partnerData = result.proposal;
        const partnerEmail = result.partner_email || 'N/A';
        let pdfData: any = {};
        try {
          pdfData = typeof q.quote_pdf_data === 'string' ? JSON.parse(q.quote_pdf_data) : (q.quote_pdf_data || {});
        } catch (e) {
          pdfData = {};
        }

        const customerName = q.customer_name || q.full_name || pdfData.full_name || q.quote_details?.full_name || 'Valued Customer';
        const projectAddress = q.address || pdfData.address || pdfData.installation_address || q.quote_details?.address || 'N/A';

        const panelModel = partnerData?.panel_model || 'N/A';
        const inverterBattery = partnerData?.inverter_battery || 'N/A';
        const basePrice = Number(partnerData?.base_price || 0);
        const recommendedPrice = Number(partnerData?.recommended_price || 0);

        const installPeriod = partnerData?.install_period || 'N/A';
        const workmanshipTerms = partnerData?.workmanship_terms || 'Standard Terms & Structural Warranty';
        const laborCost = Number(partnerData?.labor_cost || 0);

        const element = document.createElement('div');
        element.innerHTML = `
          <div style="padding: 35px; font-family: Arial, sans-serif; color: #1d1d1f; max-width: 700px; margin: auto; background: #ffffff;">
            <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid ${isProv ? '#0891b2' : '#166534'}; padding-bottom: 20px; margin-bottom: 20px;">
              <div>
                <h1 style="margin: 0; font-size: 22px; color: ${isProv ? '#0891b2' : '#166534'}; letter-spacing: 2px; font-weight: 900;">AZPHUR</h1>
                <p style="margin: 4px 0 0; font-size: 11px; font-weight: 800; color: #475569; font-style: italic;">Shaping Sustainable Possibilities</p>
              </div>
              <div style="text-align: right; font-size: 10px; color: #64748b;">
                <p style="margin: 2px 0;"><strong>PARTNER PROPOSAL // ${type.toUpperCase()}</strong></p>
                <p style="margin: 2px 0;"><strong>ENTITY:</strong> ${normalizedEntityName || 'Partner'}</p>
                <p style="margin: 2px 0;"><strong>DATE:</strong> ${new Date().toLocaleDateString()}</p>
              </div>
            </div>

            <div style="background: ${isProv ? '#f0f9fa' : '#f0fdf4'}; padding: 15px; border-radius: 8px; margin-bottom: 20px; font-size: 11px; line-height: 1.6;">
              <p style="margin: 0;"><strong>CUSTOMER NAME:</strong> ${customerName}</p>
              <p style="margin: 0;"><strong>PROJECT ADDRESS:</strong> ${projectAddress}</p>
              <p style="margin: 0;"><strong>VERIFIED ${type.toUpperCase()}:</strong> ${normalizedEntityName} (${partnerEmail})</p>
              <hr style="border: none; border-top: 1px solid #cbd5e1; margin: 10px 0;" />

              ${isProv ? `
                <p style="margin: 0;"><strong>PANEL MODEL:</strong> ${panelModel}</p>
                <p style="margin: 0;"><strong>INVERTER / BATTERY:</strong> ${inverterBattery}</p>
                <p style="margin: 0;"><strong>BASE PRICE:</strong> ₱${basePrice.toLocaleString(undefined, {minimumFractionDigits: 2})}</p>
                <p style="margin: 0;"><strong>RECOMMENDED PRICE:</strong> ₱${recommendedPrice.toLocaleString(undefined, {minimumFractionDigits: 2})}</p>
              ` : `
                <p style="margin: 0;"><strong>INSTALLATION PERIOD:</strong> ${installPeriod}</p>
                <p style="margin: 0;"><strong>WORKMANSHIP TERMS:</strong> ${workmanshipTerms}</p>
                <p style="margin: 0;"><strong>LABOR COST:</strong> ₱${laborCost.toLocaleString(undefined, {minimumFractionDigits: 2})}</p>
              `}

              ${proposalPresentationHTML(partnerData, isProv)}
              <p style="margin: 8px 0 0 0; font-weight: bold; color: ${isProv ? '#0891b2' : '#166534'};">STATUS: Official Claimed Proposal</p>
            </div>

            <div style="font-size: 9px; color: #475569; line-height: 1.5; border-top: 1px solid #cbd5e1; padding-top: 15px;">
              <p style="margin: 0 0 5px 0;"><strong>AZPHUR Network:</strong> This document represents an active custom quotation generated by the verified partner.</p>
              <p style="margin: 0; text-align: center; color: #86868b; font-style: italic;">AZPHUR Distributed Network System — Shaping Sustainable Possibilities.</p>
            </div>
          </div>
        `;

        const opt = {
          margin: 10,
          filename: `AZPHUR Proposal ${type} ${String(normalizedEntityName || 'Partner').replace(/\s+/g, '')}.pdf`,
          image: { type: 'jpeg' as const, quality: 0.98 },
          html2canvas: { scale: 2 },
          jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
        };

        await (html2pdf() as any).set(opt).from(element).save();
        return;
      } catch (err: unknown) {
        // CORRETTO CAST DI 'err'
        const errorMsg = err instanceof Error ? err.message : String(err);
        console.error("PDF generation error:", err);
        alert("PDF GENERATION FAILED: " + errorMsg);
        return;
      }
    }

    // ==========================================
    // PARTE 2: RICEVUTA ESCROW (GIA' ASSEGNATO E PAGATO)
    // ==========================================
    const targetMilestone = (cleanNameOrMilestone === 'initial' || cleanNameOrMilestone === 'final') ? cleanNameOrMilestone : (milestone || 'initial');
    const isInitial = targetMilestone === 'initial';
    
    const isPaid = isProv 
      ? (isInitial ? Boolean(q.provider_paid) : Boolean(q.provider_balance_paid))
      : (isInitial ? Boolean(q.installer_paid) : Boolean(q.installer_balance_paid));

    if (!isPaid) {
      alert("RECEIPT_LOCKED: Payment for this milestone has not been completed yet.");
      return;
    }

    try {
      const html2pdfModule = await import('html2pdf.js');
      const html2pdf = html2pdfModule.default || html2pdfModule;

      const entityName = parseEntityName(assignedEntity);
      let partnerEmail = isProv ? q.provider_email : q.installer_email;
      if (!partnerEmail || partnerEmail.includes('partner@azphur.com') || partnerEmail.includes('installer@azphur.com')) {
        partnerEmail = await fetchWhitelistEmailForPartner(entityName, type);
      }
      
      // Recupero corretto e sicuro degli importi dalle colonne reali della tabella leads
      const initialAmt = isProv 
        ? Number(q.provider_downpayment ?? q.deposit_amount ?? 0) 
        : Number(q.installer_downpayment ?? 0);

      const finalAmt = isProv 
        ? Number(q.provider_balance ?? q.final_deal ?? q.deal_value ?? 0) 
        : Number(q.installer_balance ?? 0);

      const totalDealAmt = initialAmt + finalAmt;

      const initialStatusText = (isProv ? q.provider_paid : q.installer_paid) ? 'PAID & SETTLED' : 'PENDING (UNPAID)';
      const finalStatusText = (isProv ? q.provider_balance_paid : q.installer_balance_paid) ? 'PAID & SETTLED' : 'PENDING (UNPAID)';

      const element = document.createElement('div');
      element.innerHTML = `
        <div style="padding: 35px; font-family: Arial, sans-serif; color: #1d1d1f; max-width: 700px; margin: auto; background: #ffffff;">
          <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid ${isProv ? '#0891b2' : '#166534'}; padding-bottom: 20px; margin-bottom: 20px;">
            <div>
              <h1 style="margin: 0; font-size: 22px; color: ${isProv ? '#0891b2' : '#166534'}; letter-spacing: 2px; font-weight: 900;">AZPHUR</h1>
              <p style="margin: 4px 0 0; font-size: 11px; font-weight: 800; color: #475569; font-style: italic;">Shaping Sustainable Possibilities</p>
            </div>
            <div style="text-align: right; font-size: 10px; color: #64748b;">
              <p style="margin: 2px 0;"><strong>ESCROW RECEIPT // ${type.toUpperCase()} (${targetMilestone.toUpperCase()})</strong></p>
              <p style="margin: 2px 0;"><strong>TX ID:</strong> ${q.id?.split('-')[0].toUpperCase()}_${targetMilestone.toUpperCase()}</p>
              <p style="margin: 2px 0;"><strong>DATE:</strong> ${new Date().toLocaleDateString()}</p>
            </div>
          </div>

          <div style="background: ${isProv ? '#f0f9fa' : '#f0fdf4'}; padding: 15px; border-radius: 8px; margin-bottom: 20px; font-size: 11px; line-height: 1.6;">
            <p style="margin: 0;"><strong>CUSTOMER NAME:</strong> ${q.customer_name || 'Valued Customer'}</p>
            <p style="margin: 0;"><strong>CUSTOMER EMAIL:</strong> ${q.customer_email || 'N/A'}</p>
            <p style="margin: 0;"><strong>PROJECT ADDRESS:</strong> ${q.address || 'N/A'}</p>
            <p style="margin: 0;"><strong>ASSIGNED ${type.toUpperCase()}:</strong> ${entityName} (${partnerEmail})</p>
            <p style="margin: 6px 0 0 0; font-size: 12px; font-weight: bold; color: ${isProv ? '#0891b2' : '#166534'};"><strong>AGREED TOTAL CONTRACT VALUE:</strong> ₱${totalDealAmt.toLocaleString(undefined, {minimumFractionDigits: 2})}</p>
          </div>

          <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 11px;">
            <thead>
              <tr style="background: ${isProv ? '#0891b2' : '#166534'}; color: #ffffff; text-align: left;">
                <th style="padding: 10px;">ESCROW MILESTONE STAGE</th>
                <th style="padding: 10px; text-align: right;">AMOUNT (PHP)</th>
                <th style="padding: 10px; text-align: center;">STATUS</th>
              </tr>
            </thead>
            <tbody>
              <tr style="border-bottom: 1px solid #e2e8f0; background: #fafafa;">
                <td style="padding: 10px; font-weight: bold;">Initial Downpayment / Milestone</td>
                <td style="padding: 10px; text-align: right; font-family: monospace;">₱${initialAmt.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                <td style="padding: 10px; text-align: center; font-weight: bold; color: ${(isProv ? q.provider_paid : q.installer_paid) ? '#166534' : '#b45309'};">${initialStatusText}</td>
              </tr>
              <tr style="border-bottom: 1px solid #e2e8f0; background: #fafafa;">
                <td style="padding: 10px; font-weight: bold;">Final Completion Milestone / Balance</td>
                <td style="padding: 10px; text-align: right; font-family: monospace;">₱${finalAmt.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                <td style="padding: 10px; text-align: center; font-weight: bold; color: ${(isProv ? q.provider_balance_paid : q.installer_balance_paid) ? '#166534' : '#b45309'};">${finalStatusText}</td>
              </tr>
            </tbody>
          </table>

          <div style="font-size: 9px; color: #475569; line-height: 1.5; border-top: 1px solid #cbd5e1; padding-top: 15px;">
            <p style="margin: 0 0 5px 0;"><strong>AZPHUR Service Policy:</strong> All transactions are protected by AZPHUR neutral escrow infrastructure.</p>
            <p style="margin: 0; text-align: center; color: #86868b; font-style: italic;">AZPHUR Distributed Network System — Shaping Sustainable Possibilities.</p>
          </div>
        </div>
      `;

      const opt = {
        margin: 10,
        filename: `AZPHUR Paid Receipt ${type} ${targetMilestone} ${q.id?.split('-')[0].toUpperCase()}.pdf`,
        image: { type: 'jpeg' as const, quality: 0.98 },
        html2canvas: { scale: 2 },
        jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
      };

      await (html2pdf() as any).set(opt).from(element).save();
    } catch (err: unknown) {
      console.error("Receipt generation error:", err);
      alert("PDF GENERATION FAILED");
    }
  };
  
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    // NUOVO: validazione foto obbligatorie prima di procedere
    if (!mdpPhotos || mdpPhotos.length === 0) {
      alert("PHOTOS_REQUIRED: Please upload at least one photo of the MDP (Main Distribution Panel) before submitting.");
      return;
    }
    if (!housePhotos || housePhotos.length === 0) {
      alert("PHOTOS_REQUIRED: Please upload at least one photo of the Client House (Overview) before submitting.");
      return;
    }
    if (!meterPhotos || meterPhotos.length === 0) {
      alert("PHOTOS_REQUIRED: Please upload at least one photo of the Electric Meter before submitting.");
      return;
    }
    if (!inverterPhotos || inverterPhotos.length === 0) {
      alert("PHOTOS_REQUIRED: Please upload at least one photo of the Inverter Placement Area before submitting.");
      return;
    }

    setLoadingForm(true);
    const submittedEmail = emailForm.toLowerCase().trim();

    try {
     // Funzione di utilità corretta per convertire FileList in un array di stringhe Base64
      const convertFilesToBase64 = async (files: FileList | null): Promise<string[]> => {
        if (!files || files.length === 0) return [];
        const promises: Promise<string>[] = [];
        for (let i = 0; i < files.length; i++) {
          const file = files[i];
          promises.push(
            new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.readAsDataURL(file);
              reader.onload = () => resolve(reader.result as string);
              reader.onerror = error => reject(error);
            })
          );
        }
        return Promise.all(promises);
      };

      // Convertiamo le foto dei 4 campi
      const mdpBase64List = await convertFilesToBase64(mdpPhotos);
      const houseBase64List = await convertFilesToBase64(housePhotos);
      const meterBase64List = await convertFilesToBase64(meterPhotos);
      const inverterBase64List = await convertFilesToBase64(inverterPhotos);

      let pdfBase64 = null;
      if (typeof window !== 'undefined') {
        try {
          const html2pdfModule = await import('html2pdf.js');
          const html2pdf = html2pdfModule.default || html2pdfModule;

          const pdfElement = document.createElement('div');
          pdfElement.innerHTML = `
            <div style="padding: 40px; font-family: Arial, sans-serif; color: #1d1d1f; max-width: 700px; margin: auto; background: #ffffff;">
              <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #0891b2; padding-bottom: 20px; margin-bottom: 25px;">
                <div>
                  <h1 style="margin: 0; font-size: 24px; color: #0891b2; letter-spacing: 2px; font-weight: 900;">AZPHUR</h1>
                  <p style="margin: 4px 0 0; font-size: 11px; font-weight: 800; color: #475569; font-style: italic;">Shaping Sustainable Possibilities</p>
                </div>
                <div style="text-align: right; font-size: 10px; color: #64748b;">
                  <p style="margin: 2px 0;"><strong>SOLAR QUOTATION BROADCAST</strong></p>
                  <p style="margin: 2px 0;"><strong>DATE:</strong> ${new Date().toLocaleDateString()}</p>
                </div>
              </div>

              <div style="background: #f0f9fa; padding: 20px; border-radius: 10px; margin-bottom: 20px; font-size: 12px; line-height: 1.8;">
                <p style="margin: 0;"><strong>FULL NAME / ENTITY:</strong> ${fullName}</p>
                <p style="margin: 0;"><strong>CORPORATE EMAIL:</strong> ${submittedEmail}</p>
                <p style="margin: 0;"><strong>MOBILE PHONE:</strong> ${phone}</p>
                <p style="margin: 0;"><strong>INSTALLATION ADDRESS:</strong> ${address}</p>
                <p style="margin: 0;"><strong>MONTHLY UTILITY BILL:</strong> ₱${Number(monthlyBill || 0).toLocaleString()}</p>
                <p style="margin: 0;"><strong>ROOF STRUCTURE:</strong> ${roofType || 'Flat'}</p>
                <p style="margin: 0;"><strong>ENERGY OBJECTIVE:</strong> ${objective || 'N/A'}</p>
                <p style="margin: 0;"><strong>PROJECT DESCRIPTION:</strong> ${projectDescription || 'N/A'}</p>
                <p style="margin: 0; margin-top: 10px;"><strong>SITE SURVEY ATTACHMENTS:</strong> MDP (${mdpBase64List.length}), House (${houseBase64List.length}), Meter (${meterBase64List.length}), Inverter (${inverterBase64List.length})</p>
              </div>

              <div style="font-size: 9px; color: #475569; line-height: 1.5; border-top: 1px solid #cbd5e1; padding-top: 15px;">
                <p style="margin: 0 0 5px 0;"><strong>Notice:</strong> Official broadcasted document across the AZPHUR ecosystem.</p>
                <p style="margin: 0; text-align: center; color: #86868b; font-style: italic;">AZPHUR Distributed Network System — Shaping Sustainable Possibilities.</p>
              </div>
            </div>
          `;

          document.body.appendChild(pdfElement);

          const opt = {
            margin: 10,
            filename: `AZPHUR Solar Broadcast ${fullName.replace(/\s+/g, ' ')}.pdf`,
            image: { type: 'jpeg' as const, quality: 0.98 },
            html2canvas: { scale: 2, useCORS: true },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' }
          };

          await (html2pdf() as any).set(opt).from(pdfElement).save();
          pdfBase64 = await (html2pdf() as any).set(opt).from(pdfElement).outputPdf('datauristring');

          document.body.removeChild(pdfElement);
        } catch (pdfErr) {
          console.error("PDF Generation error:", pdfErr);
        }
      }

      // Invio dei dati completi inclusi i file convertiti in Base64
      const response = await fetch('/api/v1/solar-leads', {
        method: 'POST',
     headers: {
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${session?.access_token}`
},
        body: JSON.stringify({
          customer_name: fullName,
          customer_email: submittedEmail,
          customer_phone: phone,
          monthly_bill: monthlyBill,
          roof_type: roofType || 'Flat',
          objective: objective || 'N/A',
          project_description: projectDescription || 'N/A',
          address: address,
          user_id: session?.user?.id || null,
          quote_pdf_data: pdfBase64,
          // Invio delle foto al backend
          site_photos: {
            mdp: mdpBase64List,
            house: houseBase64List,
            meter: meterBase64List,
            inverter: inverterBase64List
          },
          quote_details: {
            full_name: fullName,
            email: submittedEmail,
            phone: phone,
            monthly_bill: monthlyBill,
            roof_type: roofType || 'Flat',
            energy_objective: objective || 'N/A',
            project_description: projectDescription || 'N/A',
            address: address
          }
        }),
      });

      const data = await response.json();
      if (response.ok && data.success) {
        setSuccessForm(true);

        // NUOVO: notifica solo se il cliente NON è loggato / non ha un account
        if (!session) {
          alert("NOTICE: It looks like you're not signed in or don't have an account yet. Create one to track this request and view all your quotes in one place.");
        }

        // Reset pulito di TUTTI i campi del form (inclusi i file state)
        setFullName('');
        setEmailForm('');
        setPhone('');
        setMonthlyBill('');
        setObjective('');
        setRoofType('Flat');
        setProjectDescription('');
        setAddress('');
        setMdpPhotos(null);
        setHousePhotos(null);
        setMeterPhotos(null);
        setInverterPhotos(null);
        setIsSubmitUnlocked(false);
        
        setIsAuthorizedCustomer(true);
        if (session?.user?.email) {
          await verifyMarketplaceAccess(session.user.email);
        }
      } else {
        alert("BROADCAST_FAILED: " + (data.error || "Network error"));
      }
    } catch (err) {
      alert("SYSTEM_ERROR_LEAD_SUBMIT");
    } finally {
      setLoadingForm(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoadingAuth(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: authEmail.toLowerCase().trim(),
        password: authPassword
      });

      if (error) {
        alert("ACCESS_DENIED: " + error.message);
      } else if (data.session?.user?.email) {
        setShowLogin(false);
        setAuthEmail('');
        setAuthPassword('');
        await verifyMarketplaceAccess(data.session.user.email);
      }
    } catch (err) {
      alert("AUTH_CRASH");
    } finally {
      setLoadingAuth(false);
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setMyQuotations([]);
    setIsAuthorizedCustomer(false);
  };

  // --- Solo presentazione: effetti allo scroll. Nessuna logica di business, nessuno stato. ---
  useEffect(() => {
    const html = document.documentElement;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduce || typeof IntersectionObserver === 'undefined') return;
    html.classList.add('az-fx');
    return () => {
      html.classList.remove('az-fx');
      html.style.removeProperty('--az-scroll');
      html.style.removeProperty('--az-nav');
    };
  }, []);

  useEffect(() => {
    const html = document.documentElement;
    if (!mounted || !html.classList.contains('az-fx')) return;
    let cleanup = () => {};
    try {
      const selectors = [
        '.quote-request-steps > div', '.login-header', '.quote-form-section-title', '.quote-request-form .input-group',
        '.az-quote-card', '.az-partner-box', '.deal-room-panel', '.az-pay-stage'
      ];
      const seen = new WeakSet<Element>();
      const io = new IntersectionObserver((entries) => {
        let i = 0;
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const el = entry.target as HTMLElement;
          el.style.setProperty('--d', `${Math.min(i, 5) * 80}ms`);
          el.classList.add('is-in');
          io.unobserve(el);
          i += 1;
        });
      }, { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
      const observeAll = () => {
        document.querySelectorAll(selectors.join(',')).forEach((el) => {
          if (seen.has(el)) return;
          seen.add(el);
          io.observe(el);
        });
      };

      let raf = 0;
      const update = () => {
        raf = 0;
        const max = html.scrollHeight - window.innerHeight;
        html.style.setProperty('--az-scroll', (max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0).toFixed(4));
        html.style.setProperty('--az-nav', Math.min(1, window.scrollY / 160).toFixed(3));
        const form = document.querySelector<HTMLElement>('.quote-request-form');
        if (form) {
          const r = form.getBoundingClientRect();
          form.style.setProperty('--form-p', Math.min(1, Math.max(0, (window.innerHeight * 0.65 - r.top) / Math.max(1, r.height))).toFixed(4));
        }
      };
      const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };

      observeAll();
      update();
      window.addEventListener('scroll', onScroll, { passive: true });
      window.addEventListener('resize', onScroll);
      const root = document.querySelector('.quote-screen');
      const mo = new MutationObserver(() => { observeAll(); onScroll(); });
      if (root) mo.observe(root, { childList: true, subtree: true });

      // rete di sicurezza: se per qualsiasi motivo un elemento visibile resta nascosto, lo mostra.
      const safety = window.setTimeout(() => {
        document.querySelectorAll<HTMLElement>(selectors.join(',')).forEach((el) => {
          const r = el.getBoundingClientRect();
          if (!el.classList.contains('is-in') && r.top < window.innerHeight && r.bottom > 0) el.classList.add('is-in');
        });
      }, 2500);

      cleanup = () => {
        window.clearTimeout(safety);
        if (raf) cancelAnimationFrame(raf);
        window.removeEventListener('scroll', onScroll);
        window.removeEventListener('resize', onScroll);
        io.disconnect();
        mo.disconnect();
        document.querySelectorAll('.is-in').forEach((el) => el.classList.remove('is-in'));
      };
    } catch (err) {
      html.classList.remove('az-fx');
    }
    return () => cleanup();
  }, [mounted]);

  if (!mounted) return null;
  return (
    <div className="az-premium-canvas quote-screen">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@500;700;800&display=swap');

        /* Corporate pass: navy / cyan / panna. Solo stile e movimento, nessuna modifica ai flussi. */
        html, body {
          background-color: #f7f2e8 !important;
          background-image: linear-gradient(rgba(10, 31, 61, .045) 1px, transparent 1px), linear-gradient(90deg, rgba(10, 31, 61, .045) 1px, transparent 1px) !important;
          background-size: 56px 56px !important;
          margin: 0; padding: 0; min-width: 320px;
          font-family: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif;
          box-sizing: border-box; width: 100%; overflow-x: hidden; overflow-x: clip;
        }
        .quote-screen {
          --navy: #0a1f3d; --navy-2: #12305a; --cyan: #06b6d4; --cyan-d: #0891b2; --cyan-soft: #e1f4f7; --cyan-mid: #bfe9f0;
          --cream: #f7f2e8; --cream-2: #fbf8f1; --line: rgba(10, 31, 61, .14); --line-soft: rgba(10, 31, 61, .08); --text: #3b4a63;
          --display: "Plus Jakarta Sans", "Inter", sans-serif;
          position: relative; z-index: 1; background: transparent; min-height: 100vh; color: var(--navy);
          display: flex; flex-direction: column; width: 100%; box-sizing: border-box; overflow-x: hidden; overflow-x: clip;
        }
        .quote-screen ::selection { background: var(--cyan); color: var(--navy); }
        .quote-screen h2, .quote-screen h3, .quote-screen h4 { font-family: var(--display); }

        /* barra di avanzamento + aloni che seguono lo scroll */
        .quote-screen::before { content: ""; position: fixed; top: 0; left: 0; right: 0; height: 3px; z-index: 2001; pointer-events: none; transform-origin: 0 50%; transform: scaleX(var(--az-scroll, 0)); background: linear-gradient(90deg, var(--navy-2), var(--cyan)); box-shadow: 0 0 12px rgba(6, 182, 212, .7); }
        .quote-screen::after { content: ""; position: fixed; right: -16vw; bottom: -18vw; width: 52vw; height: 52vw; border-radius: 50%; z-index: 0; pointer-events: none; background: radial-gradient(closest-side, rgba(18, 48, 90, .20), transparent 72%); transform: translateY(calc(var(--az-scroll, 0) * 14vh)); }
        .quote-screen .glow-sphere { position: fixed; top: 6%; left: 50%; width: 90vw; height: 50vw; transform: translate(-50%, calc(var(--az-scroll, 0) * -16vh)); background: radial-gradient(closest-side, rgba(6, 182, 212, .20), rgba(6, 182, 212, .06) 55%, transparent 74%); z-index: 0; pointer-events: none; }

        /* ---------- NAV ---------- */
        .quote-screen .nav-minimal-lux {
          display: flex; justify-content: space-between; align-items: center;
          padding: 14px max(20px, calc((100% - 1400px) / 2 + 24px)) !important;
          max-width: none; width: 100%; margin: 0; position: sticky; top: 0; z-index: 50; box-sizing: border-box; gap: 15px;
          background: rgba(251, 248, 241, .8); backdrop-filter: blur(16px) saturate(1.3); -webkit-backdrop-filter: blur(16px) saturate(1.3);
          border-bottom: 1px solid var(--line); box-shadow: 0 14px 34px rgba(10, 31, 61, calc(var(--az-nav, 0) * .12));
          animation: azDrop .8s cubic-bezier(.2, .9, .3, 1) backwards;
        }
        .quote-screen .logo-group { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }
        .quote-screen .logo-group img { transition: transform .35s cubic-bezier(.2, 1.4, .4, 1); }
        .quote-screen .logo-group img:hover { transform: scale(1.07) rotate(-3deg); }
        .quote-screen .status-orb { width: 8px; height: 8px; background: var(--cyan); border-radius: 50%; margin-left: 6px; flex-shrink: 0; animation: azPing 2s ease-out infinite; }
        .quote-screen .op-status-tag { font-family: "JetBrains Mono", monospace; color: var(--navy); background: var(--cyan-soft); border: 1px solid rgba(8, 145, 178, .3); padding: 3px 9px; border-radius: 999px; margin-left: 6px; font-weight: 800; letter-spacing: .6px; white-space: nowrap; }
        .quote-screen .system-status { font-size: 8px; color: var(--cyan-d); margin-left: 4px; font-family: "JetBrains Mono", monospace; font-weight: 800; letter-spacing: .7px; }
        .quote-screen .nav-items { display: flex; align-items: center; gap: 10px; }
        .quote-screen .btn-cyan-outline { background: transparent; border: 1px solid rgba(10, 31, 61, .28); color: var(--navy); padding: 8px 16px; border-radius: 100px; cursor: pointer; font-weight: 800; font-size: 10px; letter-spacing: 1px; white-space: nowrap; transition: transform .2s ease, box-shadow .2s ease, background .2s ease, border-color .2s ease, color .2s ease; }
        .quote-screen .btn-cyan-outline:hover { background: var(--cyan-soft); border-color: var(--cyan); transform: translateY(-2px); box-shadow: 0 10px 22px rgba(6, 182, 212, .22); }
        .quote-screen .nav-items > .btn-cyan-outline { background: var(--navy); border-color: var(--navy); color: #fff; }
        .quote-screen .nav-items > .btn-cyan-outline:hover { background: var(--cyan); border-color: var(--cyan); color: var(--navy); }
        .quote-screen .btn-logout { padding: 5px 10px; }
        .quote-screen .btn-logout:hover { background: var(--navy); border-color: var(--navy); color: #fff; box-shadow: none; }
        .quote-screen .exit-btn-lux { min-height: 38px; display: inline-flex; align-items: center; justify-content: center; background: transparent; border: 1px solid rgba(10, 31, 61, .28); color: var(--navy); padding: 9px 18px; border-radius: 100px; font-size: 11px; font-weight: 800; letter-spacing: .4px; text-decoration: none; text-transform: uppercase; transition: background .2s ease, transform .2s ease, box-shadow .2s ease, border-color .2s ease; }
        .quote-screen .exit-btn-lux:hover { background: var(--cyan-soft); border-color: var(--cyan); transform: translateX(-3px); box-shadow: 0 10px 22px rgba(6, 182, 212, .2); }
        .quote-screen .user-badge-zone { display: flex; align-items: center; gap: 8px; background: rgba(255, 255, 255, .8); border: 1px solid var(--line); padding: 4px 10px; border-radius: 50px; flex-wrap: wrap; justify-content: center; }
        .quote-screen .user-email-tag { font-size: 10px; font-weight: 700; color: var(--navy-2); font-family: "JetBrains Mono", monospace; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

        /* ---------- STATO CARICAMENTO QUOTE ---------- */
        .quote-screen .quotes-status { display: flex; align-items: center; justify-content: center; gap: 10px; width: fit-content; margin: 14px auto 4px; padding: 9px 18px; background: #fff; border: 1px solid rgba(8, 145, 178, .35); border-radius: 100px; color: var(--cyan-d); font-size: 11px; font-weight: 800; letter-spacing: .4px; text-transform: uppercase; box-shadow: 0 10px 24px rgba(10, 31, 61, .08); position: relative; z-index: 10; animation: azRise .5s cubic-bezier(.2, .8, .2, 1) backwards; }
        .quote-screen .quotes-status.is-done { color: var(--navy); }
        .quote-screen .qs-spinner { width: 16px; height: 16px; border: 2.5px solid rgba(8, 145, 178, .2); border-top-color: var(--cyan-d); border-radius: 50%; animation: azSpin .8s linear infinite; flex-shrink: 0; }
        .quote-screen .qs-check { width: 18px; height: 18px; flex-shrink: 0; }
        .quote-screen .qs-check circle { fill: var(--cyan-d); }
        .quote-screen .qs-check path { fill: none; stroke: #fff; stroke-width: 2.4; stroke-linecap: round; stroke-linejoin: round; stroke-dasharray: 20; stroke-dashoffset: 20; animation: azDraw .35s ease-out .05s forwards; }

        /* ---------- CARD / BOX ---------- */
        .quote-screen .center-content { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 20px 16px; z-index: 1; width: 100%; box-sizing: border-box; gap: 24px; }
        .quote-screen .login-box-premium {
          position: relative; background: radial-gradient(520px 260px at 100% 0%, rgba(6, 182, 212, .14), transparent 70%), linear-gradient(135deg, var(--cream-2) 0%, #fff 100%);
          padding: 30px; border-radius: 26px; border: 1px solid var(--line); width: 100%; max-width: 460px; text-align: left; box-shadow: 0 24px 60px rgba(10, 31, 61, .10); box-sizing: border-box;
        }
        .quote-screen .login-box-premium::before { content: ""; position: absolute; left: 26px; right: 26px; top: 0; height: 3px; border-radius: 0 0 3px 3px; background: linear-gradient(90deg, transparent, var(--cyan), transparent); background-size: 200% 100%; animation: azScan 5s ease-in-out infinite; pointer-events: none; }
        .quote-screen .dashboard-box { max-width: 960px !important; width: 100%; }
        .quote-screen .form-inflow-box { max-width: 900px !important; animation: azRise .9s cubic-bezier(.2, .8, .2, 1) backwards; }
        .quote-screen .phase-label { display: flex; align-items: center; gap: 8px; font: 800 9px "JetBrains Mono", monospace; color: var(--cyan-d); letter-spacing: 1.6px; margin-bottom: 12px; }
        .quote-screen .phase-label::before { content: ""; width: 18px; height: 2px; border-radius: 2px; background: var(--cyan); flex: 0 0 auto; }
        .quote-screen .text-cyan { display: inline; color: var(--navy) !important; font-family: var(--display); font-size: 24px; font-weight: 800; letter-spacing: -.8px; margin: 0; background: linear-gradient(transparent 64%, rgba(6, 182, 212, .32) 64% 92%, transparent 92%) no-repeat; background-size: 0% 100%; animation: azSweep 1s .45s cubic-bezier(.6, 0, .2, 1) forwards; }
        .quote-screen .login-desc { font-size: 12px; color: var(--text); margin: 8px 0 20px; line-height: 1.55; font-weight: 500; }

        /* ---------- INPUT ---------- */
        .quote-screen .input-group { padding: 12px; border: 1px solid var(--line-soft); border-radius: 14px; background: rgba(255, 255, 255, .72); transition: border-color .25s ease, box-shadow .25s ease, background .25s ease; }
        .quote-screen .input-group + .input-group { margin-top: 10px !important; }
        .quote-screen .input-group:hover { border-color: rgba(6, 182, 212, .35); }
        .quote-screen .input-group:focus-within { border-color: rgba(6, 182, 212, .6); background: #fff; box-shadow: 0 12px 28px rgba(8, 145, 178, .12); }
        .quote-screen .input-group label { font-size: 9px; color: var(--cyan-d); font-weight: 900; letter-spacing: 1.5px; display: block; margin-bottom: 6px; transition: color .2s ease; }
        .quote-screen .input-group:focus-within > label { color: var(--navy); }
        .quote-screen .input-group input, .quote-screen .select-lux, .quote-screen .input-group textarea { width: 100%; padding: 12px; background: rgba(255, 255, 255, .92); border: 1px solid rgba(8, 145, 178, .3); border-radius: 10px; color: var(--navy); font-size: 12px; font-weight: 600; box-sizing: border-box; transition: border-color .2s ease, box-shadow .2s ease; }
        .quote-screen .input-group textarea { border: 1px solid rgba(8, 145, 178, .3) !important; border-radius: 10px !important; padding: 12px !important; font-family: inherit; }
        .quote-screen .input-group input:focus, .quote-screen .select-lux:focus, .quote-screen .input-group textarea:focus { outline: none; border-color: var(--cyan-d) !important; box-shadow: 0 0 0 4px rgba(6, 182, 212, .16); }
        .quote-screen .select-lux { appearance: none; background-image: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'><path fill='%230891b2' d='M0 0l5 5 5-5z'/></svg>"); background-repeat: no-repeat; background-position: right 12px center; }

        /* ---------- BOTTONI ---------- */
        .quote-screen .login-btn-premium { position: relative; overflow: hidden; background: var(--navy); color: #fff; padding: 14px; border-radius: 12px; font-weight: 900; border: none; cursor: pointer; font-size: 10px; letter-spacing: 1px; text-transform: uppercase; width: 100%; margin-top: 15px; box-sizing: border-box; min-height: 44px; box-shadow: 0 10px 22px rgba(10, 31, 61, .22); transition: transform .18s ease, box-shadow .18s ease, background .18s ease, opacity .18s ease; }
        .quote-screen .login-btn-premium:hover:not(:disabled) { background: var(--navy-2); transform: translateY(-2px); box-shadow: 0 16px 30px rgba(6, 182, 212, .28); }
        .quote-screen .login-btn-premium::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(100deg, transparent 30%, rgba(255, 255, 255, .28) 50%, transparent 70%); transform: translateX(-120%); }
        .quote-screen .login-btn-premium:hover:not(:disabled)::after { transform: translateX(120%); transition: transform .8s ease; }
        .quote-screen .login-btn-premium[aria-busy="true"]::after { transform: none; transition: none; background: repeating-linear-gradient(110deg, transparent 0 18px, rgba(255, 255, 255, .18) 18px 36px); background-size: 72px 100%; animation: azStripe 1s linear infinite; }
        .quote-screen .quote-request-form .login-btn-premium:not(:disabled) { animation: azGlow 2.8s ease-in-out infinite; }
        .quote-screen button { touch-action: manipulation; -webkit-tap-highlight-color: transparent; }
        .quote-screen button:not(:disabled):active { transform: translateY(1px) scale(.99); }
        .quote-screen button:disabled { cursor: wait !important; opacity: .72; }
        .quote-screen button:focus-visible, .quote-screen a:focus-visible { outline: 3px solid rgba(6, 182, 212, .45); outline-offset: 2px; }

        /* ---------- STATUS / VUOTI ---------- */
        .quote-screen .mono { font-family: "JetBrains Mono", monospace; font-size: 11px; }
        .quote-screen .status-tag { font-size: 8px; padding: 5px 10px; border-radius: 999px; font-weight: 900; text-transform: uppercase; letter-spacing: .45px; display: inline-block; }
        .quote-screen .status-tag::before { content: ""; display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin-right: 6px; vertical-align: 1px; }
        .quote-screen .status-tag.closed { background: var(--cyan-soft); color: #0b6e83; border: 1px solid rgba(8, 145, 178, .3); }
        .quote-screen .status-tag.closed::before { background: var(--cyan-d); }
        .quote-screen .status-tag.pending_provider_acceptance { background: #f8efd6; color: #6b4e16; border: 1px solid rgba(107, 78, 22, .22); }
        .quote-screen .status-tag.pending_provider_acceptance::before { background: #c58a1b; animation: azBlink 1.4s ease-in-out infinite; }
        .quote-screen .no-records { padding: 20px; text-align: center; font-weight: 700; color: #64748b; background: #fff; border-radius: 16px; border: 1px solid var(--line-soft); }
        .quote-screen .system-ops-label { font-size: 9px; font-weight: 900; color: var(--cyan-d); letter-spacing: 2px; text-align: center; margin: 15px 0; animation: azBlink 1.4s ease-in-out infinite; }
        .quote-screen .quotes-table-wrapper { width: 100%; overflow-x: auto; margin-top: 15px; padding: 6px 4px 10px; border: none; background: transparent; }

        /* ---------- CARD RICHIESTA ---------- */
        .quote-screen .az-quote-card { position: relative; background: #fff !important; border: 1px solid var(--line) !important; border-radius: 22px !important; box-shadow: 0 16px 40px rgba(10, 31, 61, .08); transition: transform .25s cubic-bezier(.2, 1.1, .3, 1), box-shadow .25s ease, border-color .25s ease; }
        .quote-screen .az-quote-card:hover { transform: translateY(-3px); box-shadow: 0 26px 56px rgba(10, 31, 61, .13); border-color: rgba(6, 182, 212, .45) !important; }
        .quote-screen .az-partner-box { background: linear-gradient(180deg, #fff, var(--cream-2)) !important; border-radius: 16px !important; transition: transform .22s ease, box-shadow .22s ease; }
        .quote-screen .az-partner-box--provider { border: 1px solid rgba(6, 182, 212, .5) !important; }
        .quote-screen .az-partner-box--installer { border: 1px solid rgba(18, 48, 90, .38) !important; }
        .quote-screen .az-partner-box:hover { transform: translateY(-2px); box-shadow: 0 14px 30px rgba(10, 31, 61, .10); }
        .quote-screen .az-candidate { border-radius: 12px !important; transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease; }
        .quote-screen .az-candidate:hover { transform: translateX(3px); box-shadow: 0 10px 22px rgba(10, 31, 61, .10); border-color: var(--cyan) !important; }
        .quote-screen .az-candidate button { transition: transform .15s ease, box-shadow .15s ease, filter .15s ease; }
        .quote-screen .az-candidate button:hover { transform: translateY(-1px); box-shadow: 0 8px 16px rgba(10, 31, 61, .18); filter: brightness(1.08); }
        .quote-screen .az-proposal-btn { border-radius: 8px !important; transition: transform .15s ease, box-shadow .15s ease, background .15s ease; }
        .quote-screen .az-proposal-btn:hover { transform: translateY(-1px); box-shadow: 0 8px 16px rgba(10, 31, 61, .12); }
        .quote-screen .az-assigned-card { background: linear-gradient(135deg, #fff, var(--cyan-soft)) !important; border-radius: 12px !important; box-shadow: 0 8px 20px rgba(6, 182, 212, .14); animation: azPopIn .6s cubic-bezier(.2, 1.2, .3, 1) backwards; }
        .quote-screen .az-awaiting { border: 1px dashed rgba(8, 145, 178, .45) !important; border-radius: 12px !important; animation: azBreathe 2.8s ease-in-out infinite; }

        /* ---------- DEAL ROOM ---------- */
        .quote-screen .deal-room-panel { position: relative; background: linear-gradient(180deg, #f2fbfd 0%, #fff 38%) !important; border: 1px solid rgba(6, 182, 212, .5) !important; border-radius: 20px !important; box-shadow: 0 18px 40px rgba(8, 145, 178, .10); }
        .quote-screen .deal-room-intro { margin: 5px 0 0; max-width: 560px; color: #60758a; font-size: 10px; line-height: 1.45; }
        .quote-screen .deal-room-timeline { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; padding: 14px 13px; margin: 0 0 18px; border: 1px solid var(--line); border-radius: 14px; background: #fff; }
        .quote-screen .deal-room-step { position: relative; min-width: 0; color: #8b9baa; font-size: 9px; font-weight: 800; text-align: center; line-height: 1.3; }
        .quote-screen .deal-room-step b { position: relative; z-index: 1; display: grid; place-items: center; width: 22px; height: 22px; margin: 0 auto 5px; border-radius: 50%; background: #edf2f3; color: #78909c; font-size: 9px; transition: background .3s ease, color .3s ease; }
        .quote-screen .deal-room-step:not(:first-child)::before { content: ""; position: absolute; top: 10px; left: calc(-50% + 3px); width: calc(100% - 14px); height: 2px; border-radius: 2px; background: #dce7ea; }
        .quote-screen .deal-room-step.is-complete::before, .quote-screen .deal-room-step.is-active::before { background: linear-gradient(90deg, var(--cyan-d), var(--cyan)); transform-origin: left; animation: azLineGrow .8s .2s ease-out backwards; }
        .quote-screen .deal-room-step.is-complete, .quote-screen .deal-room-step.is-active { color: var(--navy-2); }
        .quote-screen .deal-room-step.is-complete b { background: var(--navy); color: #67e8f9; }
        .quote-screen .deal-room-step.is-active b { background: var(--cyan-soft); color: var(--navy); animation: azRing 2s ease-out infinite; }
        .quote-screen .az-chat-box { border: 1px solid var(--line) !important; border-radius: 16px !important; box-shadow: 0 12px 28px rgba(10, 31, 61, .08); animation: azRise .45s cubic-bezier(.2, .8, .2, 1) backwards; }
        .quote-screen .az-chat-box > div > div > span { animation: azMsgIn .35s ease-out backwards; }

        /* ---------- PAGAMENTI ---------- */
        .quote-screen .az-pay-flow { background: #fff !important; border: 1px solid rgba(6, 182, 212, .5) !important; border-radius: 18px !important; box-shadow: 0 14px 32px rgba(10, 31, 61, .08); }
        .quote-screen .az-test-banner { background-image: repeating-linear-gradient(-45deg, rgba(107, 78, 22, .07) 0 8px, transparent 8px 16px) !important; border: 1px dashed rgba(107, 78, 22, .35); }
        .quote-screen .az-pay-stage { background: linear-gradient(180deg, #fff, var(--cream-2)) !important; border-radius: 14px !important; transition: transform .22s ease, box-shadow .22s ease; }
        .quote-screen .az-pay-stage--down { border: 1px solid rgba(6, 182, 212, .5) !important; }
        .quote-screen .az-pay-stage--final { border: 1px solid rgba(18, 48, 90, .4) !important; }
        .quote-screen .az-pay-stage:hover { transform: translateY(-3px); box-shadow: 0 16px 32px rgba(10, 31, 61, .10); }

        /* ---------- FORM RICHIESTA ---------- */
        .quote-screen .quote-request-steps { display: grid; grid-template-columns: repeat(3, 1fr); gap: 9px; padding: 14px 0 20px; margin-bottom: 18px; border-bottom: 1px solid var(--line-soft); }
        .quote-screen .quote-request-steps div { display: flex; align-items: flex-start; gap: 10px; color: var(--text); font-size: 10.5px; font-weight: 700; line-height: 1.35; }
        .quote-screen .quote-request-steps b, .quote-screen .quote-form-section-title > span { display: grid; flex: 0 0 auto; place-items: center; width: 24px; height: 24px; border-radius: 50%; background: var(--navy); color: #67e8f9; font: 800 10px "JetBrains Mono", monospace; }
        .quote-screen .quote-request-form { position: relative; display: flex; flex-direction: column; gap: 10px; }
        .quote-screen .quote-request-form::before { content: ""; position: absolute; left: -18px; top: 6px; bottom: 6px; width: 2px; border-radius: 2px; background: rgba(10, 31, 61, .08); }
        .quote-screen .quote-request-form::after { content: ""; position: absolute; left: -18px; top: 6px; width: 2px; border-radius: 2px; height: calc((100% - 12px) * var(--form-p, 0)); background: linear-gradient(180deg, var(--cyan-d), var(--cyan)); box-shadow: 0 0 10px rgba(6, 182, 212, .6); }
        .quote-screen .quote-form-section-title { display: flex; align-items: center; gap: 10px; padding: 10px 0 2px; margin-top: 7px; }
        .quote-screen .quote-form-section-title strong { display: block; color: var(--navy); font-size: 12px; font-family: var(--display); }
        .quote-screen .quote-form-section-title small { display: block; margin-top: 2px; color: #64748b; font-size: 10px; line-height: 1.35; }
        .quote-screen .quote-photo-section { margin-top: 26px !important; padding-top: 20px !important; }
        .quote-screen .quote-request-form .input-group { margin-top: 0 !important; }
        .quote-screen .az-file-btn { background: var(--cyan-soft) !important; border: 1px solid rgba(8, 145, 178, .35) !important; border-radius: 100px !important; color: var(--navy) !important; transition: transform .2s ease, background .2s ease, box-shadow .2s ease; }
        .quote-screen .az-file-btn::before { content: "↑"; margin-right: 6px; font-weight: 900; color: var(--cyan-d); }
        .quote-screen .az-file-btn:hover { background: var(--cyan-mid) !important; transform: translateY(-2px); box-shadow: 0 8px 18px rgba(6, 182, 212, .22); }
        .quote-screen .quote-photo-section img { border-radius: 10px !important; border: 2px solid #fff !important; box-shadow: 0 6px 14px rgba(10, 31, 61, .18); transition: transform .25s cubic-bezier(.2, 1.4, .4, 1); animation: azThumb .45s cubic-bezier(.2, 1.4, .4, 1) backwards; }
        .quote-screen .quote-photo-section img:hover { transform: scale(1.12) rotate(-2deg); }
        .quote-screen .quote-photo-section button[type="button"] { transition: transform .15s ease; }
        .quote-screen .quote-photo-section button[type="button"]:hover { transform: scale(1.15); }
        .quote-screen .az-review-btn { background: transparent !important; color: var(--navy) !important; border: 1.5px dashed rgba(8, 145, 178, .65) !important; transition: background .2s ease, border-color .2s ease, transform .2s ease; }
        .quote-screen .az-review-btn::after { content: " →"; display: inline-block; transition: transform .2s ease; }
        .quote-screen .az-review-btn:hover { background: var(--cyan-soft) !important; border-style: solid !important; transform: translateY(-2px); }
        .quote-screen .az-review-btn:hover::after { transform: translateX(5px); }
        .quote-screen .az-ready-note { animation: azRise .4s ease-out backwards; }
        .quote-screen .success-panel { text-align: center; padding: 10px 0; font-weight: 600; }
        .quote-screen .success-panel .phase-label { justify-content: center; }
        .quote-screen .success-panel::before { content: ""; display: block; width: 68px; height: 68px; margin: 4px auto 16px; background: url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'><circle cx='32' cy='32' r='30' fill='%23e1f4f7' stroke='%230891b2' stroke-width='2'/><path d='M19 33l9 9 17-19' fill='none' stroke='%230a1f3d' stroke-width='4' stroke-linecap='round' stroke-linejoin='round'/></svg>") center / contain no-repeat; filter: drop-shadow(0 10px 18px rgba(6, 182, 212, .35)); animation: azPop .7s cubic-bezier(.2, 1.5, .4, 1) backwards; }
        .quote-screen .success-tag { color: var(--cyan-d) !important; }
        .quote-screen .fade-in { animation: azFade .4s cubic-bezier(.2, .8, .2, 1); }

        /* ---------- REVEAL ALLO SCROLL (attivo solo se html.az-fx) ---------- */
        html.az-fx .quote-screen .quote-request-steps > div:not(.is-in),
        html.az-fx .quote-screen .login-header:not(.is-in),
        html.az-fx .quote-screen .quote-form-section-title:not(.is-in),
        html.az-fx .quote-screen .quote-request-form .input-group:not(.is-in),
        html.az-fx .quote-screen .az-quote-card:not(.is-in),
        html.az-fx .quote-screen .az-partner-box:not(.is-in),
        html.az-fx .quote-screen .deal-room-panel:not(.is-in),
        html.az-fx .quote-screen .az-pay-stage:not(.is-in) { opacity: 0; }
        html.az-fx .quote-screen .quote-request-steps > div.is-in,
        html.az-fx .quote-screen .login-header.is-in,
        html.az-fx .quote-screen .quote-form-section-title.is-in,
        html.az-fx .quote-screen .quote-request-form .input-group.is-in { animation: azRise .85s cubic-bezier(.2, .8, .2, 1) var(--d, 0ms) backwards; }
        html.az-fx .quote-screen .az-quote-card.is-in,
        html.az-fx .quote-screen .az-partner-box.is-in,
        html.az-fx .quote-screen .deal-room-panel.is-in,
        html.az-fx .quote-screen .az-pay-stage.is-in { animation: azFocus .9s cubic-bezier(.2, .8, .2, 1) var(--d, 0ms) backwards; }
        html.az-fx .quote-screen .quote-request-steps > div.is-in b, html.az-fx .quote-screen .quote-form-section-title.is-in > span { animation: azPop .6s .2s cubic-bezier(.2, 1.6, .4, 1) backwards; }

        @keyframes azDrop { from { opacity: 0; transform: translateY(-18px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes azRise { from { opacity: 0; translate: 0 34px; } to { opacity: 1; translate: 0 0; } }
        @keyframes azFocus { from { opacity: 0; scale: .965; filter: blur(8px); } to { opacity: 1; scale: 1; filter: blur(0); } }
        @keyframes azFade { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes azPopIn { from { opacity: 0; transform: scale(.94); } to { opacity: 1; transform: scale(1); } }
        @keyframes azPop { from { opacity: 0; transform: scale(.4); } 60% { transform: scale(1.12); } to { opacity: 1; transform: scale(1); } }
        @keyframes azThumb { from { opacity: 0; scale: .5; } to { opacity: 1; scale: 1; } }
        @keyframes azMsgIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes azPing { 0% { box-shadow: 0 0 0 0 rgba(6, 182, 212, .6); } 100% { box-shadow: 0 0 0 10px rgba(6, 182, 212, 0); } }
        @keyframes azRing { 0% { box-shadow: 0 0 0 0 rgba(14, 159, 183, .45); } 100% { box-shadow: 0 0 0 9px rgba(14, 159, 183, 0); } }
        @keyframes azScan { 0% { background-position: 100% 0; } 100% { background-position: -100% 0; } }
        @keyframes azSweep { to { background-size: 100% 100%; } }
        @keyframes azLineGrow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        @keyframes azSpin { to { transform: rotate(360deg); } }
        @keyframes azDraw { to { stroke-dashoffset: 0; } }
        @keyframes azBlink { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
        @keyframes azBreathe { 0%, 100% { opacity: 1; } 50% { opacity: .7; } }
        @keyframes azStripe { to { background-position: 72px 0; } }
        @keyframes azGlow { 0%, 100% { box-shadow: 0 10px 22px rgba(10, 31, 61, .22); } 50% { box-shadow: 0 12px 30px rgba(6, 182, 212, .4); } }

        /* ---------- RESPONSIVE ---------- */
        @media (max-width: 768px) {
          .quote-screen .nav-minimal-lux { padding: 12px 15px !important; flex-direction: column; gap: 12px; align-items: stretch !important; position: relative; }
          .quote-screen .logo-group { justify-content: space-between; width: 100%; flex-wrap: wrap; }
          .quote-screen .nav-items { justify-content: flex-end; width: 100%; gap: 8px; }
          .quote-screen .center-content { padding: 15px 10px !important; width: 100% !important; box-sizing: border-box; }
          .quote-screen .login-box-premium { padding: 20px 15px !important; width: 100% !important; box-sizing: border-box; }
          .quote-screen .system-status { display: none; }
          .quote-screen .nav-items > .exit-btn-lux { min-height: 36px; }
          .quote-screen .quote-request-form::before, .quote-screen .quote-request-form::after { display: none; }
        }
        @media (max-width: 640px) {
          .quote-screen .login-box-premium { padding: 20px 14px; }
          .quote-screen .input-group { padding: 10px; }
          .quote-screen input, .quote-screen select, .quote-screen textarea { font-size: 16px !important; }
          .quote-screen .login-btn-premium { min-height: 46px; }
          .quote-screen .quote-request-steps { grid-template-columns: 1fr; gap: 8px; }
          .quote-screen .deal-room-timeline { grid-template-columns: repeat(3, 1fr); }
          .quote-screen .deal-room-step::before { display: none !important; }
        }
        @media (prefers-reduced-motion: reduce) {
          .quote-screen *, .quote-screen *::before, .quote-screen *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
        }
      `}</style>

      <div className="glow-sphere"></div>

      <nav className="nav-minimal-lux" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', boxSizing: 'border-box', flexWrap: 'wrap', gap: '10px' }}>
        <div className="logo-group" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <img src="/logo-azphur.avif" alt="AZPHUR Logo" style={{ height: '32px', cursor: 'pointer' }} onClick={() => router.push('/')} />
          <div className="status-orb"></div>
          <span className="op-status-tag" style={{ fontSize: '10px' }}>SHAPING SUSTAINABLE POSSIBILITIES</span>
          <span className="system-status">SECURE ACCESS</span>
        </div>
        
        <div className="nav-items" style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {session ? (
            <div className="user-badge-zone" style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <span className="user-email-tag" style={{ wordBreak: 'break-all', maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis' }}>{session.user.email}</span>
              <button onClick={handleLogout} className="btn-cyan-outline btn-logout">DISCONNECT</button>
            </div>
          ) : (
            <button onClick={() => setShowLogin(!showLogin)} className="btn-cyan-outline">
              {showLogin ? "CLOSE LOGIN" : "ACCESS PORTAL"}
            </button>
          )}
          <Link href="/" className="exit-btn-lux" aria-label="Back to AZPHUR main page">← BACK</Link>
        </div>
      </nav>
{session && (loadingQuotes || isAuthorizedCustomer) && (
  <div className={`quotes-status ${loadingQuotes ? 'is-loading' : 'is-done'}`} role="status" aria-live="polite">
    {loadingQuotes
      ? <span className="qs-spinner" aria-hidden="true" />
      : <svg className="qs-check" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" /><path d="M7 12.5l3.2 3.2L17 8.8" /></svg>}
    <span>{loadingQuotes ? 'Loading quotes…' : 'Quotes loaded'}</span>
  </div>
)}

      <div className="center-content" style={{ width: '100%', maxWidth: '1400px', margin: '0 auto', padding: '20px', boxSizing: 'border-box', flex: 1 }}>
        {showLogin && !session && (
          <div className="login-box-premium fade-in" style={{ width: '100%', maxWidth: '480px', margin: '0 auto', boxSizing: 'border-box' }}>
            <span className="phase-label">SECURE_CLIENT_LOGIN</span>
            <h3 className="text-cyan">Marketplace Terminal</h3>
            <p className="login-desc">Sign in to review proposals once accepted by real verified providers and installers, manage escrow, and chat securely.</p>
            <form onSubmit={handleLogin} className="login-form">
              <div className="input-group">
                <label>CLIENT_EMAIL</label>
                <input type="email" required placeholder="name@domain.com" value={authEmail} onChange={e => setAuthEmail(e.target.value)} />
              </div>
              <div className="input-group" style={{ marginTop: '15px' }}>
                <label>SECURITY_PASSWORD</label>
                <input type="password" required placeholder="•••••••" value={authPassword} onChange={e => setAuthPassword(e.target.value)} />
              </div>
              <button type="submit" disabled={loadingAuth} className="login-btn-premium">
                {loadingAuth ? 'AUTHENTICATING...' : 'ACCESS MY DASHBOARD'}
              </button>
            </form>
          </div>
        )}

        {session && (
          <div className="login-box-premium dashboard-box fade-in" style={{ width: '100%', maxWidth: '1200px', margin: '0 auto', boxSizing: 'border-box' }}>
            <span className="phase-label" style={{ wordBreak: 'break-word' }}>AZPHUR ECOSYSTEM // SECURE ESCROW & LOGISTICS HUB</span>
            <h2 className="text-cyan" style={{ fontSize: 'clamp(18px, 4vw, 24px)' }}>Your Active Requests & Partner Proposals</h2>
            
            {!isAuthorizedCustomer ? (
              <div className="no-records" style={{ borderColor: '#ef4444', color: '#ef4444', marginTop: '15px' }}>
                ACCESS_DENIED: No quotation requests found linked to your authenticated email.
              </div>
            ) : loadingQuotes ? (
              <div className="system-ops-label">FETCHING REQUEST STATUS...</div>
            ) : myQuotations.length === 0 ? (
              <div className="no-records">No active broadcast found. Submit a new requirement below to broadcast to the platform.</div>
            ) : (
              <>
                <p className="login-desc">
                  Requests remain in stand-by status until a verified partner or installer formally accepts them from their dedicated operations panel.
                </p>
                <div className="quotes-table-wrapper" style={{ width: '100%', overflowX: 'auto', boxSizing: 'border-box' }}>
                  {myQuotations.map(q => {
                    const partnerAcceptedList = Array.isArray(q.partner_accepted_by) ? q.partner_accepted_by : (q.partner_accepted_by ? [q.partner_accepted_by] : []);
                    const installerAcceptedList = Array.isArray(q.installer_accepted_by) ? q.installer_accepted_by : (q.installer_accepted_by ? [q.installer_accepted_by] : []);

                    const hasProviderCandidate = partnerAcceptedList.length > 0;
                    const hasInstallerCandidate = installerAcceptedList.length > 0;

                    const assignedProv = q.assigned_provider;
                    const assignedInst = q.assigned_installer;

                    const cleanAssignedProvName = parseEntityName(assignedProv);
                    const cleanAssignedInstName = parseEntityName(assignedInst);
                    
                    const providerEmail = q.provider_email || 'partner@azphur.com';
                    const installerEmail = q.installer_email || 'installer@azphur.com';

                    const providerFinalQuoteReady = Boolean(
                      q.assigned_provider &&
                      q.provider_downpayment_pct !== null && q.provider_downpayment_pct !== undefined &&
                      q.provider_downpayment !== null && q.provider_downpayment !== undefined &&
                      q.provider_balance !== null && q.provider_balance !== undefined
                    );
                    const installerFinalQuoteReady = Boolean(
                      q.assigned_installer &&
                      q.installer_downpayment_pct !== null && q.installer_downpayment_pct !== undefined &&
                      q.installer_downpayment !== null && q.installer_downpayment !== undefined &&
                      q.installer_balance !== null && q.installer_balance !== undefined
                    );
                    const bothFinalQuotesReady = providerFinalQuoteReady && installerFinalQuoteReady;

                    // Customer payment values come only from the FINAL quote entered after selection.
                    // Earlier proposal prices are never treated as project-payment values.
                    const provInitialAmt = providerFinalQuoteReady && q.provider_downpayment !== null && q.provider_downpayment !== undefined ? Number(q.provider_downpayment) : 0;
                    const provFinalAmt = providerFinalQuoteReady && q.provider_balance !== null && q.provider_balance !== undefined ? Number(q.provider_balance) : 0;

                    const instInitialAmt = installerFinalQuoteReady && q.installer_downpayment !== null && q.installer_downpayment !== undefined ? Number(q.installer_downpayment) : 0;
                    const instFinalAmt = installerFinalQuoteReady && q.installer_balance !== null && q.installer_balance !== undefined ? Number(q.installer_balance) : 0;

                    const providerInitialTax = calculatePayableAmount(provInitialAmt, Boolean(q.provider_vat_registered), Number(q.provider_vat_rate) || 0, Boolean(q.provider_prices_include_tax));
                    const providerFinalTax = calculatePayableAmount(provFinalAmt, Boolean(q.provider_vat_registered), Number(q.provider_vat_rate) || 0, Boolean(q.provider_prices_include_tax));
                    const installerInitialTax = calculatePayableAmount(instInitialAmt, Boolean(q.installer_vat_registered), Number(q.installer_vat_rate) || 0, Boolean(q.installer_prices_include_tax));
                    const installerFinalTax = calculatePayableAmount(instFinalAmt, Boolean(q.installer_vat_registered), Number(q.installer_vat_rate) || 0, Boolean(q.installer_prices_include_tax));

                    const projectDownpaymentTotal = providerInitialTax.total + installerInitialTax.total;
                    const projectFinalTotal = providerFinalTax.total + installerFinalTax.total;
                    const projectTotal = projectDownpaymentTotal + projectFinalTotal;
                    const projectDownpaymentPaid = Boolean(q.provider_paid && q.installer_paid);
                    const projectFinalPaid = Boolean(q.provider_balance_paid && q.installer_balance_paid);
                    const projectFinalUnlocked = Boolean(q.provider_balance_unlocked && q.installer_balance_unlocked);

                    

                    return (
                      <div key={q.id} className="az-quote-card" style={{ background: '#fff', padding: 'clamp(12px, 3vw, 20px)', borderRadius: '14px', border: '2px solid #0a1f3d', marginBottom: '20px', boxSizing: 'border-box', width: '100%' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid #e2e8f0', paddingBottom: '12px', marginBottom: '15px', flexWrap: 'wrap', gap: '12px' }}>
                          <div style={{ flex: 1, minWidth: '220px', wordBreak: 'break-word' }}>
                            <span className="mono" style={{ fontSize: '10px', color: '#0891b2', fontWeight: 900 }}>TX_ID: {q.id?.split('-')[0].toUpperCase()}</span>
                            <h4 style={{ margin: '4px 0 0', fontSize: '15px', color: '#0a1f3d' }}>{q.roof_type || 'Solar'} Request</h4>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                              Address: <strong>{q.address || 'N/A'}</strong> | Bill: <strong>₱{q.monthly_bill || '0'}</strong>
                            </div>
                          </div>
                          <div>
                            <span className={`status-tag ${assignedProv && assignedInst ? 'closed' : 'pending_provider_acceptance'}`} style={{ whiteSpace: 'nowrap', display: 'inline-block' }}>
                              STATUS: {assignedProv && assignedInst ? 'CONTRACT ACTIVE & ASSIGNED (2/2)' : 'PENDING 2/2 SELECTION'}
                            </span>
                          </div>
                        </div>

                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '15px', marginBottom: '20px', width: '100%', boxSizing: 'border-box' }}>
                          
                          <div className="az-partner-box az-partner-box--provider" style={{ background: '#f8fafc', padding: '15px', borderRadius: '10px', border: '1px solid #22d3ee', boxSizing: 'border-box', overflow: 'hidden' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '5px' }}>
                              <span style={{ fontSize: '10px', fontWeight: 900, color: '#0891b2', letterSpacing: '1px' }}>1. HARDWARE PROVIDER</span>
                              <span style={{ fontSize: '9px', fontWeight: 800, background: assignedProv ? '#dcfce7' : '#f8efd6', color: assignedProv ? '#166534' : '#6b4e16', padding: '2px 6px', borderRadius: '4px' }}>
                                {assignedProv ? 'ASSIGNED' : 'PENDING SELECTION'}
                              </span>
                            </div>
                            {assignedProv ? (
                              <div className="az-assigned-card" style={{ background: '#fff', padding: '12px', borderRadius: '8px', border: '2px solid #0891b2', wordBreak: 'break-word' }}>
                                <div style={{ fontWeight: 800, fontSize: '12px', color: '#0a1f3d' }}>{cleanAssignedProvName}</div>
                                <div style={{ fontSize: '10px', color: '#0891b2', fontWeight: 700, marginTop: '2px', wordBreak: 'break-all' }}>Email: {providerEmail}</div>
                                <div style={{ fontSize: '10px', color: '#166534', fontWeight: 900, marginTop: '6px' }}>✓ Officially Assigned by You</div>
                              </div>
                            ) : !hasProviderCandidate ? (
                              <div className="az-awaiting" style={{ background: '#fff', padding: '15px', borderRadius: '8px', border: '1px dashed #cbd5e1', textAlign: 'center' }}>
                                <div style={{ fontSize: '10px', color: '#6b4e16', fontWeight: 700 }}>⏳ Awaiting availability from hardware providers...</div>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <div style={{ fontSize: '10px', fontWeight: 800, color: '#0e7490' }}>Available Providers who accepted:</div>
                                {
                                  Array.from(
                                    new Map(
                                      partnerAcceptedList
                                        .flatMap((item: string) => typeof item === 'string' ? item.split(',') : [item])
                                        .map((provName: string) => {
                                          const clean = parseEntityName(provName);
                                          return [clean, provName];
                                        })
                                    ).values()
                                  ).map((provName: any, idx: number) => {
                                    const cleanName = parseEntityName(provName);
                                    if (!cleanName || cleanName.trim() === '') return null;
                                    return (
                                      <div key={idx} className="az-candidate" style={{ background: '#fff', padding: '10px', borderRadius: '8px', border: '1px solid #bae6fd', display: 'flex', flexDirection: 'column', gap: '8px', boxSizing: 'border-box' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                                          <div style={{ wordBreak: 'break-word', flex: 1, minWidth: '120px' }}>
                                            <div style={{ fontWeight: 800, fontSize: '11px' }}>{cleanName}</div>
                                          </div>
                                          <button 
                                            onClick={async () => {
                                              try {
                                                const res = await fetch('/api/v1/solar-leads', {
                                                  method: 'PATCH',
                                              headers: {
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${session?.access_token}`
},
                                                  body: JSON.stringify({
                                                    lead_id: q.id,
                                                    action: 'select_partner',
                                                    partner_name: cleanName,
                                                    partner_type: 'provider'
                                                  })
                                                });

                                                const data = await res.json();

                                                if (res.ok && data.success) {
                                                  setMyQuotations(prev => prev.map(item => item.id === q.id ? { ...item, assigned_provider: cleanName, status: 'provider_selected' } : item));
                                                  alert(`Provider "${cleanName}" successfully selected! Notifications dispatched.`); 
                                                } else {
                                                  console.error("API Error:", data.error);
                                                  alert("Error assigning provider: " + (data.error || 'Unknown error'));
                                                }
                                              } catch (err) {
                                                console.error("Network Error:", err);
                                                alert("Error during provider selection.");
                                              }
                                            }}
                                            style={{ background: '#0891b2', color: '#fff', border: 'none', padding: '6px 10px', borderRadius: '6px', fontSize: '9px', fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap' }}
                                          >
                                            SELECT
                                          </button>
                                        </div>
                                        <button 
                                          onClick={() => handleDownloadPDF(q, 'provider', cleanName)}
                                          className="az-proposal-btn" style={{ background: '#e1f4f7', color: '#0e7490', border: '1px solid #0891b2', padding: '6px 8px', borderRadius: '6px', fontSize: '9px', fontWeight: 800, cursor: 'pointer', textAlign: 'center', width: '100%', boxSizing: 'border-box' }}
                                        >
                                          📄 Download Provider Proposal PDF
                                        </button>
                                      </div>
                                    );
                                  })
                                }
                              </div>
                            )}
                          </div>

                          <div className="az-partner-box az-partner-box--installer" style={{ background: '#f8fafc', padding: '15px', borderRadius: '10px', border: '1px solid #12305a', boxSizing: 'border-box', overflow: 'hidden' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '5px' }}>
                              <span style={{ fontSize: '10px', fontWeight: 900, color: '#12305a', letterSpacing: '1px' }}>2. INSTALLATION PARTNER</span>
                              <span style={{ fontSize: '9px', fontWeight: 800, background: assignedInst ? '#dcfce7' : '#f8efd6', color: assignedInst ? '#166534' : '#6b4e16', padding: '2px 6px', borderRadius: '4px' }}>
                                {assignedInst ? 'ASSIGNED' : 'PENDING SELECTION'}
                              </span>
                            </div>
                            {assignedInst ? (
                              <div className="az-assigned-card" style={{ background: '#fff', padding: '12px', borderRadius: '8px', border: '2px solid #0891b2', wordBreak: 'break-word' }}>
                                <div style={{ fontWeight: 800, fontSize: '12px', color: '#0a1f3d' }}>{cleanAssignedInstName}</div>
                                <div style={{ fontSize: '10px', color: '#12305a', fontWeight: 700, marginTop: '2px', wordBreak: 'break-all' }}>Email: {installerEmail}</div>
                                <div style={{ fontSize: '10px', color: '#166534', fontWeight: 900, marginTop: '6px' }}>✓ Officially Assigned by You</div>
                              </div>
                            ) : !hasInstallerCandidate ? (
                              <div className="az-awaiting" style={{ background: '#fff', padding: '15px', borderRadius: '8px', border: '1px dashed #cbd5e1', textAlign: 'center' }}>
                                <div style={{ fontSize: '10px', color: '#6b4e16', fontWeight: 700 }}>⏳ Awaiting availability from installers...</div>
                              </div>
                            ) : (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                                <div style={{ fontSize: '10px', fontWeight: 800, color: '#12305a' }}>Available Installers who accepted:</div>
                                {
                                  Array.from(
                                    new Map(
                                      (installerAcceptedList || [])
                                        .flatMap((item: string) => typeof item === 'string' ? item.split(',') : [item])
                                        .map((instName: string) => {
                                          const clean = parseEntityName(instName);
                                          return [clean, instName];
                                        })
                                    ).values()
                                  ).map((instName: any, idx: number) => {
                                    const cleanName = parseEntityName(instName);
                                    if (!cleanName || cleanName.trim() === '') return null;
                                    return (
                                      <div key={idx} className="az-candidate" style={{ background: '#fff', padding: '10px', borderRadius: '8px', border: '1px solid #c9d6ea', display: 'flex', flexDirection: 'column', gap: '8px', boxSizing: 'border-box' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                                          <div style={{ wordBreak: 'break-word', flex: 1, minWidth: '120px' }}>
                                            <div style={{ fontWeight: 800, fontSize: '11px' }}>{cleanName}</div>
                                          </div>
                                          <button 
                                            onClick={async () => {
                                              try {
                                                const res = await fetch('/api/v1/solar-leads', {
                                                  method: 'PATCH',
                                                headers: {
  'Content-Type': 'application/json',
  'Authorization': `Bearer ${session?.access_token}`
},
                                                  body: JSON.stringify({
                                                    lead_id: q.id,
                                                    action: 'select_partner',
                                                    partner_name: cleanName,
                                                    partner_type: 'installer'
                                                  })
                                                });

                                                const data = await res.json();

                                                if (res.ok && data.success) {
                                                  setMyQuotations(prev => prev.map(item => 
                                                    item.id === q.id 
                                                      ? { ...item, assigned_installer: cleanName, status: 'installer_selected' } 
                                                      : item
                                                  ));
                                                  
                                                  alert(`Installer "${cleanName}" successfully selected! Notifications dispatched.`); 
                                                } else {
                                                  console.error("API Error:", data.error);
                                                  alert("Error assigning installer: " + (data.error || 'Unknown error'));
                                                }
                                              } catch (err) {
                                                console.error("Network Error:", err);
                                                alert("Network or connection error during installer selection.");
                                              }
                                            }}
                                            style={{ background: '#12305a', color: '#fff', border: 'none', padding: '6px 10px', borderRadius: '6px', fontSize: '9px', fontWeight: 900, cursor: 'pointer', whiteSpace: 'nowrap' }}
                                          >
                                            SELECT
                                          </button>
                                        </div>
                                        <button 
                                          onClick={() => handleDownloadPDF(q, 'installer', cleanName)}
                                          className="az-proposal-btn" style={{ background: '#eaf0f8', color: '#12305a', border: '1px solid #12305a', padding: '6px 8px', borderRadius: '6px', fontSize: '9px', fontWeight: 800, cursor: 'pointer', textAlign: 'center', width: '100%', boxSizing: 'border-box' }}
                                        >
                                          📄 Download Installer Proposal PDF
                                        </button>
                                      </div>
                                    );
                                  })
                                }
                              </div>
                            )}
                          </div>
                                 
                        </div>
                      
               {assignedProv && assignedInst && (
                        <div className="deal-room-panel" style={{ background: '#f8fafc', padding: 'clamp(12px, 3vw, 20px)', borderRadius: '14px', border: '2px solid #0891b2', marginTop: '20px', boxSizing: 'border-box', width: '100%' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '15px', flexWrap: 'wrap', gap: '10px' }}>
                            <div style={{ flex: 1, minWidth: '200px' }}>
                              <span style={{ fontSize: '10px', fontWeight: 900, color: '#0891b2', letterSpacing: '1px' }}>AZPHUR DEAL ROOM // PROJECT WORKSPACE</span>
                              <h3 style={{ margin: '2px 0 0', fontSize: '14px', color: '#0a1f3d' }}>Your project is active</h3>
                              <p className="deal-room-intro">Your provider and installer are confirmed. Track updates, funding and payment milestones in one place.</p>
                            </div>
                            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                              <button onClick={() => loadChatHistory(q.id, 'provider')} className="btn-cyan-outline" style={{ padding: '6px 12px', fontSize: '9px', borderColor: '#0891b2', color: '#0891b2', background: '#fff' }}>💬 Chat with Provider</button>
                              <button onClick={() => loadChatHistory(q.id, 'installer')} className="btn-cyan-outline" style={{ padding: '6px 12px', fontSize: '9px', borderColor: '#12305a', color: '#12305a', background: '#fff' }}>💬 Chat with Installer</button>
                            </div>
                          </div>

                          <div className="deal-room-timeline" aria-label="Project progress">
                            <div className="deal-room-step is-complete"><b>1</b><span>Request</span></div>
                            <div className="deal-room-step is-complete"><b>2</b><span>Compare</span></div>
                            <div className="deal-room-step is-complete"><b>3</b><span>Team confirmed</span></div>
                            <div className={`deal-room-step ${projectFinalPaid ? 'is-complete' : projectDownpaymentPaid ? 'is-active' : ''}`}><b>4</b><span>Payment</span></div>
                            <div className={`deal-room-step ${projectFinalPaid ? 'is-active' : ''}`}><b>5</b><span>Completion</span></div>
                          </div>

                          {activeChatQuoteId === q.id && (
                            <div className="az-chat-box" style={{ background: '#ffffff', padding: '15px', borderRadius: '12px', border: '1px solid #cbd5e1', marginBottom: '20px', boxSizing: 'border-box', width: '100%' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                                <span style={{ fontSize: '10px', fontWeight: 800, color: '#0891b2' }}>ACTIVE CHAT WITH {chatTargetType.toUpperCase()}</span>
                                <button onClick={() => setActiveChatQuoteId(null)} style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: '12px', fontWeight: 'bold' }}>✕</button>
                              </div>
                              <div style={{ maxHeight: '180px', overflowY: 'auto', background: '#f8fafc', padding: '10px', borderRadius: '8px', marginBottom: '10px', fontSize: '11px', boxSizing: 'border-box' }}>
                                {chatMessages.length === 0 ? (
                                  <div style={{ color: '#86868b', textAlign: 'center' }}>No messages yet.</div>
                                ) : (
                                  chatMessages.map((m: any, idx: number) => (
                                    <div key={idx} style={{ marginBottom: '6px', textAlign: m.sender_type === 'customer' ? 'right' : 'left', wordBreak: 'break-word' }}>
                                      <span style={{ background: m.sender_type === 'customer' ? '#e0f2fe' : '#e2e8f0', padding: '6px 10px', borderRadius: '8px', display: 'inline-block', maxWidth: '100%', boxSizing: 'border-box' }}>
                                        <strong>{m.sender_name || m.sender_type}:</strong> {m.message}
                                      </span>
                                    </div>
                                  ))
                                )}
                              </div>
                              <form onSubmit={(e) => handleSendMessage(e, q.id)} style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                                <input type="text" placeholder="Type message..." value={chatInput} onChange={e => setChatInput(e.target.value)} style={{ flex: 1, minWidth: '160px', padding: '10px', fontSize: '11px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                                <button type="submit" className="login-btn-premium" style={{ margin: 0, padding: '10px 16px', fontSize: '9px', width: 'auto', whiteSpace: 'nowrap' }}>Send</button>
                              </form>
                            </div>
                          )}

                          <AZPHURFundingOptionsPanel
                            lead={q}
                            session={session}
                            canRequestFinancing={bothFinalQuotesReady && projectTotal > 0}
                            onLeadUpdated={(updatedLead: any) => {
                              setMyQuotations(previous => previous.map(item =>
                                item.id === q.id ? { ...item, ...updatedLead } : item
                              ));
                            }}
                          />

                          {/* AZPHUR CONSOLIDATED PROJECT PAYMENT - MOCK MODE */}
                          <div className="az-pay-flow" style={{ background: '#ffffff', padding: '18px', borderRadius: '14px', border: '2px solid #0891b2', display: 'flex', flexDirection: 'column', gap: '15px', boxSizing: 'border-box', overflow: 'hidden' }}>
                            <div style={{ borderBottom: '1px solid #e2e8f0', paddingBottom: '12px' }}>
                              <span style={{ fontSize: '9px', fontWeight: 900, color: '#0891b2', letterSpacing: '1px' }}>AZPHUR PROJECT PAYMENT FLOW</span>
                              <div className="az-test-banner" style={{ marginTop: '6px', padding: '7px', borderRadius: '7px', background: '#f8efd6', color: '#6b4e16', fontSize: '9px', fontWeight: 900, textAlign: 'center' }}>TEST PAYMENT - NO REAL MONEY</div>
                              <div style={{ marginTop: '10px', fontSize: '13px', fontWeight: 900 }}>Project Total: {bothFinalQuotesReady ? `₱${projectTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : 'PENDING FINAL QUOTES'}</div>
                              <div style={{ marginTop: '4px', fontSize: '10px', color: '#64748b' }}>One customer flow. Internal allocations remain visible and auditable.</div>
                            </div>

                            <div className="az-pay-stage az-pay-stage--down" style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #0891b2' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '10px', fontWeight: 900, color: '#0891b2' }}>1. PROJECT DOWN PAYMENT</span>
                                <span style={{ fontSize: '13px', fontWeight: 900 }}>{bothFinalQuotesReady ? `₱${projectDownpaymentTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : 'PENDING'}</span>
                              </div>
                              <div style={{ marginTop: '9px', fontSize: '10px', lineHeight: 1.7, color: '#475569' }}>
                                <div>Provider allocation: {providerFinalQuoteReady ? `₱${providerInitialTax.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : 'Pending final quote'} {providerFinalQuoteReady ? (q.provider_vat_registered ? `(VAT ${Number(q.provider_vat_rate) || 0}%)` : '(Non-VAT)') : ''}</div>
                                <div>Installer allocation: {installerFinalQuoteReady ? `₱${installerInitialTax.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : 'Pending final quote'} {installerFinalQuoteReady ? (q.installer_vat_registered ? `(VAT ${Number(q.installer_vat_rate) || 0}%)` : '(Non-VAT)') : ''}</div>
                              </div>
                              {projectDownpaymentPaid ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', marginTop: '10px' }}>
                                  <span style={{ background: '#dcfce7', color: '#166534', padding: '7px', borderRadius: '6px', fontSize: '9px', fontWeight: 900, textAlign: 'center' }}>✓ PROJECT DOWN PAYMENT TEST CONFIRMED</span>
                                  <button onClick={() => handleDownloadProjectReceipt(q, 'downpayment')} className="btn-cyan-outline" style={{ padding: '7px', fontSize: '8px', width: '100%' }}>📄 DOWNLOAD CONSOLIDATED TEST RECEIPT</button>
                                </div>
                              ) : q.payment_method === 'financing' ? (
                                <div style={{ marginTop: '10px', background: '#e0f2fe', color: '#0e7490', padding: '8px', borderRadius: '6px', fontSize: '8px', fontWeight: 900, textAlign: 'center' }}>⌛ WAITING FOR THE SELECTED FUNDING PARTNER TO FUND THIS MILESTONE</div>
                              ) : q.payment_method !== 'direct' ? (
                                <div style={{ marginTop: '10px', background: '#f8efd6', color: '#6b4e16', padding: '8px', borderRadius: '6px', fontSize: '8px', fontWeight: 900, textAlign: 'center' }}>🔒 CHOOSE PAY DIRECT OR REQUEST FINANCING ABOVE BEFORE PAYING</div>
                              ) : (
                                <button onClick={() => handleSimulatedProjectPayment(q.id, 'downpayment')} disabled={Boolean(paymentLoading[`${q.id}:downpayment`])} aria-busy={Boolean(paymentLoading[`${q.id}:downpayment`])} className="login-btn-premium" style={{ margin: '10px 0 0', padding: '11px', fontSize: '9px', background: '#0891b2', width: '100%', cursor: paymentLoading[`${q.id}:downpayment`] ? 'wait' : 'pointer' }}>{paymentLoading[`${q.id}:downpayment`] ? 'PROCESSING TEST PAYMENT…' : 'TEST PAY PROJECT DOWN PAYMENT'}</button>
                              )}
                            </div>

                            <div className="az-pay-stage az-pay-stage--final" style={{ background: '#f8fafc', padding: '14px', borderRadius: '10px', border: '1px solid #12305a' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '10px', fontWeight: 900, color: '#12305a' }}>2. PROJECT FINAL BALANCE</span>
                                <span style={{ fontSize: '13px', fontWeight: 900 }}>{bothFinalQuotesReady ? `₱${projectFinalTotal.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : 'PENDING'}</span>
                              </div>
                              <div style={{ marginTop: '9px', fontSize: '10px', lineHeight: 1.7, color: '#475569' }}>
                                <div>Provider allocation: {providerFinalQuoteReady ? `₱${providerFinalTax.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : 'Pending final quote'} {providerFinalQuoteReady ? (q.provider_vat_registered ? `(VAT ${Number(q.provider_vat_rate) || 0}%)` : '(Non-VAT)') : ''}</div>
                                <div>Installer allocation: {installerFinalQuoteReady ? `₱${installerFinalTax.total.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : 'Pending final quote'} {installerFinalQuoteReady ? (q.installer_vat_registered ? `(VAT ${Number(q.installer_vat_rate) || 0}%)` : '(Non-VAT)') : ''}</div>
                              </div>
                              {projectFinalPaid ? (
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', marginTop: '10px' }}>
                                  <span style={{ background: '#dcfce7', color: '#166534', padding: '7px', borderRadius: '6px', fontSize: '9px', fontWeight: 900, textAlign: 'center' }}>✓ PROJECT FINAL PAYMENT TEST CONFIRMED</span>
                                  <button onClick={() => handleDownloadProjectReceipt(q, 'final')} className="btn-cyan-outline" style={{ borderColor: '#12305a', color: '#12305a', padding: '7px', fontSize: '8px', width: '100%' }}>📄 DOWNLOAD CONSOLIDATED TEST RECEIPT</button>
                                </div>
                              ) : q.payment_method === 'financing' ? (
                                <div style={{ marginTop: '10px', background: '#e0f2fe', color: '#0e7490', padding: '8px', borderRadius: '6px', fontSize: '8px', fontWeight: 900, textAlign: 'center' }}>⌛ FINAL BALANCE WILL BE FUNDED BY THE SELECTED FUNDING PARTNER AFTER BOTH PARTNERS RELEASE IT</div>
                              ) : q.payment_method !== 'direct' ? (
                                <div style={{ marginTop: '10px', background: '#f8efd6', color: '#6b4e16', padding: '8px', borderRadius: '6px', fontSize: '8px', fontWeight: 900, textAlign: 'center' }}>🔒 CHOOSE PAY DIRECT OR REQUEST FINANCING ABOVE BEFORE PAYING</div>
                              ) : projectFinalUnlocked && projectDownpaymentPaid ? (
                                <button onClick={() => handleSimulatedProjectPayment(q.id, 'final')} disabled={Boolean(paymentLoading[`${q.id}:final`])} aria-busy={Boolean(paymentLoading[`${q.id}:final`])} className="login-btn-premium" style={{ margin: '10px 0 0', padding: '11px', fontSize: '9px', background: '#12305a', width: '100%', cursor: paymentLoading[`${q.id}:final`] ? 'wait' : 'pointer' }}>{paymentLoading[`${q.id}:final`] ? 'PROCESSING TEST PAYMENT…' : 'TEST PAY PROJECT FINAL BALANCE'}</button>
                              ) : (
                                <div style={{ marginTop: '10px', background: '#f8efd6', color: '#6b4e16', padding: '8px', borderRadius: '6px', fontSize: '8px', fontWeight: 900, textAlign: 'center' }}>🔒 FINAL PAYMENT LOCKED UNTIL BOTH FINAL ALLOCATIONS ARE APPROVED</div>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      <div className="login-box-premium form-inflow-box" style={{ width: '100%', maxWidth: '960px', margin: '0 auto', boxSizing: 'border-box' }}>
        <div className="login-header">
          <span className="phase-label">FREE QUOTE REQUEST // VERIFIED SOLAR NETWORK</span>
          <h2 className="text-cyan">Get free solar quotes</h2>
          <p className="login-desc">Tell us about your project. AZPHUR shares your request with verified providers and installers so you can compare suitable proposals.</p>
        </div>

        <div className="quote-request-steps" aria-label="How the quote process works">
          <div><b>1</b><span>Tell us about your project</span></div>
          <div><b>2</b><span>Receive verified proposals</span></div>
          <div><b>3</b><span>Compare and choose your team</span></div>
        </div>

       {successForm ? (
  <div className="success-panel fade-in">
    <span className="phase-label success-tag">BROADCAST_SUCCESSFUL</span>
    <p>Your request has been successfully transmitted to all active online providers and installers.</p>
    <button 
      onClick={() => {
        setSuccessForm(false);
        // Resetta tutti gli stati delle foto per il nuovo inserimento
        setMdpPhotos(null);
        setHousePhotos(null);
        setMeterPhotos(null);
        setInverterPhotos(null);
        setIsSubmitUnlocked(false);
      }} 
      className="login-btn-premium"
    >
      SUBMIT ANOTHER REQUEST
    </button>
  </div>
        ) : (
          <form onSubmit={handleFormSubmit} className="login-form quote-request-form">
            <div className="quote-form-section-title"><span>01</span><div><strong>Your details</strong><small>So we can keep you updated on your request.</small></div></div>
            <div className="input-group">
              <label>FULL NAME / COMPANY</label>
              <input type="text" placeholder="Full Name or Enterprise Entity" required value={fullName} onChange={e => setFullName(e.target.value)} />
            </div>
            <div className="input-group" style={{ marginTop: '15px' }}>
              <label>EMAIL ADDRESS</label>
              <input type="email" placeholder="example@domain.com" required value={emailForm} onChange={e => setEmailForm(e.target.value)} />
            </div>
            <div className="input-group" style={{ marginTop: '15px' }}>
              <label>MOBILE PHONE</label>
              <input type="tel" placeholder="+63 9XX XXX XXXX" required value={phone} onChange={e => setPhone(e.target.value)} />
            </div>
            
            <div className="quote-form-section-title"><span>02</span><div><strong>Your project</strong><small>Share the essentials for an accurate first review.</small></div></div>
            <div className="input-group" style={{ marginTop: '15px' }}>
              <label>INSTALLATION ADDRESS</label>
              <input type="text" placeholder="Street, City, Province" required value={address} onChange={e => setAddress(e.target.value)} />
            </div>

            <div className="input-group" style={{ marginTop: '15px' }}>
              <label>AVERAGE MONTHLY BILL (PHP)</label>
              <input type="number" placeholder="Average monthly utility expenses" required value={monthlyBill} onChange={e => setMonthlyBill(e.target.value)} />
            </div>

            <div className="input-group" style={{ marginTop: '15px' }}>
              <label>ENERGY OBJECTIVE</label>
              <input type="text" placeholder="e.g. Lower bills, Power backup" required value={objective} onChange={e => setObjective(e.target.value)} />
            </div>

            <div className="input-group" style={{ marginTop: '15px' }}>
              <label>PROJECT DESCRIPTION</label>
              <textarea rows={3} placeholder="Describe your project details or specific requirements..." value={projectDescription} onChange={e => setProjectDescription(e.target.value)} style={{ width: '100%', padding: '10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', fontFamily: 'inherit' }} />
            </div>

            <div className="input-group" style={{ marginTop: '15px' }}>
              <label>ROOF STRUCTURE</label>
              <select value={roofType} onChange={e => setRoofType(e.target.value)} className="select-lux">
                <option value="Flat">Flat Roof</option>
                <option value="Pitched">Pitched Roof</option>
                <option value="Industrial">Industrial Envelope Coverage</option>
              </select>
            </div>

{/* SITE_SURVEY // SITE PHOTOS (MAX 4 EACH) */}
<div className="quote-photo-section" style={{ marginTop: '20px', borderTop: '1px solid #e2e8f0', paddingTop: '15px' }}>
  <div className="quote-form-section-title"><span>03</span><div><strong>Project photos</strong><small>Required photos help verified partners prepare a more accurate proposal.</small></div></div>
  <span className="phase-label" style={{ color: '#0891b2' }}>UPLOAD UP TO 4 PHOTOS PER SECTION</span>
  
  {/* MDP */}
  <div className="input-group" style={{ marginTop: '12px' }}>
    <label>MDP (MAIN DISTRIBUTION PANEL) <span style={{ color: '#ef4444', fontWeight: 900 }}>(REQUIRED)</span></label>
    <p style={{ fontSize: '10px', color: '#64748b', margin: '2px 0 6px 0' }}>Upload clear photos of your main circuit breaker panel to evaluate electrical capacity and safety compliance.</p>
    <input 
      type="file" 
      id="mdp-upload" 
      accept="image/*" 
      multiple 
      onChange={e => {
        if (!e.target.files) return;
        const newFiles = Array.from(e.target.files);
        const existingFiles = mdpPhotos ? Array.from(mdpPhotos) : [];
        const combinedFiles = [...existingFiles, ...newFiles];
        const dataTransfer = new DataTransfer();
        combinedFiles.forEach(file => dataTransfer.items.add(file));
        setMdpPhotos(dataTransfer.files);
      }} 
      style={{ display: 'none' }} 
    />
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
      <label htmlFor="mdp-upload" className="az-file-btn" style={{ display: 'inline-block', padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', color: '#0f172a', cursor: 'pointer' }}>
        Choose Files
      </label>
      <span style={{ fontSize: '11px', color: mdpPhotos && mdpPhotos.length > 0 ? '#0891b2' : '#64748b', fontWeight: 'bold', fontFamily: 'monospace' }}>
        {mdpPhotos && mdpPhotos.length > 0 ? `✓ ${mdpPhotos.length} file(s) selected` : 'No file chosen'}
      </span>
    </div>
    {mdpPhotos && mdpPhotos.length > 0 && (
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
        {Array.from(mdpPhotos).map((file, idx) => {
          const previewUrl = URL.createObjectURL(file);
          return (
            <div key={idx} style={{ position: 'relative', display: 'inline-block' }}>
              <a href={previewUrl} target="_blank" rel="noopener noreferrer" title="Click to view full size">
                <img src={previewUrl} alt="MDP Preview" style={{ width: '50px', height: '50px', objectFit: 'cover', borderRadius: '6px', border: '1px solid #cbd5e1', cursor: 'pointer' }} />
              </a>
              <button 
                type="button"
                onClick={() => {
                  const updatedFiles = Array.from(mdpPhotos).filter((_, i) => i !== idx);
                  const dataTransfer = new DataTransfer();
                  updatedFiles.forEach(f => dataTransfer.items.add(f));
                  setMdpPhotos(updatedFiles.length > 0 ? dataTransfer.files : null);
                }}
                style={{ position: 'absolute', top: '-6px', right: '-6px', background: '#ef4444', color: '#fff', border: 'none', borderRadius: '50%', width: '18px', height: '18px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    )}
  </div>

  {/* HOUSE OVERVIEW */}
  <div className="input-group" style={{ marginTop: '12px' }}>
    <label>CLIENT HOUSE (OVERVIEW) <span style={{ color: '#ef4444', fontWeight: 900 }}>(REQUIRED)</span></label>
    <p style={{ fontSize: '10px', color: '#64748b', margin: '2px 0 6px 0' }}>Provide wide-angle exterior shots of your roof structure and property to assess optimal solar layout orientation.</p>
    <input 
      type="file" 
      id="house-upload" 
      accept="image/*" 
      multiple 
      onChange={e => {
        if (!e.target.files) return;
        const newFiles = Array.from(e.target.files);
        const existingFiles = housePhotos ? Array.from(housePhotos) : [];
        const combinedFiles = [...existingFiles, ...newFiles];
        const dataTransfer = new DataTransfer();
        combinedFiles.forEach(file => dataTransfer.items.add(file));
        setHousePhotos(dataTransfer.files);
      }} 
      style={{ display: 'none' }} 
    />
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
      <label htmlFor="house-upload" className="az-file-btn" style={{ display: 'inline-block', padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', color: '#0f172a', cursor: 'pointer' }}>
        Choose Files
      </label>
      <span style={{ fontSize: '11px', color: housePhotos && housePhotos.length > 0 ? '#0891b2' : '#64748b', fontWeight: 'bold', fontFamily: 'monospace' }}>
        {housePhotos && housePhotos.length > 0 ? `✓ ${housePhotos.length} file(s) selected` : 'No file chosen'}
      </span>
    </div>
    {housePhotos && housePhotos.length > 0 && (
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
        {Array.from(housePhotos).map((file, idx) => {
          const previewUrl = URL.createObjectURL(file);
          return (
            <div key={idx} style={{ position: 'relative', display: 'inline-block' }}>
              <a href={previewUrl} target="_blank" rel="noopener noreferrer" title="Click to view full size">
                <img src={previewUrl} alt="House Preview" style={{ width: '50px', height: '50px', objectFit: 'cover', borderRadius: '6px', border: '1px solid #cbd5e1', cursor: 'pointer' }} />
              </a>
              <button 
                type="button"
                onClick={() => {
                  const updatedFiles = Array.from(housePhotos).filter((_, i) => i !== idx);
                  const dataTransfer = new DataTransfer();
                  updatedFiles.forEach(f => dataTransfer.items.add(f));
                  setHousePhotos(updatedFiles.length > 0 ? dataTransfer.files : null);
                }}
                style={{ position: 'absolute', top: '-6px', right: '-6px', background: '#ef4444', color: '#fff', border: 'none', borderRadius: '50%', width: '18px', height: '18px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    )}
  </div>

  {/* ELECTRIC METER */}
  <div className="input-group" style={{ marginTop: '12px' }}>
    <label>ELECTRIC METER <span style={{ color: '#ef4444', fontWeight: 900 }}>(REQUIRED)</span></label>
    <p style={{ fontSize: '10px', color: '#64748b', margin: '2px 0 6px 0' }}>Capture a legible image of your utility power meter for grid integration and net metering compatibility checks.</p>
    <input 
      type="file" 
      id="meter-upload" 
      accept="image/*" 
      multiple 
      onChange={e => {
        if (!e.target.files) return;
        const newFiles = Array.from(e.target.files);
        const existingFiles = meterPhotos ? Array.from(meterPhotos) : [];
        const combinedFiles = [...existingFiles, ...newFiles];
        const dataTransfer = new DataTransfer();
        combinedFiles.forEach(file => dataTransfer.items.add(file));
        setMeterPhotos(dataTransfer.files);
      }} 
      style={{ display: 'none' }} 
    />
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
      <label htmlFor="meter-upload" className="az-file-btn" style={{ display: 'inline-block', padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', color: '#0f172a', cursor: 'pointer' }}>
        Choose Files
      </label>
      <span style={{ fontSize: '11px', color: meterPhotos && meterPhotos.length > 0 ? '#0891b2' : '#64748b', fontWeight: 'bold', fontFamily: 'monospace' }}>
        {meterPhotos && meterPhotos.length > 0 ? `✓ ${meterPhotos.length} file(s) selected` : 'No file chosen'}
      </span>
    </div>
    {meterPhotos && meterPhotos.length > 0 && (
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
        {Array.from(meterPhotos).map((file, idx) => {
          const previewUrl = URL.createObjectURL(file);
          return (
            <div key={idx} style={{ position: 'relative', display: 'inline-block' }}>
              <a href={previewUrl} target="_blank" rel="noopener noreferrer" title="Click to view full size">
                <img src={previewUrl} alt="Meter Preview" style={{ width: '50px', height: '50px', objectFit: 'cover', borderRadius: '6px', border: '1px solid #cbd5e1', cursor: 'pointer' }} />
              </a>
              <button 
                type="button"
                onClick={() => {
                  const updatedFiles = Array.from(meterPhotos).filter((_, i) => i !== idx);
                  const dataTransfer = new DataTransfer();
                  updatedFiles.forEach(f => dataTransfer.items.add(f));
                  setMeterPhotos(updatedFiles.length > 0 ? dataTransfer.files : null);
                }}
                style={{ position: 'absolute', top: '-6px', right: '-6px', background: '#ef4444', color: '#fff', border: 'none', borderRadius: '50%', width: '18px', height: '18px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    )}
  </div>

  {/* INVERTER PLACEMENT AREA */}
  <div className="input-group" style={{ marginTop: '12px' }}>
    <label>INVERTER PLACEMENT AREA <span style={{ color: '#ef4444', fontWeight: 900 }}>(REQUIRED)</span></label>
    <p style={{ fontSize: '10px', color: '#64748b', margin: '2px 0 6px 0' }}>Select a shaded, well-ventilated location at ambient temperature (e.g., utility room, garage, or under-stairs area close to the MDP).</p>
    <input 
      type="file" 
      id="inverter-upload" 
      accept="image/*" 
      multiple 
      onChange={e => {
        if (!e.target.files) return;
        const newFiles = Array.from(e.target.files);
        const existingFiles = inverterPhotos ? Array.from(inverterPhotos) : [];
        const combinedFiles = [...existingFiles, ...newFiles];
        const dataTransfer = new DataTransfer();
        combinedFiles.forEach(file => dataTransfer.items.add(file));
        setInverterPhotos(dataTransfer.files);
      }} 
      style={{ display: 'none' }} 
    />
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
      <label htmlFor="inverter-upload" className="az-file-btn" style={{ display: 'inline-block', padding: '8px 16px', background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', fontSize: '11px', fontWeight: 'bold', color: '#0f172a', cursor: 'pointer' }}>
        Choose Files
      </label>
      <span style={{ fontSize: '11px', color: inverterPhotos && inverterPhotos.length > 0 ? '#0891b2' : '#64748b', fontWeight: 'bold', fontFamily: 'monospace' }}>
        {inverterPhotos && inverterPhotos.length > 0 ? `✓ ${inverterPhotos.length} file(s) selected` : 'No file chosen'}
      </span>
    </div>
    {inverterPhotos && inverterPhotos.length > 0 && (
      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '8px' }}>
        {Array.from(inverterPhotos).map((file, idx) => {
          const previewUrl = URL.createObjectURL(file);
          return (
            <div key={idx} style={{ position: 'relative', display: 'inline-block' }}>
              <a href={previewUrl} target="_blank" rel="noopener noreferrer" title="Click to view full size">
                <img src={previewUrl} alt="Inverter Preview" style={{ width: '50px', height: '50px', objectFit: 'cover', borderRadius: '6px', border: '1px solid #cbd5e1', cursor: 'pointer' }} />
              </a>
              <button 
                type="button"
                onClick={() => {
                  const updatedFiles = Array.from(inverterPhotos).filter((_, i) => i !== idx);
                  const dataTransfer = new DataTransfer();
                  updatedFiles.forEach(f => dataTransfer.items.add(f));
                  setInverterPhotos(updatedFiles.length > 0 ? dataTransfer.files : null);
                }}
                style={{ position: 'absolute', top: '-6px', right: '-6px', background: '#ef4444', color: '#fff', border: 'none', borderRadius: '50%', width: '18px', height: '18px', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 1px 3px rgba(0,0,0,0.3)' }}
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    )}
  </div>
</div>

            {!isSubmitUnlocked ? (
              <div style={{ marginTop: '25px', marginBottom: '15px' }}>
                <button type="button" onClick={() => setIsSubmitUnlocked(true)} className="az-review-btn" style={{ background: '#e2e8f0', color: '#475569', border: '1px dashed #0891b2', padding: '12px', borderRadius: '12px', fontSize: '10px', fontWeight: 900, cursor: 'pointer', width: '100%', letterSpacing: '1px', boxSizing: 'border-box' }}>
                  READY TO SUBMIT? REVIEW YOUR DETAILS
                </button>
              </div>
            ) : (
              <div className="az-ready-note" style={{ fontSize: '9px', color: '#10b981', fontWeight: 900, marginTop: '20px', marginBottom: '10px', textAlign: 'center' }}>
                ✓ REQUEST READY TO SEND
              </div>
            )}
            <button type="submit" disabled={loadingForm || !isSubmitUnlocked} aria-busy={loadingForm} className="login-btn-premium" style={{ opacity: loadingForm || !isSubmitUnlocked ? 0.6 : 1, cursor: loadingForm || !isSubmitUnlocked ? 'not-allowed' : 'pointer' }}>
              {loadingForm ? 'SENDING REQUEST...' : 'SEND MY FREE QUOTE REQUEST'}
            </button>
          </form>
        )}
      </div>
    </div>

  </div>
);
}

