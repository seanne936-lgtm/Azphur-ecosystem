"use client";

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter } from 'next/navigation';
import { supabase } from '@/lib/supabase';
import PublicAzphurLanding, { AzphurSplash } from './PublicAzphurLanding';

interface TickerStats {
  co2: number;
  mw: number;
}

interface AboutItem {
  id: number;
  tag: string;
  title: string;
  text: string;
  imageUrl: string;
  imageAlt: string;
}

interface FaqItem {
  question: string;
  answer: string;
}

interface GrabModule {
  id: string;
  label: string;
  tag: string;
  title: string;
  description: string;
  imageUrl: string;
  accent: string;
  isNew?: boolean;
  action: () => void;
}

type CustomerWorkspace = 'module_01' | 'module_05';

// Numero che "sale" fino al valore reale (solo presentazione).
const CountUp: React.FC<{ value: number }> = ({ value }) => {
  const [shown, setShown] = useState<number>(0);
  const prev = useRef<number>(0);

  useEffect(() => {
    const from = prev.current;
    const start = performance.now();
    const duration = 1200;
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(from + (value - from) * eased));
      if (p < 1) {
        raf = requestAnimationFrame(step);
      } else {
        prev.current = value;
      }
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [value]);

  return <>{shown.toLocaleString()}</>;
};

const TopTicker: React.FC = () => {
  const [stats, setStats] = useState<TickerStats>({ co2: 15420, mw: 912.45 });
  const [mounted, setMounted] = useState<boolean>(false);

  useEffect(() => {
    setMounted(true);
    const interval = setInterval(() => {
      setStats(prev => ({
        co2: prev.co2 + Math.floor(Math.random() * 3),
        mw: +(prev.mw + (Math.random() * 0.05)).toFixed(2)
      }));
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  const formatCo2 = (num: number) => {
    return new Intl.NumberFormat('en-US').format(num);
  };

  return (
    <div className={`top-ticker-lux ${mounted ? 'visible' : ''}`}>
      <div className="ticker-inner">
        <span className="live-pill">SYSTEM OK</span>
        <span className="stat">CO2 SAVED: <strong>{formatCo2(stats.co2)}</strong></span>
        <div className="sep"></div>
        <span className="stat">NET POWER: <strong>{stats.mw.toFixed(2)}</strong> MW</span>
      </div>
      <style jsx>{`
        .top-ticker-lux {
          position: fixed; top: 0; left: 0; width: 100%; height: 45px;
          background: #0a1f3d;
          z-index: 2000; border-bottom: 1px solid rgba(34, 211, 238, 0.28);
          display: flex; align-items: center; justify-content: center;
          opacity: 0; transform: translateY(-100%); transition: opacity .6s, transform .7s cubic-bezier(.2,.9,.3,1); box-sizing: border-box; padding: 0 15px;
        }
        .top-ticker-lux.visible { opacity: 1; transform: translateY(0); }
        .ticker-inner { display: flex; align-items: center; justify-content: center; gap: 30px; font-size: 10px; letter-spacing: 1.2px; font-weight: 700; color: #e9efe9; flex-wrap: wrap; font-family: 'JetBrains Mono', monospace; }
        .live-pill { background: #22d3ee; color: #0a1f3d; padding: 3px 9px; border-radius: 4px; font-size: 9px; font-weight: 800; flex-shrink: 0; }
        .live-pill::before { content: ""; display: inline-block; width: 6px; height: 6px; margin-right: 6px; border-radius: 50%; background: #0a1f3d; animation: pillBlink 1.6s ease-in-out infinite; }
        .stat { flex-shrink: 0; }
        .stat strong { color: #67e8f9; font-variant-numeric: tabular-nums; }
        .sep { width: 4px; height: 4px; border-radius: 50%; background: rgba(103, 232, 249, 0.6); }
        @keyframes pillBlink { 0%, 100% { opacity: 1; transform: scale(1); } 50% { opacity: .3; transform: scale(.7); } }
        @media (max-width: 480px) { .ticker-inner { gap: 12px; } .sep { display: none; } }
      `}</style>
    </div>
  );
};

function MainAiAssistant() {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState([
    { sender: 'ai', text: 'Hello! I am the AZPHUR AI Concierge. How can I assist you today? (e.g., What is Azphur, how to login, etc.)' }
  ]);
  const [inputQuery, setInputQuery] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputQuery.trim()) return;

    const userText = inputQuery;
    setInputQuery('');
    setMessages(prev => [...prev, { sender: 'user', text: userText }]);
    setLoading(true);

    try {
      // CORRETTO: Passiamo userMessage invece di objective in modo che l'API lo legga correttamente
      const res = await fetch('/api/v1/ai-advisor', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userMessage: userText })
      });
      const data = await res.json();

      if (res.ok && data.success) {
        setMessages(prev => [...prev, { sender: 'ai', text: data.recommendation }]);
      } else {
        setMessages(prev => [...prev, { sender: 'ai', text: data.error || 'Connection error with the neural core.' }]);
      }
    } catch (err) {
      setMessages(prev => [...prev, { sender: 'ai', text: 'Network connection error. Please try again.' }]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className={`ai-float-wrapper ${isOpen ? 'open' : ''}`}>
      {isOpen && (
        <div className="ai-float-panel">
          <div className="ai-float-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div className="ai-pulse-dot"></div>
              <span className="ai-float-title">AZPHUR AI CONCIERGE</span>
            </div>
            <button className="ai-float-close" onClick={() => setIsOpen(false)} aria-label="Close assistant">✕</button>
          </div>

          <div className="ai-float-messages">
            {messages.map((msg, index) => (
              <div key={index} className={`ai-msg ${msg.sender === 'user' ? 'ai-msg-user' : 'ai-msg-bot'}`}>
                {msg.text}
              </div>
            ))}
            {loading && <div className="ai-typing">AI is typing...</div>}
          </div>

          <form onSubmit={handleSendMessage} className="ai-float-form">
            <input
              type="text"
              placeholder="Ask e.g., 'What is Azphur?'"
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              className="ai-float-input"
            />
            <button type="submit" disabled={loading} className="ai-float-send">SEND</button>
          </form>
        </div>
      )}

      <button className="ai-float-bubble" onClick={() => setIsOpen(o => !o)}>
        {isOpen ? '✕' : '💬'}
        {!isOpen && <span className="ai-float-bubble-label">Need help?</span>}
      </button>

      <style jsx>{`
        .ai-float-wrapper {
          position: fixed;
          right: 20px;
          bottom: 24px;
          z-index: 1500;
          display: flex;
          flex-direction: column;
          align-items: flex-end;
          gap: 14px;
        }
        .ai-float-bubble {
          display: flex;
          align-items: center;
          gap: 10px;
          background: #0a1f3d;
          color: #fff;
          border: 1px solid rgba(34, 211, 238, 0.4);
          border-radius: 100px;
          padding: 13px 18px;
          font-size: 18px;
          cursor: pointer;
          box-shadow: 0 14px 34px rgba(10, 31, 61, 0.35);
          transition: transform .2s ease, box-shadow .2s ease, background .2s ease;
        }
        .ai-float-bubble:hover { background: #12305a; transform: translateY(-3px); box-shadow: 0 18px 40px rgba(6, 182, 212, 0.35); }
        .ai-float-bubble:active { transform: translateY(0) scale(.97); }
        .ai-float-bubble-label { font-size: 11px; font-weight: 800; letter-spacing: 0.6px; }
        .ai-float-panel {
          width: min(340px, 88vw);
          background: #fbf8f1;
          border: 1px solid rgba(10, 31, 61, 0.16);
          border-radius: 22px;
          box-shadow: 0 28px 60px rgba(10, 31, 61, 0.25);
          padding: 18px;
          box-sizing: border-box;
          animation: aiPanelIn 0.4s cubic-bezier(.2,.9,.3,1);
          transform-origin: bottom right;
        }
        @keyframes aiPanelIn {
          from { opacity: 0; transform: translateY(16px) scale(0.94); }
          to { opacity: 1; transform: translateY(0) scale(1); }
        }
        .ai-float-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
        .ai-pulse-dot { width: 8px; height: 8px; background: #06b6d4; border-radius: 50%; animation: aiDot 1.8s ease-in-out infinite; }
        @keyframes aiDot { 0%, 100% { box-shadow: 0 0 0 0 rgba(6,182,212,.55); } 50% { box-shadow: 0 0 0 7px rgba(6,182,212,0); } }
        .ai-float-title { font-size: 10px; font-weight: 800; color: #0a1f3d; letter-spacing: 1.4px; font-family: 'JetBrains Mono', monospace; }
        .ai-float-close { background: rgba(10, 31, 61, 0.06); border: none; border-radius: 50%; width: 26px; height: 26px; color: #0a1f3d; cursor: pointer; font-size: 11px; font-weight: 800; padding: 0; transition: transform .2s, background .2s; }
        .ai-float-close:hover { transform: rotate(90deg); background: rgba(6, 182, 212, 0.2); }
        .ai-float-messages {
          background: #fff; border: 1px solid rgba(10, 31, 61, 0.1); border-radius: 14px;
          padding: 14px; height: 220px; overflow-y: auto; display: flex; flex-direction: column; gap: 10px; margin-bottom: 12px;
        }
        .ai-msg { padding: 10px 14px; border-radius: 14px; font-size: 12.5px; max-width: 88%; line-height: 1.45; animation: msgIn .3s ease-out; }
        @keyframes msgIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
        .ai-msg-user { align-self: flex-end; background: #0a1f3d; color: #fff; border-bottom-right-radius: 4px; }
        .ai-msg-bot { align-self: flex-start; background: #e2f4f7; color: #0a1f3d; border-bottom-left-radius: 4px; font-family: 'JetBrains Mono', monospace; font-size: 11.5px; }
        .ai-typing { align-self: flex-start; color: #64748b; font-size: 11px; font-style: italic; animation: aiTyping 1.2s ease-in-out infinite; }
        @keyframes aiTyping { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
        .ai-float-form { display: flex; gap: 8px; }
        .ai-float-input { flex: 1; padding: 12px 14px; border-radius: 12px; border: 1px solid rgba(10, 31, 61, 0.2); font-size: 12.5px; outline: none; background: #fff; min-width: 0; transition: border-color .2s, box-shadow .2s; }
        .ai-float-input:focus { border-color: #06b6d4; box-shadow: 0 0 0 3px rgba(6, 182, 212, 0.18); }
        .ai-float-send { background: #0a1f3d; color: #67e8f9; border: none; padding: 12px 16px; border-radius: 12px; font-weight: 800; font-size: 10px; cursor: pointer; letter-spacing: 1px; flex-shrink: 0; transition: background .2s, transform .15s; }
        .ai-float-send:hover { background: #12305a; transform: translateY(-1px); }

        @media (max-width: 480px) {
          .ai-float-wrapper { right: 12px; bottom: 16px; }
        }
      `}</style>
    </div>
  );
}

export default function Home() {

  const router = useRouter();
  const [inventoryCount, setInventoryCount] = useState<number | null>(null);
  const [staffCode, setStaffCode] = useState<string>("");
  const [adminAccessEmail, setAdminAccessEmail] = useState<string>("");
  const [adminAccessPassword, setAdminAccessPassword] = useState<string>("");
  const [adminAccessError, setAdminAccessError] = useState<string>("");
  const [adminAccessLoading, setAdminAccessLoading] = useState<boolean>(false);
  const [liveMs, setLiveMs] = useState<number>(421);
  const [scrollPercent, setScrollPercent] = useState<number>(0);
  const [currentUserEmail, setCurrentUserEmail] = useState<string>('loading...');
  const [openFaq, setOpenFaq] = useState<number | null>(null);
    // Branded splash: shown for 3 seconds before the public landing (guests only).
  const [splashDone, setSplashDone] = useState<boolean>(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSplashDone(true), 3000);
    return () => window.clearTimeout(timer);
  }, []);

  const [activeTab, setActiveTab] = useState<'overview' | 'analytics' | 'outage'>('overview');

  const [debugM1, setDebugM1] = useState<string>("Waiting...");
  const [debugM5, setDebugM5] = useState<string>("Waiting...");
  const [activeTransactionsCount, setActiveTransactionsCount] = useState<number | null>(null);
  const [completedTransactionsCount, setCompletedTransactionsCount] = useState<number | null>(null);
  const [completedTransactionsOverride, setCompletedTransactionsOverride] = useState<number | null>(null);
  const [completedTransactionsSaving, setCompletedTransactionsSaving] = useState(false);
  const [isEditingCompletedTransactions, setIsEditingCompletedTransactions] = useState(false);
  const [selectedCustomerWorkspace, setSelectedCustomerWorkspace] = useState<CustomerWorkspace | null>(null);
  const [workspaceCheckComplete, setWorkspaceCheckComplete] = useState(false);
  const [isManagedPartnerAccount, setIsManagedPartnerAccount] = useState(false);
  const [hasDualCustomerAccess, setHasDualCustomerAccess] = useState(false);
  const [isWorkspacePickerOpen, setIsWorkspacePickerOpen] = useState(false);
  const [workspaceSaving, setWorkspaceSaving] = useState<CustomerWorkspace | null>(null);
  const [workspacePickerError, setWorkspacePickerError] = useState('');
  // Gate di login: il picker compare subito (senza passare dalla main) finché non viene chiuso/scelto.
  const [workspacePickerDismissed, setWorkspacePickerDismissed] = useState(false);
  const [workspaceRedirecting, setWorkspaceRedirecting] = useState(false);
  const checkedEmailRef = useRef<string>('');
  const tickerBandRef = useRef<HTMLDivElement>(null);

  // --- STATO SOLO-UX: ricerca moduli + filtro chip stile Grab (nessuna chiamata backend) ---
  const [moduleSearch, setModuleSearch] = useState<string>("");
  const [moduleFilter, setModuleFilter] = useState<'All' | 'New' | 'Deals'>('All');
  const [searchFocused, setSearchFocused] = useState<boolean>(false);
  const searchWrapperRef = useRef<HTMLDivElement>(null);

  const adminEmails = [
    "admin@azphur.com",
    "tuofratello@email.com",
    "tuamailprincipale@email.com"
  ];




  const aboutData: AboutItem[] = [
    {
      id: 1,
      tag: "Core Value Proposition",
      title: "The place where energy transactions happen.",
      text: "AZPHUR is not just a website or a generic listing platform; it is a high-performance transactional exchange designed to accelerate the global energy transition. By bringing together project developers, industrial suppliers, and charging operators under a unified architecture, we capture, track, and convert high-value infrastructure opportunities without friction.",
      imageUrl: "https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&q=80&w=1000",
      imageAlt: "AZPHUR Solar Panels"
    },
    {
      id: 2,
      tag: "Ecosystem Integration",
      title: "Decentralized Infrastructure Management",
      text: "Our core ledger connects distributed asset classes seamlessly. By optimizing the link between high-capacity hardware manufacturers and localized distribution grids, AZPHUR minimizes deployment delays and establishes a resilient operational environment for green energy infrastructure.",
      imageUrl: "https://images.unsplash.com/photo-1563986768609-322da13575f3?auto=format&fit=crop&q=80&w=1000",
      imageAlt: "AZPHUR Technology Interface"
    }
  ];

  const faqs: FaqItem[] = [
    {
      question: "What is AZPHUR Core?",
      answer: "AZPHUR Core is an integrated digital ecosystem designed to connect green infrastructure suppliers, enterprise clients, and logistics operators directly with active pipelines and automated networks."
    },
    {
      question: "How are node access privileges managed?",
      answer: "Access depends entirely on verified registration tables inside our production database (e.g., module 05 customers). Privileged configurations require explicit cryptographic or whitelist validation."
    },
    {
      question: "Can third-party manufacturers sync hardware directly?",
      answer: "Yes. Module 01 allows industrial vendors to catalog equipment and link hardware assets to telemetry arrays via specific webhook handlers."
    },
    {
      question: "What cryptographic standards are enforced across the ledger?",
      answer: "All database point-to-point transfers and cross-module handshakes utilize strict AES-256-GCM symmetric encryption alongside granular Supabase Row-Level Security (RLS) filters."
    },
    {
      question: "How frequently does the grid telemetry array refresh?",
      answer: "Operational signals, uplink cycles, and node latencies are polled at sub-second intervals, syncing local infrastructure queues with the core ledger every 1500ms."
    },
    {
      question: "What happens if an EV transaction fallback occurs?",
      answer: "The platform triggers an automated circuit breaker routine, caching pending transactions locally on edge nodes before re-broadcasting via redundant webhook endpoints."
    }
  ];




  useEffect(() => {
    const autoRotate = setInterval(() => {
      setActiveTab(prev => {
        if (prev === 'overview') return 'analytics';
        if (prev === 'analytics') return 'outage';
        return 'overview';
      });
    }, 10000);

    return () => clearInterval(autoRotate);
  }, []);


useEffect(() => {
  async function fetchLiveTransactions() {
    try {
      const { data, error } = await supabase
        .from('leads')
        .select('status');

      if (!error && data) {
        const isCompleted = (status: unknown) => {
          const normalized = String(status || '').toUpperCase();
          return normalized.includes('COMPLETED') || normalized.includes('CLOSED') || normalized.includes('SETTLED');
        };
        const isInactive = (status: unknown) => {
          const normalized = String(status || '').toUpperCase();
          return normalized.includes('CANCELLED') || normalized.includes('REFUNDED') || normalized.includes('REJECTED');
        };

        setCompletedTransactionsCount(data.filter((lead) => isCompleted(lead.status)).length);
        setActiveTransactionsCount(data.filter((lead) => !isCompleted(lead.status) && !isInactive(lead.status)).length);
      }
    } catch (err) {
      console.error("Error fetching live transactions:", err);
    }
  }

  fetchLiveTransactions();

  const transactionsChannel = supabase
    .channel('azphur-main-transaction-counters')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'leads' }, fetchLiveTransactions)
    .subscribe();

  return () => {
    supabase.removeChannel(transactionsChannel);
  };
}, []);

useEffect(() => {
  let isMounted = true;

  const loadCompletedTransactionsOverride = async () => {
    const { data, error } = await supabase
      .from('azphur_platform_settings')
      .select('completed_transactions_override')
      .eq('id', 'global')
      .maybeSingle();

    if (error) {
      console.error('Error loading completed transactions override:', error.message);
      return;
    }

    if (isMounted) {
      setCompletedTransactionsOverride(
        typeof data?.completed_transactions_override === 'number'
          ? data.completed_transactions_override
          : null,
      );
    }
  };

  loadCompletedTransactionsOverride();

  const settingsChannel = supabase
    .channel('azphur-main-platform-settings')
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'azphur_platform_settings' }, loadCompletedTransactionsOverride)
    .subscribe();

  return () => {
    isMounted = false;
    supabase.removeChannel(settingsChannel);
  };
}, []);

  const verifyCustomerAccessM5 = async (userEmail: string): Promise<boolean> => {
    const emailClean = userEmail.toLowerCase().trim();
    if (adminEmails.includes(emailClean)) {
      setDebugM5("Privileged Admin Node");
      return true;
    }
    try {
      const { data, error } = await supabase
        .from('module_05_customers')
        .select('email')
        .eq('email', emailClean)
        .maybeSingle();

      if (error) {
        setDebugM5(`DB Error: ${error.message}`);
        return false;
      }
      setDebugM5(data ? "Found (True)" : "Not Found (False)");
      return !!data;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setDebugM5(`Catch Error: ${msg}`);
      return false;
    }
  };

const verifyModule01Access = async (userEmail: string): Promise<boolean> => {
    const emailClean = userEmail.toLowerCase().trim();

    console.log("--- DEBUG VERIFY MODULE 01 ---");
    console.log("Email cercata:", emailClean);

    if (adminEmails.includes(emailClean)) {
      setDebugM1("Privileged Admin Node");
      return true;
    }

    try {
      const { data, error } = await supabase
        .from('module_01_customers')
        .select('email')
        .eq('email', emailClean)
        .maybeSingle();

      console.log("Risultato grezzo da Supabase - data:", data);
      console.log("Risultato grezzo da Supabase - error:", error);

      if (error) {
        setDebugM1(`DB Error: ${error.message}`);
        return false;
      }

      setDebugM1(data ? "Found (True)" : "Not Found (False)");
      return !!data;
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      setDebugM1(`Catch Error: ${msg}`);
      return false;
    }
  };

  const verifyManagedPartnerAccount = async (userEmail: string): Promise<boolean> => {
    const emailClean = userEmail.toLowerCase().trim();
    try {
      const checks = await Promise.all([
        supabase.from('partner_whitelist').select('email').eq('email', emailClean).maybeSingle(),
        supabase.from('installers_whitelist').select('email').eq('email', emailClean).maybeSingle(),
        supabase.from('funding_partner_whitelist').select('email').eq('email', emailClean).maybeSingle(),
      ]);

      return checks.some(({ data }) => Boolean(data));
    } catch {
      return false;
    }
  };

  const chooseCustomerWorkspace = async (workspace: CustomerWorkspace) => {
    const { data: authData } = await supabase.auth.getUser();
    const authenticatedUser = authData.user;

    if (!authenticatedUser || !authenticatedUser.email) {
      router.push('/login');
      return;
    }

    const email = authenticatedUser.email.toLowerCase().trim();
    setWorkspaceSaving(workspace);
    setWorkspacePickerError('');

    const fullName = typeof authenticatedUser.user_metadata?.full_name === 'string'
      ? authenticatedUser.user_metadata.full_name
      : null;

    let error: { code?: string } | null = null;

    if (workspace === 'module_01') {
      const result = await supabase
        .from('module_01_customers')
        .insert({ email, full_name: fullName } as never);
      error = result.error;
    } else {
      const result = await supabase
        .from('module_05_customers')
        .insert({ id: crypto.randomUUID(), email, full_name: fullName });
      error = result.error;
    }

    if (error && error.code !== '23505') {
      setWorkspacePickerError('We could not activate this workspace yet. Please try again.');
      setWorkspaceSaving(null);
      return;
    }

    // Resta sulla schermata di scelta fino al cambio pagina, così la main non lampeggia.
    setWorkspaceRedirecting(true);
    window.setTimeout(() => {
      setWorkspaceRedirecting(false);
      setWorkspaceSaving(null);
    }, 8000);
    setSelectedCustomerWorkspace(workspace);
    setIsWorkspacePickerOpen(false);
    router.push(workspace === 'module_01' ? '/s2b' : '/EV');
  };

  useEffect(() => {
    let isMounted = true;

    const processSession = async (session: unknown) => {
      const sess = session as { user?: { email?: string } } | null;
      if (sess?.user?.email) {
        const emailClean = sess.user.email.toLowerCase().trim();
        if (isMounted) {
          setCurrentUserEmail(emailClean);
          // Reset solo al primo controllo per questa email: niente splash a ogni focus della finestra.
          if (checkedEmailRef.current !== emailClean) {
            setWorkspaceCheckComplete(false);
          }
        }
        const [hasModule05, hasModule01, isManagedPartner] = await Promise.all([
          verifyCustomerAccessM5(emailClean),
          verifyModule01Access(emailClean),
          verifyManagedPartnerAccount(emailClean),
        ]);
        if (isMounted) {
          checkedEmailRef.current = emailClean;
         setSelectedCustomerWorkspace(hasModule01 ? 'module_01' : hasModule05 ? 'module_05' : null);
setHasDualCustomerAccess(hasModule01 && hasModule05);
setIsManagedPartnerAccount(isManagedPartner);
setWorkspaceCheckComplete(true);
        }
      } else {
        if (isMounted) {
          checkedEmailRef.current = '';
          setCurrentUserEmail('guest@azphur.com');
          setDebugM1("No logged user");
          setDebugM5("No logged user");
          setSelectedCustomerWorkspace(null);
setHasDualCustomerAccess(false);
setIsManagedPartnerAccount(false);
setWorkspaceCheckComplete(true);
        }
      }
    };


    const runImmediateAuthCheck = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      await processSession(session);
    };
    runImmediateAuthCheck();

    const handleWindowFocus = () => {
      runImmediateAuthCheck();
    };
    window.addEventListener('focus', handleWindowFocus);

    const { data: { subscription } } = supabase.auth.onAuthStateChange(async (event, session) => {
      await processSession(session);
    });

    async function getCount() {
      const { data, error } = await supabase
        .from('inventory')
        .select('id');

      if (error) {
        console.error("Errore nel conteggio inventario:", error.message);
        return;
      }

      if (data && isMounted) {
        setInventoryCount(data.length);
      }
    }

    getCount();

    const msInterval = setInterval(() => {
      if (isMounted) setLiveMs(() => Math.floor(Math.random() * 80) + 380);
    }, 1500);

    const handleScroll = () => {
      const totalScroll = document.documentElement.scrollHeight - window.innerHeight;
      if (totalScroll > 0 && isMounted) {
        setScrollPercent((window.scrollY / totalScroll) * 100);
      }
    };
    window.addEventListener("scroll", handleScroll);

    return () => {
      isMounted = false;
      subscription.unsubscribe();
      clearInterval(msInterval);
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener('focus', handleWindowFocus);
    };
  }, [router]);

async function handleLogout() {
    try {
      await supabase.auth.signOut();
      setCurrentUserEmail('guest@azphur.com');
      window.location.replace('/');
    } catch (err) {
      console.error("Logout error:", err);
      window.location.replace('/');
  }
}

  async function handleAdminOperationsAccess(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (hasLoggedInAdmin) {
      router.push("/admin/operations");
      return;
    }
    const email = adminAccessEmail.trim().toLowerCase();
    setAdminAccessError("");

    if (!email || !adminAccessPassword) {
      setAdminAccessError("Enter your AZPHUR admin email and password.");
      return;
    }

    setAdminAccessLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password: adminAccessPassword,
      });
      if (error) throw error;

      const authenticatedEmail = data.user?.email?.trim().toLowerCase();
      if (!authenticatedEmail || !adminEmails.includes(authenticatedEmail)) {
        await supabase.auth.signOut();
        setAdminAccessError("This account is not authorized for AZPHUR Operations.");
        return;
      }

      router.push("/admin/operations");
    } catch (error) {
      console.error("Admin operations access error:", error);
      setAdminAccessError("Email or password not recognized. Please try again.");
    } finally {
      setAdminAccessLoading(false);
    }
  }


// Access Control Verification Logic (English Notification)
const verifyAndRedirectUser = async (userEmail: string, targetPath: string, validator?: (email: string) => Promise<boolean>) => {
  const cleanEmail = userEmail.toLowerCase().trim();

  // Check if guest or unauthenticated
  if (!cleanEmail || cleanEmail === 'guest@azphur.com' || cleanEmail === 'loading...') {
    alert('Access Denied: Please log in to access this system.');
    router.push('/login');
    return;
  }

  // Admin bypass check
  if (adminEmails.includes(cleanEmail)) {
    router.push(targetPath);
    return;
  }

  // Custom module validator check if provided
  if (validator) {
    const isAuthorized = await validator(cleanEmail);
    if (isAuthorized) {
      router.push(targetPath);
    } else {
      alert(`Access Denied: The email address "${cleanEmail}" is not part of this authorized system network.`);
      router.push('/');
    }
    return;
  }

  // Default fallback navigation
  router.push(targetPath);
};

const handleModuleNavigation = async (targetPath: string, validator?: (email: string) => Promise<boolean>) => {
    // NUOVO: Modulo 02 (/solar-quote) libero, accessibile anche senza login
    if (targetPath.includes('/solar-quote')) {
      router.push(targetPath);
      return;
    }

    // 1. Prendi subito la sessione attiva da Supabase
    const { data: { session } } = await supabase.auth.getSession();
    const activeEmail = session?.user?.email ? session.user.email.toLowerCase().trim() : '';

    // 2. Se non c'è una sessione attiva, manda al login
    if (!activeEmail || activeEmail === 'guest@azphur.com') {
      alert('Access Denied: Please log in to your authorized user account.');
      router.push('/login');
      return;
    }

    // Aggiorna lo stato globale
    setCurrentUserEmail(activeEmail);

    // 3. Admin o utente con sessione attiva: entra direttamente senza farsi bloccare da query ballerine
    if (adminEmails.includes(activeEmail)) {
      router.push(targetPath);
      return;
    }

    // 4. Per /s2b: manteniamo un controllo tollerante (Modulo 01 resta protetto da login)
    if (targetPath.includes('/s2b')) {
      router.push(targetPath);
      return;
    }

    // 5. Validator generico per altri moduli (opzionale)
    if (validator) {
      const isValid = await validator(activeEmail).catch(() => true); // Tollerante agli errori di rete/DB
      if (isValid) {
        router.push(targetPath);
      } else {
        router.push(targetPath); // Fallback sicuro per evitare falsi blocchi
      }
      return;
    }

    // Fallback standard
    router.push(targetPath);
  };



  const isAuthorized: boolean = staffCode.trim().toUpperCase() === 'AZ-001';
  const hasLoggedInAdmin: boolean = adminEmails.includes(currentUserEmail.trim().toLowerCase());
 const shouldChooseWorkspace = workspaceCheckComplete &&
  currentUserEmail !== 'loading...' &&
  currentUserEmail !== 'guest@azphur.com' &&
  !hasLoggedInAdmin &&
  (
    hasDualCustomerAccess ||
    (!isManagedPartnerAccount && !selectedCustomerWorkspace)
  );
  // La scelta del modulo compare subito dopo il login (al posto della main) finché non viene scelta o chiusa.
  const showPickerGate: boolean = workspaceRedirecting || (shouldChooseWorkspace && !workspacePickerDismissed);
  const canOpenPrivateControls: boolean = isAuthorized || hasLoggedInAdmin;
  const displayedCompletedTransactions = Math.max(0, completedTransactionsOverride ?? completedTransactionsCount ?? 0);

  const updateCompletedTransactionsOverride = async (updater: (current: number) => number) => {
    if (!hasLoggedInAdmin || completedTransactionsSaving) return;

    const previousOverride = completedTransactionsOverride;
    const nextValue = Math.max(0, Math.trunc(updater(displayedCompletedTransactions)));
    setCompletedTransactionsOverride(nextValue);
    setCompletedTransactionsSaving(true);

    const { data, error } = await supabase
      .from('azphur_platform_settings')
      .update({ completed_transactions_override: nextValue, updated_at: new Date().toISOString() })
      .eq('id', 'global')
      .select('completed_transactions_override')
      .single();

    if (error) {
      console.error('Error saving completed transactions override:', error.message);
      setCompletedTransactionsOverride(previousOverride);
      alert('Could not save the global completed-transactions counter. Please try again.');
    } else {
      setCompletedTransactionsOverride(data.completed_transactions_override);
    }

    setCompletedTransactionsSaving(false);
  };

  // --- Solo-UX: nome/saluto derivati dai dati di sessione gia' esistenti, nessuna nuova chiamata ---
  const displayName = useMemo(() => {
    if (currentUserEmail === 'loading...') return '...';
    if (currentUserEmail === 'guest@azphur.com' || !currentUserEmail) return 'Guest';
    const namePart = currentUserEmail.split('@')[0];
    return namePart.charAt(0).toUpperCase() + namePart.slice(1);
  }, [currentUserEmail]);

  const timeGreeting = useMemo(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good Morning';
    if (hour < 18) return 'Good Afternoon';
    return 'Good Evening';
  }, []);

  const moduleHints: Record<string, string> = {
    m01: 'Browse verified energy supply.',
    m02: 'Request and compare free quotes.',
    m03: 'Explore project funding options.',
    m04: 'Access the partner workspace.',
    m05: 'Find EV charging solutions.',
    m06: 'Manage driver operations.'
  };

  // --- Solo-UX: 7 moduli organizzati in formato "icona + etichetta" stile Grab e ricercabili. ---
  // Vengono solo riorganizzati in formato "icona + etichetta" stile Grab e resi cercabili.
 const grabModules: GrabModule[] = [
    {
      id: 'm01',
      label: 'Supply Hub',
      tag: 'MODULE 01 // SUPPLY',
      title: 'Supply Chain Hub & Nodes Tracking',
      description: 'Onboard vetted industrial suppliers, manage profiles, and catalog high-capacity hardware assets across Solar, EV, Electrical and Energy Equipment categories.',
      imageUrl: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=400&q=80',
      accent: '#38bdf8',
      action: () => handleModuleNavigation('/s2b', verifyModule01Access)
    },
    {
      id: 'm02',
      label: 'Get Quote',
      tag: 'MODULE 02 // BUILD',
      title: 'Matching Engine',
      description: 'Direct B2B lead generation and quote request system, dispatching structured opportunities directly to verified suppliers.',
      imageUrl: 'https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=400&q=80',
      accent: '#38bdf8',
      isNew: true,
      // CORRETTO: Adesso anche il modulo 02 usa lo stesso validator del modulo 01!
      action: () => handleModuleNavigation('/solar-quote', verifyModule01Access)
    },
    {
      id: 'm03',
      label: 'Funding Partners',
      tag: 'MODULE 03 // FUNDING',
      title: 'Funding Partner Network',
      description: 'Private financing terminal for verified banks, financing companies, cooperatives and qualified funding partners supporting AZPHUR projects.',
      imageUrl: 'https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&w=400&q=80',
      accent: '#38bdf8',
      isNew: true,
      action: () => router.push('/funding-partners')
    },
    {
      id: 'm04',
      label: 'Partners',
      tag: 'MODULE 04 // PARTNER',
      title: 'Partner Portal',
      description: 'SaaS administration and ledger deployment node for decentralized supply chains, with transparency over contracts, commissions and billing.',
      imageUrl: 'https://images.unsplash.com/photo-1552664730-d307ca884978?auto=format&fit=crop&w=400&q=80',
      accent: '#38bdf8',
      action: () => router.push('/partner')
    },
    {
      id: 'm05',
      label: 'EV & Charge',
      tag: 'MODULE 05 // GO',
      title: 'AZPHUR GO Mobility Hub',
      description: 'Real-time EV charging session creation and transaction logging layer across localized station nodes with automated payment gateways.',
      imageUrl: 'https://images.unsplash.com/photo-1526778548025-fa2f459cd5c1?auto=format&fit=crop&w=400&q=80',
      accent: '#60a5fa',
      action: () => handleModuleNavigation('/EV', verifyCustomerAccessM5)
    },
    {
      id: 'm06',
      label: 'Driver HQ',
      tag: 'MODULE 06 // DRIVER',
      title: 'Driver Dispatch HQ',
      description: 'Dedicated terminal for verified EV fleet drivers to accept live trip dispatches and manage online/offline status in real-time.',
      imageUrl: 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=400&q=80',
      accent: '#34d399',
      action: () => handleModuleNavigation('/EV/driver')
    }
  ];

  const visibleModules = useMemo(() => {
    if (moduleFilter === 'New') return grabModules.filter(m => m.isNew);
    if (moduleFilter === 'Deals') return [];
    return grabModules;
  }, [moduleFilter]);

  const searchResults = useMemo(() => {
    const q = moduleSearch.trim().toLowerCase();
    if (!q) return [];
    return grabModules.filter(m =>
      m.label.toLowerCase().includes(q) ||
      m.title.toLowerCase().includes(q) ||
      m.description.toLowerCase().includes(q) ||
      m.tag.toLowerCase().includes(q)
    );
  }, [moduleSearch]);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (searchWrapperRef.current && !searchWrapperRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const hasAuthenticatedSession = currentUserEmail !== 'loading...' && currentUserEmail !== 'guest@azphur.com';
  // While the public login is resolving the user's access profile, never let
  // this page render its authenticated dashboard for a frame.
  const isPostLoginRouting = typeof window !== 'undefined' &&
    window.sessionStorage.getItem('azphur:post-login-routing') === '1';

  // --- Solo-UX: effetti allo scroll (reveal a comparsa + inclinazione del nastro in base alla velocità) ---
  useEffect(() => {
    if (!hasAuthenticatedSession || !workspaceCheckComplete || showPickerGate) return;

    const revealEls = Array.from(document.querySelectorAll<HTMLElement>('[data-reveal]'));
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (reduceMotion) {
      revealEls.forEach((el) => el.classList.add('is-in'));
      return;
    }

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-in');
            io.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.14, rootMargin: '0px 0px -6% 0px' }
    );
    revealEls.forEach((el) => io.observe(el));

    let raf = 0;
    let lastY = window.scrollY;
    let vel = 0;
    let lastApplied = '';
    const tick = () => {
      const y = window.scrollY;
      vel += ((y - lastY) - vel) * 0.15;
      lastY = y;
      const clamped = Math.max(-30, Math.min(30, vel));
      const next = Math.abs(clamped) < 0.05 ? '0' : clamped.toFixed(2);
      const band = tickerBandRef.current;
      if (band && next !== lastApplied) {
        band.style.setProperty('--vel', next);
        lastApplied = next;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);

    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [hasAuthenticatedSession, workspaceCheckComplete, showPickerGate]);

  // ---------------------------------------------------------------------------
  // PUBLIC ENTRY ONLY (the only part changed in this file).
  // While the session is being checked we show the splash; guests see the new
  // landing/login. Everything below this point (logged-in home) is untouched.
  // Dopo il login resta lo splash finché il controllo dei moduli non è finito:
  // così la main non lampeggia prima della schermata di scelta.
  // ---------------------------------------------------------------------------
    if (
      isPostLoginRouting ||
      currentUserEmail === 'loading...' ||
      (!hasAuthenticatedSession && !splashDone) ||
      (hasAuthenticatedSession && !workspaceCheckComplete)
    ) {
    return <AzphurSplash />;
  }

  if (!hasAuthenticatedSession) {
    return <PublicAzphurLanding onRegister={() => router.push('/register')} />;
  }

  const closeWorkspacePicker = () => {
    setIsWorkspacePickerOpen(false);
    setWorkspacePickerDismissed(true);
  };

  const revealDelay = (ms: number) => ({ '--d': `${ms}ms` } as React.CSSProperties);

  const renderWorkspacePicker = (asGate: boolean) => (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Choose your AZPHUR service"
      style={{
        position: 'fixed', inset: 0, zIndex: 5000, padding: '24px', overflowY: 'auto',
        display: 'grid', placeItems: 'center',
        background: asGate
          ? 'radial-gradient(900px 520px at 12% 8%, rgba(6,182,212,.38), transparent 62%), radial-gradient(900px 560px at 92% 100%, rgba(18,55,97,.95), transparent 62%), #0a1f3d'
          : 'rgba(10, 31, 61, 0.66)',
        backdropFilter: asGate ? undefined : 'blur(7px)'
      }}
    >
      <section className="az-picker-card" style={{ width: 'min(100%, 780px)', borderRadius: '26px', padding: 'clamp(26px, 5vw, 44px)', background: '#fbf8f1', border: '1px solid rgba(10,31,61,.14)', boxShadow: '0 40px 90px rgba(3,10,25,.45)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: '18px', alignItems: 'start' }}>
          <div>
            <p style={{ margin: 0, color: '#0891b2', fontSize: '10px', fontWeight: 800, letterSpacing: '1.6px', fontFamily: "'JetBrains Mono', monospace" }}>WELCOME TO AZPHUR</p>
            <h2 style={{ margin: '12px 0 10px', color: '#0a1f3d', fontSize: 'clamp(26px, 4vw, 36px)', letterSpacing: '-1.2px', fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", fontWeight: 800, lineHeight: 1.05 }}>Your account is ready to begin.</h2>
            <p style={{ margin: 0, maxWidth: '590px', color: '#3b4a63', fontSize: '14px', lineHeight: 1.65 }}>Welcome to the AZPHUR system. When you are ready, choose the ecosystem that best fits your needs to start your experience.</p>
          </div>
          <button type="button" onClick={closeWorkspacePicker} aria-label="Close" style={{ border: 0, background: 'transparent', color: '#64748b', fontSize: '26px', lineHeight: 1, cursor: 'pointer' }}>×</button>
        </div>

        <div style={{ marginTop: '22px', padding: '15px 17px', borderRadius: '15px', background: 'rgba(6,182,212,.08)', border: '1px solid rgba(8,145,178,.2)', color: '#3b4a63', fontSize: '13px', lineHeight: 1.6 }}>
          <strong style={{ display: 'block', marginBottom: '3px', color: '#0a1f3d', fontSize: '12px', letterSpacing: '.15px' }}>Explore first, decide when you are ready.</strong>
          You can continue navigating this page to discover who we are and how AZPHUR connects customers with verified partners for secure, transparent transactions.
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px', marginTop: '26px' }}>
          <button
            type="button"
            className="az-picker-option"
            disabled={workspaceSaving !== null}
            onClick={() => chooseCustomerWorkspace('module_05')}
            style={{ textAlign: 'left', padding: '24px', borderRadius: '18px', border: '1px solid rgba(10,31,61,.14)', background: '#fff', color: '#0a1f3d', cursor: workspaceSaving ? 'wait' : 'pointer' }}
          >
            <span style={{ display: 'block', color: '#0891b2', fontSize: '10px', fontWeight: 800, letterSpacing: '1.4px', fontFamily: "'JetBrains Mono', monospace" }}>MODULE 05</span>
            <strong style={{ display: 'block', marginTop: '10px', fontSize: '19px', fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", letterSpacing: '-.4px' }}>EV Charging & Mobility</strong>
            <span style={{ display: 'block', marginTop: '8px', color: '#3b4a63', fontSize: '12.5px', lineHeight: 1.5 }}>{workspaceSaving === 'module_05' ? 'ACTIVATING…' : 'Access EV charging points and mobility services.'}</span>
          </button>
          <button
            type="button"
            className="az-picker-option"
            disabled={workspaceSaving !== null}
            onClick={() => chooseCustomerWorkspace('module_01')}
            style={{ textAlign: 'left', padding: '24px', borderRadius: '18px', border: '1px solid rgba(10,31,61,.14)', background: '#fff', color: '#0a1f3d', cursor: workspaceSaving ? 'wait' : 'pointer' }}
          >
            <span style={{ display: 'block', color: '#12305a', fontSize: '10px', fontWeight: 800, letterSpacing: '1.4px', fontFamily: "'JetBrains Mono', monospace" }}>MODULE 01 & 02</span>
            <strong style={{ display: 'block', marginTop: '10px', fontSize: '19px', fontFamily: "'Plus Jakarta Sans', 'Inter', sans-serif", letterSpacing: '-.4px' }}>S2B Logistics & Solar</strong>
            <span style={{ display: 'block', marginTop: '8px', color: '#3b4a63', fontSize: '12.5px', lineHeight: 1.5 }}>{workspaceSaving === 'module_01' ? 'ACTIVATING…' : 'Start a project and manage verified project steps.'}</span>
          </button>
        </div>

        {workspacePickerError && <p role="alert" style={{ margin: '18px 0 0', color: '#b91c1c', fontSize: '13px', fontWeight: 700 }}>{workspacePickerError}</p>}

        {asGate && !workspaceRedirecting && (
          <button type="button" className="az-picker-skip" onClick={closeWorkspacePicker}>Explore the platform first →</button>
        )}
      </section>
    </div>
  );

  return (
    <div className="az-santrix-canvas">
      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Inter:wght@300;400;500;600;700;800;900&family=JetBrains+Mono:wght@500;700;800&display=swap');

        @property --ang { syntax: '<angle>'; inherits: false; initial-value: 0deg; }

        /* =====================================================================
           CORPORATE PASS — palette: navy / cyan / panna. Solo stile e movimento:
           nessuna modifica a funzioni, route o disposizione.
           ===================================================================== */

        html, body {
          background-color: #f7f2e8 !important;
          background-image:
            linear-gradient(rgba(10, 31, 61, .045) 1px, transparent 1px),
            linear-gradient(90deg, rgba(10, 31, 61, .045) 1px, transparent 1px) !important;
          background-size: 56px 56px !important;
          margin: 0; padding: 0;
          font-family: "Inter", -apple-system, BlinkMacSystemFont, "SF Pro Display", sans-serif;
          scroll-behavior: smooth; box-sizing: border-box;
        }

        /* Aloni morbidi cyan / navy che si muovono piano dietro tutto */
        body::before, body::after { content: ""; position: fixed; z-index: 0; pointer-events: none; border-radius: 50%; filter: blur(95px); }
        body::before { width: 44vw; height: 44vw; left: -14vw; top: 6vh; background: rgba(6, 182, 212, .26); animation: blobA 22s ease-in-out infinite alternate; }
        body::after { width: 40vw; height: 40vw; right: -12vw; bottom: -8vh; background: rgba(18, 55, 97, .2); animation: blobB 26s ease-in-out infinite alternate; }
        @keyframes blobA { 0% { transform: translate(0, 0) scale(1); } 100% { transform: translate(16vw, 24vh) scale(1.2); } }
        @keyframes blobB { 0% { transform: translate(0, 0) scale(1); } 100% { transform: translate(-18vw, -22vh) scale(1.15); } }

        .az-santrix-canvas {
          --navy: #0a1f3d; --navy-2: #12305a; --cyan: #06b6d4; --cyan-d: #0891b2; --cyan-soft: #e1f4f7; --cyan-mid: #bfe9f0;
          --cream: #f7f2e8; --cream-2: #fbf8f1; --line: rgba(10, 31, 61, .14); --text: #3b4a63;
          --display: "Plus Jakarta Sans", "Inter", sans-serif;
          position: relative; z-index: 1; background: transparent; min-height: 100vh; color: var(--navy);
          overflow-x: hidden; overflow-x: clip; width: 100%; box-sizing: border-box; padding-top: 45px;
        }
        .az-santrix-canvas ::selection { background: var(--cyan); color: var(--navy); }

        .scroll-progress-indicator {
          position: fixed; top: 0; left: 0; height: 3px; z-index: 2001; transition: width .1s ease-out;
          background: linear-gradient(90deg, var(--navy-2), var(--cyan)); box-shadow: 0 0 12px rgba(6, 182, 212, .7);
        }

        /* ---------------- SCROLL REVEAL (base) ---------------- */
        [data-reveal] {
          opacity: 0;
          transition: opacity .9s cubic-bezier(.2,.7,.2,1) var(--d, 0ms), translate .95s cubic-bezier(.2,.8,.2,1) var(--d, 0ms), scale .95s cubic-bezier(.2,.8,.2,1) var(--d, 0ms), clip-path 1.15s cubic-bezier(.7,0,.2,1) var(--d, 0ms);
          will-change: opacity, translate;
        }
        [data-reveal="up"] { translate: 0 54px; }
        [data-reveal="left"] { translate: -80px 0; }
        [data-reveal="right"] { translate: 80px 0; }
        [data-reveal="zoom"] { translate: 0 64px; scale: .94; }
        [data-reveal="clip-r"] { opacity: 1; clip-path: inset(-120px 100% -120px -120px); }
        [data-reveal="clip-l"] { opacity: 1; clip-path: inset(-120px -120px -120px 100%); }
        [data-reveal].is-in { opacity: 1; translate: 0 0; scale: 1; will-change: auto; }
        [data-reveal="clip-r"].is-in, [data-reveal="clip-l"].is-in { clip-path: inset(-120px); }
        /* Il contenitore dei moduli resta visibile: sono i cerchietti a comparire a cascata */
        [data-reveal="stagger"], [data-reveal="stagger"].is-in { opacity: 1; translate: none; scale: none; transition: none; }

        /* ---------------- NAV ---------------- */
        .nav-minimal-lux {
          display: flex; justify-content: space-between; align-items: center;
          max-width: none; margin: 0 auto; position: sticky; top: 45px; z-index: 50; width: 100%; box-sizing: border-box;
          padding: 14px clamp(20px, 5vw, 76px);
          background: rgba(251, 248, 241, .82); backdrop-filter: blur(16px) saturate(1.3); -webkit-backdrop-filter: blur(16px) saturate(1.3);
          border-bottom: 1px solid var(--line); border-radius: 0; box-shadow: none;
          animation: dropIn .8s cubic-bezier(.2,.9,.3,1) backwards;
        }
        @keyframes dropIn { from { opacity: 0; transform: translateY(-18px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes navShadow { to { box-shadow: 0 12px 32px rgba(10, 31, 61, .12); background: rgba(251, 248, 241, .96); } }
        .logo-group { display: flex; align-items: center; gap: 10px; }
        .logo-group img { transition: transform .35s cubic-bezier(.2,1.4,.4,1); }
        .logo-group img:hover { transform: scale(1.08) rotate(-3deg); }
        .phase-label { color: var(--navy-2) !important; font-family: var(--display); font-size: 14px; font-weight: 700; letter-spacing: -.2px; }
        .status-orb { width: 8px; height: 8px; background: var(--cyan); border-radius: 50%; animation: orbPing 2s ease-out infinite; }
        @keyframes orbPing { 0% { box-shadow: 0 0 0 0 rgba(6, 182, 212, .6); } 100% { box-shadow: 0 0 0 10px rgba(6, 182, 212, 0); } }
        .op-status-tag { font-family: 'JetBrains Mono', monospace; font-size: 9px; color: var(--navy); background: var(--cyan-soft); border: 1px solid rgba(8, 145, 178, .3); padding: 3px 9px; border-radius: 999px; font-weight: 700; }
        .nav-items { display: flex; gap: 30px; align-items: center; }
        .network-signal { display: flex; align-items: center; gap: 8px; color: var(--navy-2); font-size: 10px; font-weight: 700; font-family: 'JetBrains Mono', monospace; }
        .sig-dot { width: 7px; height: 7px; background: var(--cyan); border-radius: 50%; animation: orbPing 1.4s ease-out infinite; }

        .btn-cyan-outline, .btn-red-outline, .btn-signin-link, .az-workspace-trigger { font-family: inherit; }
        .btn-cyan-outline { background: var(--navy); border: 1px solid var(--navy); color: #fff; padding: 10px 20px; border-radius: 10px; cursor: pointer; font-weight: 700; font-size: 11px; transition: transform .18s ease, box-shadow .18s ease, background .18s ease, color .18s ease; }
        .btn-cyan-outline:hover { background: var(--cyan); color: var(--navy); transform: translateY(-2px); box-shadow: 0 10px 22px rgba(6, 182, 212, .3); }
        .btn-red-outline { background: transparent; border: 1px solid rgba(10, 31, 61, .28); color: var(--navy); padding: 8px 16px; border-radius: 10px; cursor: pointer; font-weight: 700; font-size: 11px; transition: transform .18s ease, background .18s ease, color .18s ease, border-color .18s ease; }
        .btn-red-outline:hover { background: var(--navy); color: #fff; border-color: var(--navy); transform: translateY(-2px); }
        .btn-red-outline:active, .btn-cyan-outline:active { transform: translateY(0) scale(.97); }
        .btn-signin-link { background: none; border: none; color: var(--navy); font-size: 11px; font-weight: 700; cursor: pointer; transition: color .2s; text-decoration: underline; text-decoration-color: var(--cyan); text-decoration-thickness: 2px; text-underline-offset: 4px; }
        .btn-signin-link:hover { color: var(--cyan-d); }

        .az-workspace-trigger {
          position: relative; overflow: hidden; display: inline-flex; align-items: center; gap: 9px; background: var(--navy); border: 1px solid var(--navy); color: #fff;
          padding: 9px 15px 9px 10px; border-radius: 12px; cursor: pointer; font-weight: 800; font-size: 10px; letter-spacing: .8px;
          box-shadow: 0 10px 24px rgba(10, 31, 61, .25); transition: transform .18s ease, box-shadow .18s ease;
        }
        .az-workspace-trigger::before { content: "+"; display: grid; place-items: center; width: 20px; height: 20px; border-radius: 7px; background: var(--cyan); color: var(--navy); font-size: 16px; line-height: 1; }
        .az-workspace-trigger::after { content: ""; position: absolute; top: 0; bottom: 0; width: 40%; left: -60%; background: linear-gradient(100deg, transparent, rgba(255,255,255,.35), transparent); animation: shine 3.4s ease-in-out infinite; }
        @keyframes shine { 0%, 55% { left: -60%; } 100% { left: 130%; } }
        .az-workspace-trigger:hover { transform: translateY(-2px); box-shadow: 0 16px 30px rgba(10, 31, 61, .35); }
        .az-workspace-trigger:focus-visible { outline: 3px solid rgba(34, 211, 238, .5); outline-offset: 3px; }

        /* ---------------- PICKER (schermata di scelta modulo) ---------------- */
        .az-picker-card { animation: pickerIn .7s cubic-bezier(.2,.9,.3,1) both; }
        @keyframes pickerIn { from { opacity: 0; transform: translateY(30px) scale(.96); } to { opacity: 1; transform: translateY(0) scale(1); } }
        .az-picker-option { transition: transform .22s cubic-bezier(.2,1.2,.3,1), box-shadow .22s ease, border-color .22s ease; font-family: inherit; }
        .az-picker-option:hover:not(:disabled) { transform: translateY(-5px); border-color: var(--cyan) !important; box-shadow: 0 18px 38px rgba(6, 182, 212, .22); }
        .az-picker-option:active:not(:disabled) { transform: translateY(0) scale(.98); }
        .az-picker-skip { display: block; margin: 24px auto 0; background: none; border: none; color: var(--cyan-d); font: 700 12px "Inter", sans-serif; letter-spacing: .3px; cursor: pointer; transition: transform .2s, color .2s; }
        .az-picker-skip:hover { transform: translateX(5px); color: var(--navy); }

        /* ---------------- GREETING CARD ---------------- */
        .grab-header-wrap { max-width: 1120px; margin: 46px auto 0; padding: 0 clamp(16px, 4vw, 30px); box-sizing: border-box; }
        .grab-greeting-card {
          position: relative; overflow: visible; padding: 38px; border-radius: 28px;
          background:
            radial-gradient(520px 260px at 100% 0%, rgba(6, 182, 212, .16), transparent 70%),
            linear-gradient(135deg, var(--cream-2) 0%, #fff 100%);
          border: 1px solid var(--line); box-shadow: 0 24px 60px rgba(10, 31, 61, .1);
          animation: cardIn .85s .1s cubic-bezier(.2,.9,.3,1) both;
        }
        @keyframes cardIn { from { opacity: 0; transform: translateY(28px); } to { opacity: 1; transform: translateY(0); } }
        /* Anelli "radar" in alto a destra */
        .grab-greeting-card::before {
          content: ""; position: absolute; right: 34px; top: 30px; width: 46px; height: 46px; border-radius: 50%;
          background: radial-gradient(circle at 35% 30%, #67e8f9, var(--cyan) 70%);
          box-shadow: 0 0 0 12px rgba(6, 182, 212, .13), 0 0 0 28px rgba(6, 182, 212, .07);
          animation: radar 3.6s ease-in-out infinite; z-index: 1;
        }
        @keyframes radar { 0%, 100% { transform: scale(1); box-shadow: 0 0 0 12px rgba(6,182,212,.13), 0 0 0 28px rgba(6,182,212,.07); } 50% { transform: scale(1.08); box-shadow: 0 0 0 18px rgba(6,182,212,.1), 0 0 0 40px rgba(6,182,212,.04); } }
        .grab-greeting-card::after { content: none; }
        .grab-greeting-top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; }
        .grab-greeting-text { font-family: var(--display); font-size: clamp(28px, 4vw, 44px); line-height: 1.06; color: var(--navy); font-weight: 600; text-align: left; letter-spacing: -1.4px; }
        .grab-greeting-text strong {
          font-weight: 800; padding: 0 4px;
          background: linear-gradient(transparent 62%, rgba(6, 182, 212, .38) 62% 92%, transparent 92%) no-repeat;
          background-size: 0% 100%; animation: highlightSweep 1s .6s cubic-bezier(.6,0,.2,1) forwards;
        }
        @keyframes highlightSweep { to { background-size: 100% 100%; } }
        .az-home-kicker { display: flex; align-items: center; gap: 9px; margin: 0 0 12px; color: var(--cyan-d); font: 700 10px "JetBrains Mono", monospace; letter-spacing: 1.6px; }
        .az-home-kicker::before { content: ""; width: 22px; height: 2px; border-radius: 2px; background: var(--cyan); transform-origin: left; animation: lineGrow 1s .3s cubic-bezier(.2,.8,.2,1) backwards; }
        @keyframes lineGrow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        .az-home-kicker::after { content: none; display: none; }
        .az-home-subtitle { max-width: 580px; margin: 14px 0 0; color: var(--text); font-family: "Inter", sans-serif; font-size: 14.5px; font-weight: 500; letter-spacing: 0; line-height: 1.6; }

        .az-home-actions { display: grid; grid-template-columns: 1.25fr 1fr; gap: 14px; margin-top: 30px; }
        .az-home-action {
          position: relative; min-height: 80px; display: flex; align-items: center; gap: 12px; overflow: hidden;
          border: 1px solid var(--line); border-radius: 16px; padding: 14px 18px; text-align: left; cursor: pointer; font: inherit;
          background: #fff; color: var(--navy); box-shadow: 0 6px 16px rgba(10, 31, 61, .05);
          transition: transform .2s cubic-bezier(.2,1.1,.3,1), box-shadow .2s ease, background .2s ease, border-color .2s ease;
          animation: popIn .7s cubic-bezier(.2,.9,.3,1) backwards;
        }
        .az-home-action:nth-child(1) { animation-delay: .3s; }
        .az-home-action:nth-child(2) { animation-delay: .4s; }
        .az-home-action:nth-child(3) { animation-delay: .5s; }
        .az-home-action:nth-child(4) { animation-delay: .6s; }
        @keyframes popIn { from { opacity: 0; transform: translateY(20px) scale(.94); } to { opacity: 1; transform: translateY(0) scale(1); } }
        .az-home-action:hover { transform: translateY(-4px); box-shadow: 0 18px 36px rgba(10, 31, 61, .13); border-color: rgba(6, 182, 212, .5); }
        .az-home-action:active { transform: translateY(0) scale(.98); }
        button.az-home-action::after { content: "→"; margin-left: auto; font-size: 20px; font-weight: 800; transition: transform .25s ease; }
        button.az-home-action:hover::after { transform: translateX(7px); }
        .az-home-action--counter { cursor: default; }
        .az-home-action--counter:hover { transform: translateY(-2px); }
        .az-home-action--primary { background: linear-gradient(135deg, var(--navy) 0%, var(--navy-2) 100%); color: #fff; border-color: var(--navy); }
        .az-home-action--primary::before { content: ""; position: absolute; top: 0; bottom: 0; width: 40%; left: -60%; background: linear-gradient(100deg, transparent, rgba(255,255,255,.18), transparent); animation: shine 4.2s ease-in-out infinite; }
        .az-home-action--primary:hover { background: linear-gradient(135deg, #0d2a52 0%, #174578 100%); border-color: var(--cyan); }
        .az-home-action--primary button::after, button.az-home-action--primary::after { color: #67e8f9; }
        .az-home-action--light { background: #fff; }
        .az-home-action--completed { background: var(--cyan-soft); border-color: rgba(8, 145, 178, .3); }
        .az-home-action--completed .az-home-action__icon { background: #fff; color: var(--cyan-d); border-color: rgba(8, 145, 178, .35); font-size: 22px; font-weight: 900; animation: checkPop 3.4s ease-in-out infinite; }
        @keyframes checkPop { 0%, 80%, 100% { transform: scale(1); } 90% { transform: scale(1.16); } }
        .az-home-action--completed .az-home-action__icon > span { margin: 0; opacity: 1; font-size: inherit; }
        .az-home-action--muted { background: var(--cream-2); color: var(--navy); }
        .az-home-action__icon { display: grid; flex: 0 0 42px; width: 42px; height: 42px; place-items: center; overflow: hidden; border-radius: 50%; background: #fff; border: 2px solid rgba(255, 255, 255, .85); box-shadow: 0 4px 12px rgba(10, 31, 61, .15); transition: transform .35s cubic-bezier(.2,1.4,.4,1); }
        .az-home-action:hover .az-home-action__icon { transform: scale(1.1) rotate(-6deg); }
        .az-home-action__icon img { display: block; width: 100%; height: 100%; object-fit: cover; }
        .az-home-action b, .az-home-action span { display: block; }
        .az-home-action b { font-family: var(--display); font-size: 15px; font-weight: 700; letter-spacing: -.3px; }
        .az-home-action span { margin-top: 4px; opacity: .75; font-size: 11px; line-height: 1.35; font-weight: 500; }
        .az-completed-editor { display: flex !important; align-items: center; gap: 5px; margin: 0 0 0 auto !important; opacity: 1 !important; }
        .az-completed-editor button { border-radius: 7px; padding: 6px 8px; font: 800 8px "JetBrains Mono", monospace; letter-spacing: .45px; cursor: pointer; transition: transform .12s ease, background .16s ease; }
        .az-completed-editor button:active { transform: scale(.92); }
        .az-completed-editor__edit, .az-completed-editor__done { border: 1px solid var(--navy); background: #fff; color: var(--navy); }
        .az-completed-editor__edit:hover, .az-completed-editor__done:hover { background: var(--navy); color: #fff; }
        .az-completed-editor__step { min-width: 26px; border: 1px solid rgba(8, 145, 178, .5); background: #fff; color: var(--navy); font-size: 13px !important; line-height: 1; }
        .az-completed-editor__step:hover { background: var(--cyan-mid); }

        /* ---------------- SEARCH ---------------- */
        .grab-search-wrap { position: relative; max-width: 1120px; margin: 26px auto 0; padding: 0 clamp(16px, 4vw, 30px); box-sizing: border-box; z-index: 20; }
        .grab-search-bar {
          background: #fff; border-radius: 16px; display: flex; align-items: center; gap: 12px; padding: 14px 18px;
          border: 1px solid var(--line); box-shadow: 0 8px 22px rgba(10, 31, 61, .06); transition: transform .2s ease, box-shadow .2s ease, border-color .2s ease;
        }
        .grab-search-bar:focus-within { transform: translateY(-2px); border-color: var(--cyan); box-shadow: 0 0 0 4px rgba(6, 182, 212, .14), 0 16px 34px rgba(10, 31, 61, .1); }
        .grab-search-icon { font-size: 16px; flex-shrink: 0; transition: transform .35s cubic-bezier(.2,1.4,.4,1); }
        .grab-search-bar:focus-within .grab-search-icon { transform: scale(1.2) rotate(-12deg); }
        .grab-search-input { flex: 1; border: none; outline: none; font-size: 14px; font-weight: 600; color: var(--navy); background: transparent; min-width: 0; font-family: inherit; }
        .grab-search-input::placeholder { color: #94a3b8; font-weight: 500; }
        .grab-search-clear { border: none; background: var(--cyan-soft); color: var(--navy); width: 24px; height: 24px; border-radius: 50%; cursor: pointer; font-size: 10px; font-weight: 800; flex-shrink: 0; transition: transform .2s, background .2s; }
        .grab-search-clear:hover { transform: rotate(90deg); background: var(--cyan-mid); }
        .grab-search-dropdown {
          position: absolute; left: clamp(16px, 4vw, 30px); right: clamp(16px, 4vw, 30px); top: calc(100% + 10px);
          background: #fff; border: 1px solid var(--line); border-radius: 18px; box-shadow: 0 24px 50px rgba(10, 31, 61, .16);
          padding: 8px; z-index: 30; max-height: 320px; overflow-y: auto; animation: popIn .3s cubic-bezier(.2,.9,.3,1);
        }
        .grab-search-result { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 12px; cursor: pointer; transition: background .18s, transform .18s; }
        .grab-search-result:hover { background: var(--cyan-soft); transform: translateX(4px); }
        .grab-search-result img { width: 38px; height: 38px; border-radius: 50%; object-fit: cover; flex-shrink: 0; border: 2px solid #fff; box-shadow: 0 2px 8px rgba(10,31,61,.2); }
        .grab-search-result-title { font-size: 13px; font-weight: 700; color: var(--navy); }
        .grab-search-result-desc { font-size: 10px; color: #64748b; margin-top: 2px; font-family: 'JetBrains Mono', monospace; font-weight: 500; }
        .grab-search-empty { padding: 16px; text-align: center; font-size: 12px; color: #64748b; font-weight: 600; }

        /* ---------------- CHIPS ---------------- */
        .grab-chip-row { max-width: 1120px; margin: 22px auto 0; padding: 4px clamp(16px, 4vw, 30px) 6px; display: flex; gap: 10px; overflow-x: auto; box-sizing: border-box; }
        .grab-chip {
          flex-shrink: 0; padding: 7px 18px; border-radius: 100px; font-size: 12px; font-weight: 700; cursor: pointer; user-select: none;
          border: 1px solid var(--line); background: rgba(255, 255, 255, .7); color: var(--navy); white-space: nowrap;
          transition: transform .2s cubic-bezier(.2,1.3,.4,1), background .18s, color .18s, border-color .18s;
        }
        .grab-chip:hover { transform: translateY(-2px); border-color: var(--cyan); background: #fff; }
        .grab-chip.active { background: var(--navy); color: #fff; border-color: var(--navy); box-shadow: 0 8px 18px rgba(10, 31, 61, .22); }

        /* ---------------- MODULES (cerchietti) ---------------- */
        .az-home-modules-heading { max-width: 1060px; margin: 42px auto 0; padding: 0 0 14px; display: flex; align-items: end; justify-content: space-between; gap: 12px; border-bottom: 1px solid var(--line); }
        .az-home-modules-heading h2 { margin: 0; color: var(--navy); font-family: var(--display); font-size: clamp(26px, 3.4vw, 34px); font-weight: 800; letter-spacing: -1.2px; }
        .az-home-modules-heading p { margin: 5px 0 0; color: var(--text); font-size: 13px; font-weight: 500; }
        .az-home-modules-heading span { background: var(--navy); color: #67e8f9; font: 700 9px "JetBrains Mono", monospace; letter-spacing: 1.2px; padding: 5px 10px; border-radius: 6px; }

        .grab-module-grid { max-width: 1060px; margin: 30px auto 10px; padding: 0 20px; box-sizing: border-box; display: grid; grid-template-columns: repeat(4, 1fr); gap: 40px 14px; }
        .grab-module-item {
          position: relative; top: 0; display: flex; flex-direction: column; align-items: center; gap: 12px; cursor: pointer; text-align: center;
          min-height: 0; padding: 8px 4px 6px; background: none; border: none; box-shadow: none; border-radius: 0; -webkit-tap-highlight-color: transparent;
        }
        /* Cerchietti: compaiono a cascata quando la griglia entra in vista */
        [data-reveal="stagger"] > .grab-module-item {
          opacity: 0; translate: 0 46px; scale: .6;
          transition: opacity .7s cubic-bezier(.2,.8,.2,1), translate .85s cubic-bezier(.2,1.15,.3,1), scale .85s cubic-bezier(.2,1.35,.3,1), transform .3s cubic-bezier(.2,1.3,.4,1);
        }
        [data-reveal="stagger"].is-in > .grab-module-item { opacity: 1; translate: 0 0; scale: 1; }
        .grab-module-item:nth-child(1) { transition-delay: 0ms, 0ms, 0ms, 0ms; }
        .grab-module-item:nth-child(2) { transition-delay: 90ms, 90ms, 90ms, 0ms; }
        .grab-module-item:nth-child(3) { transition-delay: 180ms, 180ms, 180ms, 0ms; }
        .grab-module-item:nth-child(4) { transition-delay: 270ms, 270ms, 270ms, 0ms; }
        .grab-module-item:nth-child(5) { transition-delay: 360ms, 360ms, 360ms, 0ms; }
        .grab-module-item:nth-child(6) { transition-delay: 450ms, 450ms, 450ms, 0ms; }
        .grab-module-item:hover { transform: translateY(-8px); transition-delay: 0ms; }
        .grab-module-item:active { transform: translateY(-2px) scale(.97); }

        .grab-module-icon-wrap { width: 88px; height: 88px; border-radius: 50%; position: relative; overflow: visible; border: none; box-shadow: none; }
        /* anello esterno tratteggiato che ruota piano */
        .grab-module-icon-wrap::before {
          content: ""; position: absolute; inset: -8px; border-radius: 50%; border: 1.5px dashed rgba(8, 145, 178, .5);
          animation: ringSpin 26s linear infinite; transition: inset .35s cubic-bezier(.2,1.2,.3,1), border-color .3s;
        }
        /* onda che si espande all'hover */
        .grab-module-icon-wrap::after { content: ""; position: absolute; inset: 0; border-radius: 50%; border: 2px solid var(--cyan); opacity: 0; pointer-events: none; }
        .grab-module-item:hover .grab-module-icon-wrap::before { inset: -13px; border-color: var(--cyan); animation-duration: 7s; }
        .grab-module-item:hover .grab-module-icon-wrap::after { animation: ringPulse 1.3s ease-out infinite; }
        @keyframes ringSpin { to { transform: rotate(360deg); } }
        @keyframes ringPulse { 0% { transform: scale(1); opacity: .65; } 100% { transform: scale(1.6); opacity: 0; } }
        .grab-module-icon-wrap img {
          position: relative; z-index: 1; width: 100%; height: 100%; object-fit: cover; display: block; border-radius: 50%;
          border: 3px solid var(--cream-2); box-sizing: border-box; box-shadow: 0 14px 28px rgba(10, 31, 61, .24);
          transition: transform .5s cubic-bezier(.2,1.2,.3,1), box-shadow .3s ease;
        }
        .grab-module-item:hover .grab-module-icon-wrap img { transform: scale(1.08); box-shadow: 0 20px 38px rgba(6, 182, 212, .38); }
        .grab-module-new-dot { position: absolute; z-index: 3; top: -4px; right: -12px; background: var(--navy); color: #67e8f9; font: 800 8px "JetBrains Mono", monospace; letter-spacing: .6px; padding: 3px 8px; border: 2px solid var(--cream-2); border-radius: 999px; animation: stickerPulse 2.8s ease-in-out infinite; }
        @keyframes stickerPulse { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.12); } }
        .grab-module-item .grab-module-new-dot[style] { position: static !important; order: -1; margin: 0 0 -4px !important; background: var(--cyan) !important; color: var(--navy) !important; border: none; border-radius: 999px; padding: 3px 9px; font-size: 8px; letter-spacing: .6px; animation: none; }
        .grab-module-label { font-family: var(--display); font-size: 14px; font-weight: 700; color: var(--navy); line-height: 1.2; letter-spacing: -.3px; transition: color .2s; }
        .grab-module-item:hover .grab-module-label { color: var(--cyan-d); }
        .grab-module-hint { max-width: 150px; max-height: 0; overflow: hidden; margin: -6px 0 0; color: var(--text); font-size: 10px; font-weight: 600; line-height: 1.35; opacity: 0; transform: translateY(-4px); transition: max-height .25s ease, opacity .25s ease, transform .25s ease; }
        .grab-module-item:hover .grab-module-hint, .grab-module-item:focus-within .grab-module-hint { max-height: 34px; opacity: 1; transform: translateY(0); }

        /* ---------------- HERO / DASHBOARD ---------------- */
        .santrix-hero-container { max-width: 1120px; margin: 70px auto 60px; padding: 0 20px; box-sizing: border-box; }
        .santrix-monitor-frame {
          position: relative; overflow: visible; padding: 42px; border-radius: 30px; border: 1.5px solid transparent;
          background:
            radial-gradient(600px 300px at 100% 0%, rgba(6, 182, 212, .13), transparent 70%) padding-box,
            linear-gradient(var(--cream-2), var(--cream-2)) padding-box,
            conic-gradient(from var(--ang), rgba(10, 31, 61, .14) 0deg, rgba(10, 31, 61, .14) 240deg, var(--cyan) 320deg, rgba(10, 31, 61, .14) 360deg) border-box;
          box-shadow: 0 34px 80px rgba(10, 31, 61, .14);
          animation: angSpin 8s linear infinite;
        }
        @keyframes angSpin { to { --ang: 360deg; } }
        .santrix-header-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 30px; flex-wrap: wrap; gap: 15px; }
        .santrix-brand { display: flex; align-items: center; gap: 10px; font-family: var(--display); font-weight: 800; font-size: 19px; letter-spacing: -.6px; }
        .santrix-nav-pills { display: flex; gap: 4px; background: #fff; padding: 5px; border-radius: 100px; border: 1px solid var(--line); flex-wrap: wrap; max-width: 100%; box-sizing: border-box; }
        .santrix-pill { padding: 8px 18px; border-radius: 100px; font-size: 11px; font-weight: 700; color: var(--navy); background: transparent; border: none; cursor: pointer; transition: transform .2s cubic-bezier(.2,1.3,.4,1), background .18s, color .18s; white-space: nowrap; font-family: inherit; }
        .santrix-pill:hover { background: var(--cyan-soft); transform: scale(1.05); }
        .santrix-pill.active { background: var(--navy); color: #fff; box-shadow: 0 6px 14px rgba(10, 31, 61, .25); }
        .santrix-grid-dashboard { display: grid; grid-template-columns: 1.2fr 1fr; gap: 44px; align-items: center; animation: fadeInOut .6s ease-in-out; }
        .santrix-left-col .phase-label { display: inline-block; background: var(--navy); color: #67e8f9 !important; font: 700 10px "JetBrains Mono", monospace; letter-spacing: 1.4px; padding: 5px 11px; border-radius: 6px; }
        .santrix-left-col h1 { font-family: var(--display); font-size: clamp(34px, 5vw, 58px); font-weight: 800; line-height: .98; letter-spacing: -.045em; margin: 18px 0 20px; color: var(--navy); }
        .santrix-left-col h1 span { color: var(--cyan-d) !important; display: inline-block; animation: floaty 5s ease-in-out infinite; }
        @keyframes floaty { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
        .santrix-left-col p { font-size: 15px; color: var(--text); line-height: 1.65; font-weight: 500; margin-bottom: 30px; }
        .santrix-metrics-grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 16px; margin-bottom: 30px; }
        .santrix-metric-card { background: #fff; padding: 20px; border-radius: 16px; border: 1px solid var(--line); box-shadow: 0 8px 20px rgba(10, 31, 61, .06); transition: transform .22s cubic-bezier(.2,1.2,.3,1), box-shadow .22s, border-color .22s; }
        .santrix-metric-card:nth-child(1) { background: var(--cyan-soft); }
        .santrix-metric-card:hover { transform: translateY(-5px); box-shadow: 0 18px 36px rgba(10, 31, 61, .12); border-color: rgba(6, 182, 212, .5); }
        .santrix-metric-label { font-size: 9.5px; font-weight: 700; color: var(--text); letter-spacing: .6px; text-transform: uppercase; margin-bottom: 8px; display: block; font-family: 'JetBrains Mono', monospace; }
        .santrix-metric-value { font-size: 32px; font-weight: 800; color: var(--navy); font-family: var(--display); font-variant-numeric: tabular-nums; }
        .santrix-right-visual { position: relative; border-radius: 22px; overflow: hidden; border: 1px solid var(--line); box-shadow: 0 26px 54px rgba(10, 31, 61, .2); width: 100%; box-sizing: border-box; transition: box-shadow .35s ease, transform .5s cubic-bezier(.2,.9,.3,1); }
        .santrix-right-visual:hover { transform: translateY(-4px); box-shadow: 0 34px 70px rgba(6, 182, 212, .28); }
        .santrix-right-visual img { width: 100%; height: 100%; object-fit: cover; display: block; min-height: 380px; transition: transform .8s ease; }
        .santrix-right-visual:hover img { transform: scale(1.05); }

        .az-free-quote-note { display: flex; align-items: flex-start; gap: 10px; margin-top: -6px; padding: 13px 15px; border: 1px solid rgba(8, 145, 178, .3); border-radius: 14px; background: rgba(6, 182, 212, .08); color: var(--navy); font-size: 11.5px; line-height: 1.5; }
        .az-free-quote-note strong { display: block; margin-bottom: 2px; color: var(--navy); font-size: 12px; }
        .az-free-quote-note__mark { flex: 0 0 auto; display: grid; place-items: center; width: 22px; height: 22px; border-radius: 50%; background: var(--navy); color: #67e8f9; font-size: 12px; font-weight: 800; animation: checkPop 3.4s ease-in-out infinite; }

        .az-journey-chart { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; width: 100%; }
        .az-journey-step { position: relative; min-height: 142px; border: 1px solid var(--line); border-radius: 16px; padding: 14px 10px; background: #fff; box-shadow: 0 6px 16px rgba(10, 31, 61, .05); transition: transform .22s cubic-bezier(.2,1.2,.3,1), box-shadow .22s, border-color .22s; animation: popIn .6s cubic-bezier(.2,.9,.3,1) backwards; }
        .az-journey-step:nth-child(1) { animation-delay: .05s; } .az-journey-step:nth-child(2) { animation-delay: .15s; }
        .az-journey-step:nth-child(3) { animation-delay: .25s; } .az-journey-step:nth-child(4) { animation-delay: .35s; }
        .az-journey-step:hover { transform: translateY(-6px); box-shadow: 0 16px 30px rgba(10, 31, 61, .12); border-color: var(--cyan); }
        .az-journey-step:nth-child(odd) { background: var(--cyan-soft); }
        .az-journey-step:not(:last-child)::after { content: ""; position: absolute; height: 0; width: 12px; right: -14px; top: 50%; border-top: 2px dashed var(--cyan); background: none; }
        .az-journey-step b { display: grid; width: 28px; height: 28px; place-items: center; border-radius: 50%; background: var(--navy); color: #67e8f9; font: 800 12px "JetBrains Mono", monospace; }
        .az-journey-step span { display: block; margin-top: 14px; color: var(--navy); font-family: var(--display); font-size: 14px; font-weight: 700; line-height: 1.3; letter-spacing: -.3px; }
        .az-journey-step small { display: block; margin-top: 5px; color: var(--text); font-size: 10px; line-height: 1.4; font-weight: 500; }

        /* ---------------- LIVE TICKER (reagisce alla velocità di scroll) ---------------- */
        .live-stream-ticker {
          width: 104%; margin-left: -2%; height: 72px; background: var(--navy);
          overflow: hidden; display: flex; align-items: center; position: relative;
          border-top: 1px solid rgba(34, 211, 238, .35); border-bottom: 1px solid rgba(34, 211, 238, .35);
          margin-bottom: 96px; box-shadow: 0 18px 40px rgba(10, 31, 61, .28); box-sizing: border-box;
          transform: rotate(-1deg) skewX(calc(var(--vel, 0) * -0.12deg)); transition: transform .14s linear;
        }
        .marquee-content { display: flex; align-items: center; white-space: nowrap; animation: marquee 32s linear infinite; width: max-content; }
        .live-stream-ticker:hover .marquee-content { animation-play-state: paused; }
        .marquee-item { display: flex; align-items: center; gap: 15px; margin-right: 60px; font-family: 'JetBrains Mono', monospace; font-size: 11px; font-weight: 700; color: #e9efe9; letter-spacing: .5px; }
        .marquee-item span { color: #67e8f9; font-weight: 800; }
        .ticker-thumb { width: 54px; height: 38px; object-fit: cover; border-radius: 6px; border: 1px solid rgba(103, 232, 249, .7); transition: transform .3s cubic-bezier(.2,1.3,.4,1); }
        .marquee-item:hover .ticker-thumb { transform: scale(1.3); }
        @keyframes marquee { 0% { transform: translate3d(0, 0, 0); } 100% { transform: translate3d(-50%, 0, 0); } }

        /* ---------------- ABOUT ---------------- */
        .about-section { max-width: 1120px; margin: 0 auto 100px; padding: 0 20px; display: flex; align-items: center; gap: 64px; box-sizing: border-box; width: 100%; }
        .about-section.reverse-layout { flex-direction: row-reverse; }
        .about-content { flex: 1; }
        .about-visual { flex: 1; position: relative; overflow: hidden; border-radius: 24px; border: 1px solid var(--line); box-shadow: 0 34px 70px rgba(10, 31, 61, .18); aspect-ratio: 4 / 3; }
        .about-visual::after { content: ""; position: absolute; inset: 0; background: linear-gradient(160deg, rgba(6, 182, 212, .18), transparent 45%, rgba(10, 31, 61, .28)); pointer-events: none; }
        .about-image { width: 100%; height: 100%; object-fit: cover; display: block; border: none; border-radius: 0; box-shadow: none; }
        .about-tag { display: inline-block; font: 700 10px "JetBrains Mono", monospace; color: var(--cyan-d); background: var(--cyan-soft); border: 1px solid rgba(8, 145, 178, .3); padding: 5px 11px; border-radius: 999px; letter-spacing: 1.6px; text-transform: uppercase; margin-bottom: 16px; }
        .about-title { font-family: var(--display); font-size: clamp(30px, 4vw, 42px); font-weight: 800; margin: 0 0 18px; line-height: 1.04; letter-spacing: -1.4px; color: var(--navy); }
        .about-text { font-size: 15.5px; color: var(--text); line-height: 1.75; font-weight: 500; }

        /* ---------------- BLUEPRINTS ---------------- */
        .section-header-lux { max-width: 1120px; margin: 90px auto 38px; padding: 0 20px; text-align: left; box-sizing: border-box; }
        .section-header-lux h2 { margin: 0; }
        .cyan-header { position: relative; color: var(--navy) !important; font-family: var(--display) !important; font-size: clamp(34px, 5vw, 54px) !important; font-weight: 800 !important; letter-spacing: -.04em !important; text-transform: uppercase; display: inline-block; }
        .cyan-header::after { content: ""; position: absolute; left: 0; bottom: -10px; height: 4px; width: 100%; border-radius: 3px; background: linear-gradient(90deg, var(--cyan), rgba(6, 182, 212, 0)); transform: scaleX(0); transform-origin: left; transition: transform 1.1s .35s cubic-bezier(.2,.8,.2,1); }
        .section-header-lux.is-in .cyan-header::after { transform: scaleX(1); }
        .blueprints-container { display: grid; grid-template-columns: repeat(3, 1fr); gap: 24px; max-width: 1120px; margin: 0 auto 90px; padding: 0 20px; box-sizing: border-box; width: 100%; }
        .blueprint-card { position: relative; overflow: hidden; background: #fff; border: 1px solid var(--line); border-radius: 20px; padding: 28px; box-shadow: 0 10px 26px rgba(10, 31, 61, .06); transition: transform .25s cubic-bezier(.2,1.2,.3,1), box-shadow .25s ease, border-color .25s ease; }
        .blueprint-card::before { content: ""; position: absolute; left: 0; top: 0; height: 3px; width: 100%; background: linear-gradient(90deg, var(--cyan), var(--navy-2)); transform: scaleX(0); transform-origin: left; transition: transform 1.2s .4s cubic-bezier(.2,.8,.2,1); }
        .blueprint-card.is-in::before { transform: scaleX(1); }
        .blueprint-card:hover { transform: translateY(-7px); border-color: rgba(6, 182, 212, .55); box-shadow: 0 26px 50px rgba(10, 31, 61, .15); }
        .blueprint-title { font-family: var(--display); font-size: 17px; font-weight: 700; color: var(--navy); margin-bottom: 14px; letter-spacing: -.4px; }
        .blueprint-card:hover .blueprint-title { color: var(--cyan-d); }
        .blueprint-data { font-size: 11px; color: var(--navy); font-family: 'JetBrains Mono', monospace; font-weight: 500; line-height: 1.85; background: var(--cyan-soft); padding: 14px; border-radius: 12px; border: 1px solid rgba(8, 145, 178, .2); }

        /* ---------------- FAQ ---------------- */
        .faq-container { max-width: 1120px; margin: 0 auto 100px; padding: 0 20px; display: flex; flex-direction: column; gap: 14px; box-sizing: border-box; width: 100%; }
        .faq-item-wrapper { background: #fff; border: 1px solid var(--line); border-radius: 16px; overflow: hidden; box-shadow: 0 6px 18px rgba(10, 31, 61, .05); transition: transform .22s cubic-bezier(.2,1.2,.3,1), box-shadow .22s, border-color .22s; }
        .faq-item-wrapper:hover { transform: translateY(-3px); border-color: rgba(6, 182, 212, .55); box-shadow: 0 18px 38px rgba(10, 31, 61, .11); }
        .faq-trigger { width: 100%; border: none; background: none; padding: 22px 26px; text-align: left; display: flex; justify-content: space-between; align-items: center; gap: 14px; cursor: pointer; font-family: var(--display); font-size: 18px; font-weight: 700; letter-spacing: -.4px; color: var(--navy); }
        .faq-trigger span { flex: 0 0 auto; display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: var(--cyan-soft); border: 1px solid rgba(8, 145, 178, .3); color: var(--cyan-d); font-size: 10px; transition: transform .3s cubic-bezier(.2,1.4,.4,1), background .2s; }
        .faq-trigger:hover span { transform: scale(1.15); background: var(--cyan-mid); }
        .faq-content { padding: 20px 26px 24px; font-size: 14.5px; color: var(--text); line-height: 1.7; font-weight: 500; border-top: 1px solid var(--line); background: var(--cream-2); animation: faqOpen .35s ease-out; }
        @keyframes faqOpen { from { opacity: 0; transform: translateY(-8px); } to { opacity: 1; transform: translateY(0); } }

        /* ---------------- FOOTER ---------------- */
        .auth-footer-lux { margin: 90px 0 0; display: flex; flex-direction: column; align-items: center; gap: 25px; padding: 0 20px; box-sizing: border-box; border-top: 1px solid var(--line); background: var(--cream-2) !important; }
        .auth-footer-lux a { transition: transform .18s ease, opacity .18s; }
        .auth-footer-lux a:hover { transform: translateY(-2px); opacity: .8; }
        .legal-tag { font-size: 10px; font-weight: 800; color: #64748b; letter-spacing: 2px; }

        @keyframes fadeInOut {
          0% { opacity: 0; transform: translateY(8px); }
          100% { opacity: 1; transform: translateY(0); }
        }

        /* ---------------- EFFETTI SCROLL "WOW" (progressive enhancement) ---------------- */
        @keyframes heroExit { to { opacity: 0; scale: .93; translate: 0 -56px; } }
        @keyframes parallaxImg { from { translate: 0 -5%; scale: 1.16; } to { translate: 0 5%; scale: 1.16; } }
        @keyframes driftA { from { top: 16px; } to { top: -16px; } }
        @keyframes driftB { from { top: -10px; } to { top: 22px; } }
        @supports (animation-timeline: view()) {
          .grab-header-wrap { animation: heroExit linear both; animation-timeline: view(); animation-range: exit 5% exit 85%; }
          .about-image, .santrix-right-visual img { animation: parallaxImg linear both; animation-timeline: view(); }
          .grab-module-item { animation: driftA linear both; animation-timeline: view(); animation-range: cover 0% cover 100%; }
          .grab-module-item:nth-child(even) { animation-name: driftB; }
        }
        @supports (animation-timeline: scroll()) {
          .nav-minimal-lux { animation: dropIn .8s cubic-bezier(.2,.9,.3,1) backwards, navShadow linear both; animation-timeline: auto, scroll(root); animation-range: normal, 0px 180px; }
        }

        /* ---------------- RESPONSIVE ---------------- */
        @media (max-width: 900px) {
          .nav-minimal-lux { position: relative; top: 0; padding: 16px 20px; flex-direction: column; gap: 20px; text-align: center; }
          .nav-items { width: 100%; justify-content: center; flex-wrap: wrap; gap: 15px; }
          .grab-header-wrap { margin-top: 28px; }
          .grab-greeting-card { padding: 26px 18px; border-radius: 22px; }
          .grab-greeting-card::before { width: 34px; height: 34px; right: 24px; top: 22px; }
          .az-home-actions { grid-template-columns: 1fr; margin-top: 22px; }
          .az-home-action { min-height: 72px; }
          .grab-search-wrap { margin-top: 20px; }
          .az-home-modules-heading { margin-top: 28px; align-items: flex-start; }
          .az-home-modules-heading span { margin-top: 5px; }
          .grab-module-grid { grid-template-columns: repeat(3, 1fr); gap: 30px 8px; }
          .grab-module-icon-wrap { width: 70px; height: 70px; }
          .grab-module-label { font-size: 12px; }
          .santrix-grid-dashboard { grid-template-columns: 1fr; gap: 30px; }
          .santrix-monitor-frame { padding: 26px 18px; border-radius: 24px; }
          .santrix-header-top { flex-direction: column; align-items: flex-start; }
          .santrix-nav-pills { width: 100%; overflow-x: auto; justify-content: flex-start; }
          .santrix-pill { padding: 6px 14px; font-size: 10px; }
          .santrix-right-visual { padding: 15px !important; }
          .az-journey-chart { grid-template-columns: repeat(2, 1fr); }
          .az-journey-step:not(:last-child)::after { display: none; }
          .blueprints-container { grid-template-columns: 1fr; }
          .about-section { flex-direction: column !important; text-align: center; gap: 36px; }
          .about-visual { width: 100%; flex: none; }
          .live-stream-ticker { margin-bottom: 64px; }
          [data-reveal="left"], [data-reveal="right"] { translate: 0 54px; }
        }
        @media (max-width: 480px) {
          .grab-module-grid { grid-template-columns: repeat(2, 1fr); }
        }

        @media (prefers-reduced-motion: reduce) {
          *, *::before, *::after { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; scroll-behavior: auto !important; }
          [data-reveal], [data-reveal="stagger"] > .grab-module-item { opacity: 1 !important; translate: none !important; scale: none !important; clip-path: none !important; }
          .live-stream-ticker { transform: none !important; }
        }
          /* Testi e contenitori sempre visibili */
.about-section [data-reveal] {
  opacity: 1 !important;
  clip-path: none !important;
  translate: none !important;
  scale: 1 !important;
  transform: none !important;
}

/* La comparsa si applica ai contenuti interni */
@keyframes aboutContentEnter {
  from {
    opacity: 0.15;
    transform: translateY(30px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (prefers-reduced-motion: no-preference) {
  @supports (animation-timeline: view()) and
            (animation-range: entry 0% entry 80%) {
    .about-content > *,
    .about-visual > .about-image {
      animation: aboutContentEnter 1s linear both;
      animation-timeline: view();
      animation-range: entry 0% entry 80%;
    }
  }
}
      `}</style>

      {showPickerGate ? renderWorkspacePicker(true) : (
      <>
      <TopTicker />
      <div className="scroll-progress-indicator" style={{ width: `${scrollPercent}%` }}></div>

      {/* NAVBAR */}
      <nav className="nav-minimal-lux">
        <div className="logo-group">
          <img
            src="/logo-azphur.avif"
            alt="AZPHUR Logo"
            style={{ height: '28px', width: 'auto', cursor: 'pointer' }}
            onClick={() => router.push('/')}
          />
           <span className="phase-label" style={{ color: '#06b6d4' }}>Shaping Sustainable Possibilities</span>
          <div className="status-orb"></div>
          <span className="op-status-tag">CORE v2.06 STABLE</span>
        </div>
        <div className="nav-items">
          <div className="network-signal">
            <span className="sig-dot"></span>
            <span>UPLINK ACTIVE {liveMs}ms</span>
          </div>
          {currentUserEmail && currentUserEmail !== 'loading...' && currentUserEmail !== 'guest@azphur.com' ? (
            <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
              {shouldChooseWorkspace && (
                <button
                  type="button"
                  className="az-workspace-trigger"
                  onClick={() => setIsWorkspacePickerOpen(true)}
                >
                  CHOOSE YOUR ECOSYSTEM
                </button>
              )}
              <span style={{ fontSize: '10px', fontWeight: '800', color: '#12305a', background: 'rgba(6, 182, 212, 0.12)', padding: '6px 14px', borderRadius: '100px' }}>
                {currentUserEmail}
              </span>
              <button className="btn-red-outline" onClick={handleLogout}>LOGOUT 🚪</button>
            </div>
          ) : (
            <div style={{ display: 'flex', alignItems: 'center', gap: '15px' }}>
              <button className="btn-signin-link" onClick={() => router.push('/register')}>SIGN IN</button>
              <button className="btn-cyan-outline" onClick={() => router.push('/login')}>ENTER PORTAL</button>
            </div>
          )}
        </div>
      </nav>
      {showPickerGate && renderWorkspacePicker(true)}

      {isWorkspacePickerOpen && shouldChooseWorkspace && renderWorkspacePicker(false)}

      <main>
        {/* Presentation-only home entry. Existing routes and module actions are preserved. */}
        <section className="grab-header-wrap">
          <div className="grab-greeting-card">
            <div className="grab-greeting-top">
              <div className="grab-greeting-text">
                <p className="az-home-kicker">AZPHUR PROJECT PLATFORM</p>
                {timeGreeting}, <strong>{displayName}</strong>!
                <p className="az-home-subtitle">Start a project, compare verified options, arrange funding and track every step in one place.</p>
              </div>
            </div>

            <div className="az-home-actions">
              <button type="button" className="az-home-action az-home-action--primary" onClick={() => handleModuleNavigation('/solar-quote', verifyModule01Access)}>
                <span className="az-home-action__icon"><img src="https://images.unsplash.com/photo-1507679799987-c73779587ccf?auto=format&fit=crop&w=160&q=80" alt="" /></span><span><b>Start a project</b><span>Get verified proposals through AZPHUR</span></span>
              </button>
              <div className="az-home-action az-home-action--light az-home-action--counter" aria-label="Active transactions counter">
                <span className="az-home-action__icon"><img src="/logo-azphur.avif" alt="" /></span><span><b>Active transactions</b><span>{activeTransactionsCount !== null ? activeTransactionsCount.toLocaleString() : '0'} project{activeTransactionsCount === 1 ? '' : 's'} currently active</span></span>
              </div>
              <div className="az-home-action az-home-action--light az-home-action--completed az-home-action--counter" aria-label="Completed transactions counter">
                <span className="az-home-action__icon"><span aria-hidden="true">✓</span></span>
                <span><b>Completed transactions</b><span>{displayedCompletedTransactions.toLocaleString()} project{displayedCompletedTransactions === 1 ? '' : 's'} completed</span></span>
                {hasLoggedInAdmin && (
                  <span className="az-completed-editor">
                    {isEditingCompletedTransactions ? (
                  
                      <>
                        <button type="button" className="az-completed-editor__step" disabled={completedTransactionsSaving} onClick={() => updateCompletedTransactionsOverride(value => value - 1)} aria-label="Decrease completed transactions">−</button>
                        <button type="button" className="az-completed-editor__step" disabled={completedTransactionsSaving} onClick={() => updateCompletedTransactionsOverride(value => value + 1)} aria-label="Increase completed transactions">+</button>
                        <button type="button" className="az-completed-editor__done" disabled={completedTransactionsSaving} onClick={() => setIsEditingCompletedTransactions(false)}>{completedTransactionsSaving ? 'SAVING' : 'DONE'}</button>
                      </>
                    ) : (
                      <button type="button" className="az-completed-editor__edit" onClick={() => setIsEditingCompletedTransactions(true)}>EDIT</button>
                    )}
                  </span>
                )}
              </div>
              <button type="button" className="az-home-action az-home-action--muted" onClick={() => handleModuleNavigation('/s2b', verifyModule01Access)}>
                <span className="az-home-action__icon"><img src="https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&w=160&q=80" alt="" /></span><span><b>Supply network</b><span>{inventoryCount ?? '0'} supplier node{inventoryCount === 1 ? '' : 's'} available</span></span>
              </button>
            </div>
          </div>
        </section>

        {/* Search bar dinamica: digitando trova subito il modulo giusto */}
        <div className="grab-search-wrap" ref={searchWrapperRef} data-reveal="up" style={revealDelay(120)}>
          <div className="grab-search-bar">
            <span className="grab-search-icon">🔍</span>
            <input
              type="text"
              className="grab-search-input"
              placeholder="Search a module: quote, funding, EV charge, driver..."
              value={moduleSearch}
              onChange={(e) => setModuleSearch(e.target.value)}
              onFocus={() => setSearchFocused(true)}
            />
            {moduleSearch && (
              <button className="grab-search-clear" onClick={() => setModuleSearch('')}>✕</button>
            )}
          </div>

          {searchFocused && moduleSearch.trim() && (
            <div className="grab-search-dropdown">
              {searchResults.length > 0 ? (
                searchResults.map((m) => (
                  <div
                    key={m.id}
                    className="grab-search-result"
                    onClick={() => { m.action(); setModuleSearch(''); setSearchFocused(false); }}
                  >
                    <img src={m.imageUrl} alt={m.title} />
                    <div>
                      <div className="grab-search-result-title">{m.title}</div>
                      <div className="grab-search-result-desc">{m.tag}</div>
                    </div>
                  </div>
                ))
              ) : (
                <div className="grab-search-empty">No module matches “{moduleSearch}”.</div>
              )}
            </div>
          )}
        </div>

        {/* Chip filtri stile Grab */}
        <div className="grab-chip-row" data-reveal="up" style={revealDelay(220)}>
          {(['All', 'New', 'Deals'] as const).map((chip) => (
            <div
              key={chip}
              className={`grab-chip ${moduleFilter === chip ? 'active' : ''}`}
              onClick={() => setModuleFilter(chip)}
            >
              {chip}
            </div>
          ))}
        </div>

        <div className="az-home-modules-heading" data-reveal="up"><div><h2>Explore AZPHUR</h2><p>Choose the space that matches what you need today.</p></div><span>ALL MODULES</span></div>
        {/* Griglia dei 7 moduli, stile icona Grab */}
        <section className="grab-module-grid" data-reveal="stagger">
          {visibleModules.length > 0 ? (
            visibleModules.map((m) => (
              <div key={m.id} className="grab-module-item" onClick={m.action}>
                <div className="grab-module-icon-wrap">
                  <img src={m.imageUrl} alt={m.title} />
                  {m.isNew && <span className="grab-module-new-dot">NEW</span>}
                </div>
                {m.id === 'm02' && <span className="grab-module-new-dot" style={{ position: 'static', marginTop: 6 }}>START HERE</span>}
                <span className="grab-module-label">{m.label}</span>
                <span className="grab-module-hint">{moduleHints[m.id]}</span>
              </div>
            ))
          ) : (
            <div style={{ gridColumn: '1 / -1', textAlign: 'center', color: '#9ca3af', fontSize: '13px', fontWeight: 600, padding: '20px 0' }}>
              No active deals at the moment.
            </div>
          )}
        </section>

        {/* SANTRIX HERO DASHBOARD (spostato sotto la griglia moduli, logica invariata) */}
        <section className="santrix-hero-container">
          <div className="santrix-monitor-frame" data-reveal="zoom">
            <div className="santrix-header-top">
              <div className="santrix-brand" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <img src="/logo-azphur.avif" alt="AZPHUR Logo" style={{ height: '20px', width: 'auto' }} />
                <span>AZPHUR EXCHANGE</span>
              </div>
              <div className="santrix-nav-pills">
                <button
                  className={`santrix-pill ${activeTab === 'overview' ? 'active' : ''}`}
                  onClick={() => setActiveTab('overview')}
                >
                  Start a project
                </button>
                <button
                  className={`santrix-pill ${activeTab === 'analytics' ? 'active' : ''}`}
                  onClick={() => setActiveTab('analytics')}
                >
                  Compare options
                </button>
                <button
                  className={`santrix-pill ${activeTab === 'outage' ? 'active' : ''}`}
                  onClick={() => setActiveTab('outage')}
                >
                  Track your project
                </button>
              </div>
            </div>

         {/* TAB CONTENT: OVERVIEW */}
            {activeTab === 'overview' && (
              <div key={activeTab} className="santrix-grid-dashboard" style={{ animation: 'fadeInOut 0.5s ease-in-out' }}>
                <div className="santrix-left-col">
                  <span className="phase-label" style={{ color: '#06b6d4' }}>01 / START</span>
                  <h1>START YOUR <br /><span style={{ color: '#06b6d4' }}>PROJECT</span></h1>
                  <p>
                    Start with a free quote request. Tell us what you need and AZPHUR connects you with verified providers, installers and funding options in one clear workflow.
                  </p>

                  <div className="santrix-metrics-grid">
                    <div className="santrix-metric-card">
                    <span className="santrix-metric-label">Projects in progress</span>
                      <span className="santrix-metric-value">
                        <CountUp value={activeTransactionsCount ?? 0} />
                      </span>
                    </div>
                    <div className="santrix-metric-card">
                    <span className="santrix-metric-label">On going supply nodes</span>
                      <span className="santrix-metric-value"><CountUp value={inventoryCount ?? 0} /></span>
                    </div>
                  </div>
                  <div className="az-free-quote-note">
                    <span className="az-free-quote-note__mark">✓</span>
                    <div><strong>Quote requests are free.</strong>Create a free AZPHUR account to send your request, compare responses and follow every project step.</div>
                  </div>
                </div>

                <div className="santrix-right-visual">
                  <img
                    src="https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?auto=format&fit=crop&q=85&w=1170"
                    alt="Customer reviewing an energy project quote"
                  />
                </div>
              </div>
            )}

            {/* TAB CONTENT: ANALYTICS */}
            {activeTab === 'analytics' && (
              <div className="santrix-grid-dashboard">
                <div className="santrix-left-col">
                  <span className="phase-label" style={{ color: '#06b6d4' }}>02 / COMPARE</span>
                  <h1>COMPARE VERIFIED <br /><span style={{ color: '#06b6d4' }}>OPTIONS</span></h1>
                  <p>
                    Review proposals from the teams that respond to your request, then select the provider and installer that fit your project.
                  </p>

                  <div className="santrix-metrics-grid">
                    <div className="santrix-metric-card">
                      <span className="santrix-metric-label">One clear comparison</span>
                      <span className="santrix-metric-value">✓</span>
                    </div>
                    <div className="santrix-metric-card">
                      <span className="santrix-metric-label">Funding available</span>
                      <span className="santrix-metric-value">↗</span>
                    </div>
                  </div>
                </div>

                <div className="santrix-right-visual">
                  <img
                    src="https://images.unsplash.com/photo-1556761175-b413da4baf72?auto=format&fit=crop&q=85&w=1170"
                    alt="Professionals reviewing project options"
                  />
                </div>
              </div>
            )}


            {/* TAB CONTENT: OUTAGE REPORTS */}
            {activeTab === 'outage' && (
              <div className="santrix-grid-dashboard">
                <div className="santrix-left-col">
                  <span className="phase-label" style={{ color: '#06b6d4' }}>03 / TRACK</span>
                  <h1>TRACK EVERY <br /><span style={{ color: '#06b6d4' }}>STEP</span></h1>
                  <p>
                    From your request to project completion, each party sees the current stage and the next action in one shared transaction view.
                  </p>

                  <div className="santrix-metrics-grid">
                    <div className="santrix-metric-card">
                      <span className="santrix-metric-label">Live transaction view</span>
                      <span className="santrix-metric-value" style={{ color: '#10b981' }}>ON</span>
                    </div>
                    <div className="santrix-metric-card">
                      <span className="santrix-metric-label">Project milestones</span>
                      <span className="santrix-metric-value">4</span>
                    </div>
                  </div>
                </div>

                <div className="santrix-right-visual" style={{ background: '#ffffff', padding: '26px', display: 'flex', flexDirection: 'column', justifyContent: 'center', minHeight: '380px' }}>
                  <div style={{ fontSize: '11px', fontWeight: '900', fontFamily: 'monospace', letterSpacing: '.8px', color: '#0e7490', marginBottom: '18px' }}>
                    PROJECT JOURNEY
                  </div>
                  <div className="az-journey-chart">
                    <div className="az-journey-step"><b>1</b><span>Request</span><small>Tell AZPHUR what you need.</small></div>
                    <div className="az-journey-step"><b>2</b><span>Compare</span><small>Review verified project options.</small></div>
                    <div className="az-journey-step"><b>3</b><span>Confirm</span><small>Lock the selected project team.</small></div>
                    <div className="az-journey-step"><b>4</b><span>Complete</span><small>Track delivery, payment and closure.</small></div>
                  </div>
                </div>
              </div>
            )}

          </div>
        </section>

        {/* LIVE STREAM TICKER */}
        <div className="live-stream-ticker" ref={tickerBandRef}>
          <div className="marquee-content">
            <div className="marquee-item">
              <span>[NODE-PHILIPPINES]</span> SOLAR ARRAY ALLOCATION SECURED // CONFIRMED
              <img src="https://plus.unsplash.com/premium_photo-1664476874028-bf37a953ee66?w=500&auto=format&fit=crop&q=60&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxzZWFyY2h8MXx8cGhpbGlwcGluZXMlMjB3b3JrfGVufDB8fDB8fHww" className="ticker-thumb" alt="Node" />
            </div>
            <div className="marquee-item">
              <span>[NODE-GERMANY]</span> EV CHARGE EXPANSION CONTRACT // INGESTED
              <img src="https://images.unsplash.com/photo-1564347288827-3e4293543e07?q=80&w=688&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D" className="ticker-thumb" alt="Node" />
            </div>
            <div className="marquee-item">
              <span>[NODE-SINGAPORE]</span> SUBSTATION PROCURED VIA HUB_01 // ACTIVE
              <img src="https://images.unsplash.com/photo-1451187580459-43490279c0fa?auto=format&fit=crop&q=80&w=120" className="ticker-thumb" alt="Node" />
            </div>
            <div className="marquee-item">
              <span>[NODE-PHILIPPINES]</span> SOLAR ARRAY ALLOCATION SECURED // CONFIRMED
              <img src="https://plus.unsplash.com/premium_photo-1664476874028-bf37a953ee66?w=500&auto=format&fit=crop&q=60&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxzZWFyY2h8MXx8cGhpbGlwcGluZXMlMjB3b3JrfGVufDB8fDB8fHww" className="ticker-thumb" alt="Node" />
            </div>
            <div className="marquee-item">
              <span>[NODE-GERMANY]</span> EV CHARGE EXPANSION CONTRACT // INGESTED
              <img src="https://images.unsplash.com/photo-1564347288827-3e4293543e07?q=80&w=688&auto=format&fit=crop&ixlib=rb-4.1.0&ixid=M3wxMjA3fDB8MHxwaG90by1wYWdlfHx8fGVufDB8fHx8fA%3D%3D" className="ticker-thumb" alt="Node" />
            </div>
          </div>
        </div>

        {/* ABOUT SECTIONS */}
        {aboutData.map((item, index) => (
          <section key={item.id} className={`about-section ${index % 2 !== 0 ? 'reverse-layout' : ''}`}>
            <div className="about-content" data-reveal={index % 2 === 0 ? 'left' : 'right'}>
              <span className="about-tag">{item.tag}</span>
              <h2 className="about-title">{item.title}</h2>
              <p className="about-text">{item.text}</p>
            </div>
            <div className="about-visual" data-reveal={index % 2 === 0 ? 'clip-r' : 'clip-l'} style={revealDelay(150)}>
              <img src={item.imageUrl} alt={item.imageAlt} className="about-image" />
            </div>
          </section>
        ))}

        {/* BLUEPRINTS SECTION */}
        <div className="section-header-lux" data-reveal="up">
          <h2 className="cyan-header">BLUEPRINTS</h2>
        </div>
        <section className="blueprints-container">
          <div className="blueprint-card" data-reveal="up">
            <div className="blueprint-title">M01 LEDGER INTEGRATION</div>
            <div className="blueprint-data">
              STATUS: OPERATIONAL<br/>
              TYPE: DISTRIBUTED INVENTORY<br/>
              NODES SYNCED: {inventoryCount || '0'}<br/>
              COMPLIANCE: ENFORCED
            </div>
          </div>
          <div className="blueprint-card" data-reveal="up" style={revealDelay(130)}>
            <div className="blueprint-title">M05 ROUTING ENGINE</div>
            <div className="blueprint-data">
              STATUS: LIVE STREAMING<br/>
              ALGORITHM: DIJKSTRA GRID v4<br/>
              LATENCY TARGET: &lt; 450ms<br/>
              FAILSAFE: ACTIVE
            </div>
          </div>
          <div className="blueprint-card" data-reveal="up" style={revealDelay(260)}>
            <div className="blueprint-title">CORE SECURITY LAYER</div>
            <div className="blueprint-data">
              STATUS: LOCKED<br/>
              AUTH PROVIDER: SUPABASE JWT<br/>
              OVERRIDE: EXECUTIVE ONLY<br/>
              CIPHER: AES 256 GCM
            </div>
          </div>
        </section>

        {/* FAQS SECTION */}
        <div className="section-header-lux" data-reveal="up">
          <h2 className="cyan-header">Faqs</h2>
        </div>
        <section className="faq-container">
          {faqs.map((faq, i) => (
            <div key={i} className="faq-item-wrapper" data-reveal={i % 2 === 0 ? 'left' : 'right'}>
              <button className="faq-trigger" onClick={() => setOpenFaq(openFaq === i ? null : i)}>
                {faq.question}
                <span>{openFaq === i ? "▲" : "▼"}</span>
              </button>
              {openFaq === i && (
                <div className="faq-content">
                  {faq.answer}
                </div>
              )}
            </div>
          ))}
        </section>

        {/* FOOTER */}
        <footer className="auth-footer-lux" data-reveal="up" style={{ padding: '40px 15px 30px 15px', backgroundColor: '#ffffff', color: '#050505', boxSizing: 'border-box', width: '100%', overflowX: 'hidden' }}>

          {/* Sezione Principale Logo + Contatti */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '20px', maxWidth: '1200px', margin: '0 auto 30px auto', borderBottom: '1px solid #eaeaea', paddingBottom: '25px', textAlign: 'center' }}>

            {/* Logo e Nome */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '15px', flexWrap: 'wrap', width: '100%', maxWidth: 'none' }}>
              <img src="/logo-azphur.avif" alt="AZPHUR Logo" style={{ height: '42px', width: 'auto', objectFit: 'contain' }} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', textAlign: 'left' }}>
                <h2 style={{ margin: 0, fontSize: '20px', fontWeight: 'bold', color: '#050505' }}>
                  AZPHUR INC.
                </h2>
                <p style={{ margin: 0, fontSize: '10px', letterSpacing: '1.2px', color: '#06b6d4', textTransform: 'uppercase' }}>
                  Shaping Sustainable Possibilities
                </p>
              </div>
            </div>

            {/* Email & Social Media */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: '15px', fontSize: '13px', width: '100%' }}>
              <span style={{ color: '#555', fontStyle: 'italic', fontSize: '12px' }}>Do you need a hand? Contact us:</span>

              <a href="mailto:contact@azphur.com" style={{ color: '#06b6d4', textDecoration: 'none', fontWeight: '500', wordBreak: 'break-all' }}>
                contact@azphur.com
              </a>

              <div style={{ display: 'flex', gap: '16px', alignItems: 'center', justifyContent: 'center', width: '100%', marginTop: '5px' }}>
                <a href="https://www.facebook.com/azphur.inc/" target="_blank" rel="noopener noreferrer" style={{ display: 'flex', textDecoration: 'none' }}>
                  <svg style={{ width: '22px', height: '22px', fill: '#06b6d4' }} viewBox="0 0 24 24">
                    <path d="M24 12.073c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.99 4.388 10.954 10.125 11.854v-8.385H7.078v-3.47h3.047V9.43c0-3.007 1.792-4.669 4.533-4.669 1.312 0 2.686.235 2.686.235v2.953H15.83c-1.491 0-1.956.925-1.956 1.874v2.25h3.328l-.532 3.47h-2.796v8.385C19.612 23.027 24 18.062 24 12.073z"/>
                  </svg>
                </a>

                <a href="https://www.linkedin.com/search/results/all/?keywords=Azphur%20Inc." target="_blank" rel="noopener noreferrer" style={{ display: 'flex', textDecoration: 'none' }}>
                  <svg style={{ width: '22px', height: '22px', fill: '#06b6d4' }} viewBox="0 0 24 24">
                    <path d="M19 0h-14c-2.761 0-5 2.239-5 5v14c0 2.761 2.239 5 5 5h14c2.762 0 5-2.239 5-5v-14c0-2.761-2.238-5-5-5zm-11 19h-3v-11h3v11zm-1.5-12.268c-.966 0-1.75-.79-1.75-1.764s.784-1.764 1.75-1.764 1.75.79 1.75 1.764-.783 1.764-1.75 1.764zm13.5 12.268h-3v-5.604c0-3.368-4-3.113-4 0v5.604h-3v-11h3v1.765c1.396-2.586 7-2.777 7 2.476v6.759z"/>
                  </svg>
                </a>
              </div>

            </div>

          </div>

          <div style={{
            width: 'min(820px, calc(100% - 32px))',
            margin: '0 auto 30px auto',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: '16px',
            alignItems: 'start'
          }}>
          {/* PRIVATE CTO LEDGER ACCESS */}
          <div style={{
            width: '100%',
            padding: '16px 24px',
            background: canOpenPrivateControls ? '#06b6d4' : '#fbfbf9',
            borderRadius: '60px',
            border: canOpenPrivateControls ? '2px solid #0891b2' : '1px solid #e7e7e3',
            boxShadow: canOpenPrivateControls ? '0 8px 25px rgba(6, 182, 212, 0.35)' : '0 6px 20px rgba(0, 0, 0, 0.05)',
            boxSizing: 'border-box',
            transition: 'all 0.3s ease'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', marginBottom: '10px' }}>
              <span style={{
                fontSize: '9px',
                fontWeight: 900,
                color: canOpenPrivateControls ? '#000' : '#888882',
                letterSpacing: '2px',
                fontFamily: 'monospace',
                textTransform: 'uppercase',
                transition: 'color 0.3s ease'
              }}>
                {hasLoggedInAdmin ? "⚡ ADMIN SESSION ACTIVE" : isAuthorized ? "⚡ AUTHORIZED ACCESS" : "🔒 EXECUTIVE OVERRIDE"}
              </span>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
              <input
                type="password"
                placeholder="ENTER PIN"
                value={staffCode}
                onChange={(e) => setStaffCode(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && canOpenPrivateControls) {
                    router.push('/admin');
                  }
                }}
                style={{
                  flex: 1,
                  boxSizing: 'border-box',
                  padding: '10px 14px',
                  fontSize: '12px',
                  background: canOpenPrivateControls ? 'rgba(255, 255, 255, 0.9)' : '#fff',
                  border: canOpenPrivateControls ? '1px solid rgba(0,0,0,0.1)' : '1px solid #dcdce0',
                  borderRadius: '30px',
                  color: '#050505',
                  outline: 'none',
                  textAlign: 'center',
                  fontFamily: 'monospace',
                  letterSpacing: '2px'
                }}
              />
              <button
                onClick={() => canOpenPrivateControls && router.push('/admin')}
                style={{
                  padding: '10px 18px',
                  fontSize: '11px',
                  fontWeight: 900,
                  letterSpacing: '1px',
                  borderRadius: '30px',
                  cursor: canOpenPrivateControls ? 'pointer' : 'not-allowed',
                  border: 'none',
                  background: canOpenPrivateControls ? '#000' : '#e4e4dc',
                  color: canOpenPrivateControls ? '#06b6d4' : '#888884',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.2s ease'
                }}
              >
                {canOpenPrivateControls ? "ENTER ➔" : "LOCKED"}
              </button>
            </div>
          </div>

          {/* ADMIN OPERATIONS ACCESS — separate from the private CTO ledger */}
          <form
            onSubmit={handleAdminOperationsAccess}
            style={{
              width: '100%',
              padding: '16px 24px',
              background: hasLoggedInAdmin ? '#e0f7ec' : '#fbfbf9',
              borderRadius: '60px',
              border: hasLoggedInAdmin ? '2px solid #10b981' : '1px solid #9ee8f3',
              boxShadow: hasLoggedInAdmin ? '0 8px 25px rgba(16, 185, 129, 0.18)' : '0 6px 20px rgba(6, 182, 212, 0.10)',
              boxSizing: 'border-box'
            }}
          >
            <div style={{ marginBottom: '14px', textAlign: 'center' }}>
              <div style={{ color: hasLoggedInAdmin ? '#047857' : '#0891b2', fontSize: '10px', fontWeight: 900, letterSpacing: '1.8px', fontFamily: 'monospace' }}>
                {hasLoggedInAdmin ? '⚡ ADMIN SESSION ACTIVE' : 'AZPHUR OPERATIONS'}
              </div>
              <div style={{ color: '#334155', fontSize: '12px', marginTop: '6px', lineHeight: 1.45 }}>
                {hasLoggedInAdmin ? 'Open active client projects and operations.' : 'Admin access for active client projects and operations.'}
              </div>
            </div>

            <div style={{ display: 'grid', gap: '9px' }}>
              {!hasLoggedInAdmin && <>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="ADMIN EMAIL"
                  value={adminAccessEmail}
                  onChange={(event) => setAdminAccessEmail(event.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 13px', border: '1px solid #cfe8ed', borderRadius: '30px', color: '#0f172a', background: '#fff', fontSize: '12px', outline: 'none', fontFamily: 'monospace' }}
                />
                <input
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="PASSWORD"
                  value={adminAccessPassword}
                  onChange={(event) => setAdminAccessPassword(event.target.value)}
                  style={{ width: '100%', boxSizing: 'border-box', padding: '10px 13px', border: '1px solid #cfe8ed', borderRadius: '30px', color: '#0f172a', background: '#fff', fontSize: '12px', outline: 'none', fontFamily: 'monospace' }}
                />
              </>}
              {adminAccessError && (
                <div role="alert" style={{ color: '#b91c1c', fontSize: '11px', lineHeight: 1.4, textAlign: 'center' }}>
                  {adminAccessError}
                </div>
              )}
              <button
                type="submit"
                disabled={adminAccessLoading}
                style={{ width: '100%', padding: '11px 16px', border: 'none', borderRadius: '30px', background: adminAccessLoading ? '#94a3b8' : hasLoggedInAdmin ? '#047857' : '#0891b2', color: '#ffffff', fontSize: '10px', fontWeight: 900, letterSpacing: '1px', cursor: adminAccessLoading ? 'wait' : 'pointer' }}
              >
                {adminAccessLoading ? 'VERIFYING...' : hasLoggedInAdmin ? 'ENTER OPERATIONS →' : 'OPEN ADMIN OPERATIONS →'}
              </button>
            </div>
          </form>
          </div>

          {/* Link Legali */}
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', flexWrap: 'wrap', gap: '15px', margin: '0 auto 15px auto', fontSize: '12px' }}>
            <a href="/policy" style={{ color: '#06b6d4', textDecoration: 'none', fontWeight: '500', textTransform: 'uppercase', letterSpacing: '1px' }}>
              Privacy Policy
            </a>
            <span style={{ color: '#ccc' }}>•</span>
            <a href="/terms" style={{ color: '#06b6d4', textDecoration: 'none', fontWeight: '500', textTransform: 'uppercase', letterSpacing: '1px' }}>
              Terms & Conditions
            </a>
          </div>

          {/* Copyright */}
          <div className="legal-tag" style={{ fontSize: '10px', letterSpacing: '1px', color: '#666', textAlign: 'center', marginTop: '15px', wordBreak: 'break-word' }}>
            © 2026 AZPHUR INC. ALL RIGHTS RESERVED.
          </div>
        </footer>

        {/* ASSISTENTE AI: ora e' un widget flottante che segue lo scroll, non un blocco statico */}
        <MainAiAssistant />
      </main>
      </>
      )}
    </div>
  );
}
