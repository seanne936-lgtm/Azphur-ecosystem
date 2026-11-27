"use client";

import React, { useState, useEffect } from 'react';
import { supabase } from '@/lib/supabase';
import { useRouter } from 'next/navigation';

export default function S2BCombinedPortal() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'Inventory' | 'Shipments' | 'Providers'>('Shipments');
  const [shipments, setShipments] = useState<any[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [userRole, setUserRole] = useState<'ADMIN' | 'PROVIDER' | 'CUSTOMER'>('CUSTOMER');
  const [userEmail, setUserEmail] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState("");
  const [loading, setLoading] = useState(true);
  const [globalLoading, setGlobalLoading] = useState(true);

  const [newOrder, setNewOrder] = useState({
    customer_email: "", provider: "", origin: "", destination: "", type: "", price: "", tracking_id: ""
  });

  const statusCycle = ['PROCESSING', 'IN_TRANSIT', 'DELIVERED', 'ON_HOLD'];

  useEffect(() => {
    let isMounted = true;

    const initializePortal = async () => {
      const { data: { session } } = await supabase.auth.getSession();
      
      if (!isMounted) return;

      if (!session?.user) {
        setGlobalLoading(false);
        router.push('/login');
        return;
      }

      const adminEmails = ['admin@azphur.com', 'tuofratello@email.com', 'tuamailprincipale@email.com']; 
      const emailClean = session.user.email?.toLowerCase().trim() || '';
      const isAdmin = adminEmails.includes(emailClean);

      let isProvider = false;

      if (!isAdmin) {
        try {
          const { data: provider } = await supabase
            .from('partner_whitelist')
            .select('email')
            .eq('email', emailClean)
            .maybeSingle();
          isProvider = Boolean(provider);

          const { data: customer, error } = await supabase
            .from('module_01_customers')
            .select('email')
            .eq('email', emailClean)
            .maybeSingle();

          if (error || (!customer && !isProvider)) {
            if (isMounted) {
              setGlobalLoading(false);
              router.push('/login');
            }
            return;
          }
        } catch (err) {
          if (isMounted) {
            setGlobalLoading(false);
            router.push('/login');
          }
          return;
        }
      }
      
      const role = isAdmin ? 'ADMIN' : isProvider ? 'PROVIDER' : 'CUSTOMER';
      if (isMounted) {
        setUserRole(role);
        setUserEmail(emailClean);
        await fetchCloudShipments(role, emailClean);
        setGlobalLoading(false);
      }
    };

    initializePortal();

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT' && isMounted) {
        setGlobalLoading(false);
        router.push('/login');
      }
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [router]);

  useEffect(() => {
    if (activeTab === 'Shipments' && userEmail) {
      fetchCloudShipments(userRole, userEmail);
    }
  }, [activeTab, userRole, userEmail]);

  const fetchCloudShipments = async (role: string, email: string) => {
    if (!email && role !== 'ADMIN') return;

    setLoading(true);
    try {
      let query = supabase.from('inventory').select('*');
      
      if (role === 'CUSTOMER' && email) {
        query = query.eq('customer_email', email.toLowerCase().trim());
      }
      if (role === 'PROVIDER' && email) {
        query = query.eq('provider', email.toLowerCase().trim());
      }
      
      const { data, error } = await query.order('created_at', { ascending: false });
      
      if (error) throw error;

      if (data) {
        setShipments(data.map((item: any) => ({
          realId: item.id,
          id: item.id.toString(),
          tracking_id: item.tracking_id || 'N/A',
          provider: item.provider || 'Global Supplier',
          origin: item.origin || 'Intl Port',
          destination: item.destination || 'Manila Hub',
          type: item.name,
          status: item.status || 'PROCESSING',
          price: item.price || 0
        })));
      }
    } catch (err) {
      console.error("Errore fetch:", err);
    } finally {
      setLoading(false);
    }
  };

  const handleStatusUpdate = async (shipId: string, currentStatus: string) => {
    if (userRole !== 'ADMIN') return;
    const currentIndex = statusCycle.indexOf(currentStatus.toUpperCase());
    const nextIndex = (currentIndex + 1) % statusCycle.length;
    const nextStatus = statusCycle[nextIndex];
    setShipments(prev => prev.map(s => s.id === shipId ? { ...s, status: nextStatus } : s));
    const { error } = await supabase.from('inventory').update({ status: nextStatus }).match({ id: shipId });
    if (error) {
      fetchCloudShipments(userRole, userEmail);
      alert("Errore nel salvataggio dello stato.");
    }
  };

  const filteredData = shipments.filter(item => {
    if (!searchTerm.trim()) return true;

    const cleanSearch = searchTerm.toLowerCase().replace('az-', '').trim();
    const matchesBase = item.id.toLowerCase().includes(cleanSearch) || item.type.toLowerCase().includes(searchTerm.toLowerCase());
    
    if (userRole === 'ADMIN' || userRole === 'PROVIDER') {
      return matchesBase || item.tracking_id.toLowerCase().includes(cleanSearch) || item.provider.toLowerCase().includes(searchTerm.toLowerCase());
    }
    
    return matchesBase;
  });

  const handleCloudSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = {
      name: newOrder.type,
      price: parseFloat(newOrder.price) || 0,
      quantity: 1,
      status: 'PROCESSING',
      provider: userRole === 'PROVIDER' ? userEmail : newOrder.provider,
      origin: newOrder.origin,
      destination: newOrder.destination,
      customer_email: newOrder.customer_email.toLowerCase().trim(),
      tracking_id: newOrder.tracking_id.trim()
    };
    
    const { error } = await supabase.from('inventory').insert([payload]);
    if (!error) {
      setIsModalOpen(false);
      setNewOrder({ customer_email: "", provider: "", origin: "", destination: "", type: "", price: "", tracking_id: "" });
      fetchCloudShipments(userRole, userEmail);
    } else {
      console.error("Errore inserimento cargo:", error);
      alert("Errore durante la registrazione del cargo. Controlla se l'ID Tracking è duplicato.");
    }
  };

  // Solo presentazione: avanzamento di scroll per barra e aloni. Nessuna logica di business.
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const html = document.documentElement;
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = html.scrollHeight - window.innerHeight;
      html.style.setProperty('--az-scroll', (max > 0 ? Math.min(1, Math.max(0, window.scrollY / max)) : 0).toFixed(4));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      html.style.removeProperty('--az-scroll');
    };
  }, []);

  if (globalLoading) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', minHeight: '100vh', background: '#f7f2e8', fontFamily: 'monospace', color: '#12305a' }}>
        <h2 style={{ fontSize: '14px', fontWeight: 'bold', letterSpacing: '1px' }}>VERIFYING_SECURE_SESSION...</h2>
      </div>
    );
  }

  const canManageCargo = userRole === 'ADMIN' || userRole === 'PROVIDER';
  const allowedTabs = userRole === 'ADMIN' ? ['Shipments', 'Inventory', 'Providers'] : ['Shipments'];

  return (
    <div className="portal-container">
      <aside className="sidebar">
        <div className="sidebar-content">
          <div className="logo-group" onClick={() => router.push('/')}>
            <img src="/logo-azphur.avif" alt="AZPHUR" className="main-logo" />
            <div className="status-orb"></div>
          </div>
          <nav className="nav-links">
            {allowedTabs.map(item => (
              <div key={item} onClick={() => setActiveTab(item as any)}
                className={`nav-item ${activeTab === item ? 'active' : ''}`}>
                <span className="nav-dot">•</span> {item.toUpperCase()}
              </div>
            ))}
          </nav>
          <button onClick={() => router.push('/')} className="back-btn">EXIT HQ</button>
        </div>
      </aside>

      <main className="main-content">
        <div className="header-wrapper">
          <div className="title-section">
            <span className="phase-label">OPERATIONAL CORE v2.06</span>
            <h1 className="main-title-cyan">LOGISTICS GATEWAY</h1>
          </div>
          <div className="actions-section">
            <div className="search-container">
              <input 
                placeholder={canManageCargo ? "Search AZ-Ref or tracking..." : "Search AZ-Ref..."} 
                className="smooth-search"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            {canManageCargo && (
              <button onClick={() => setIsModalOpen(true)} className="modern-add-btn">
                + REGISTER NEW CARGO
              </button>
            )}
          </div>
        </div>

        {activeTab === 'Shipments' && (
          <div className="data-container">
            <div className="desktop-table">
              <table>
                <thead>
                  <tr>
                    <th>REF / ASSET_INFO</th>
                    <th>LOGISTICS ROUTE</th>
                    <th>STATUS {userRole === 'ADMIN' && "(CLICK TO CHANGE)"}</th>
                  </tr>
                </thead>
                <tbody>
                  {!loading && filteredData.map((ship, index) => (
                    <tr key={index}>
                      <td className="ref-id-cell">
                        <div className="ref-id">AZ-{ship.id}</div>
                        <div className="asset-sub-info">
                          <span className="sub-type">
                            {canManageCargo ? ship.provider : 'International Provider'}
                          </span>
                          <span className="sub-price">₱{Number(ship.price).toLocaleString()}</span>
                          <span style={{ fontSize: '9px', color: '#94a3b8', marginTop: '2px' }}>
                            TRACKING: {canManageCargo ? ship.tracking_id : 'SECURED_NODE'}
                          </span>
                        </div>
                      </td>
                      <td>
                        <div className="route-text">{ship.origin} → {ship.destination}</div>
                        <div className="provider-text">
                          {canManageCargo ? ship.provider : 'International Provider'}
                        </div>
                      </td>
                      <td>
                        <span 
                          onClick={() => handleStatusUpdate(ship.id, ship.status)}
                          className={`status-badge st-${ship.status.toLowerCase().replace(' ', ' ')} ${userRole === 'ADMIN' ? 'clickable' : 'readonly'}`}
                        >
                          {ship.status.replace(' ', ' ').toUpperCase()}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {filteredData.length === 0 && !loading && <div className="empty-state">NO ASSETS FOUND</div>}
            </div>
          </div>
        )}

        {userRole === 'ADMIN' && (activeTab === 'Inventory' || activeTab === 'Providers') && (
            <div className="info-card">
              <h3>{activeTab.toUpperCase()}</h3>
              <p>Database node sync active...</p>
            </div>
        )}
      </main>

      {isModalOpen && canManageCargo && (
        <div className="modal-overlay">
          <div className="modal-content">
            <div className="modal-header">
              <h2 className="modal-title">REGISTER NEW CARGO</h2>
              <p className="modal-subtitle">Initialize asset deployment in the logistics grid.</p>
            </div>
            <form onSubmit={handleCloudSubmit} className="modern-form">
              <div className="form-group">
                <label>TRACKING ID (CORE KEY FOR MAKE.CM)</label>
                <input required type="text" placeholder="Es: DHL-PH-99812" value={newOrder.tracking_id} onChange={e => setNewOrder({...newOrder, tracking_id: e.target.value})} />
              </div>
              <div className="form-group">
                <label>CUSTOMER EMAIL</label>
                <input required type="email" placeholder="client@access.com" value={newOrder.customer_email} onChange={e => setNewOrder({...newOrder, customer_email: e.target.value})} />
              </div>
              {userRole === 'ADMIN' ? (
                <div className="form-group">
                  <label>PROVIDER</label>
                  <input required type="text" placeholder="Supplier Node ID" value={newOrder.provider} onChange={e => setNewOrder({...newOrder, provider: e.target.value})} />
                </div>
              ) : (
                <div className="form-group">
                  <label>PROVIDER ACCOUNT</label>
                  <input type="text" value={userEmail} readOnly aria-label="Provider account" />
                </div>
              )}
              <div className="form-row">
                <div className="form-group">
                  <label>ORIGIN</label>
                  <input required type="text" placeholder="Loading Point" value={newOrder.origin} onChange={e => setNewOrder({...newOrder, origin: e.target.value})} />
                </div>
                <div className="form-group">
                  <label>DESTINATION</label>
                  <input required type="text" placeholder="Target Hub" value={newOrder.destination} onChange={e => setNewOrder({...newOrder, destination: e.target.value})} />
                </div>
              </div>
              <div className="form-group">
                <label>HARDWARE DESCRIPTION</label>
                <input required type="text" placeholder="Asset Item Name" value={newOrder.type} onChange={e => setNewOrder({...newOrder, type: e.target.value})} />
              </div>
              <div className="form-group">
                <label>VALUE (PHP)</label>
                <input required type="number" placeholder="0.00" value={newOrder.price} onChange={e => setNewOrder({...newOrder, price: e.target.value})} />
              </div>
              
              <div className="modal-actions">
                <button type="submit" className="execute-btn">EXECUTE DEPLOYMENT</button>
                <button type="button" className="abort-btn" onClick={() => setIsModalOpen(false)}>ABORT MISSION</button>
              </div>
            </form>
          </div>
        </div>
      )}

      <style jsx global>{`
        @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500;600;700;800&family=Inter:wght@400;500;600;700;800;900&family=JetBrains+Mono:wght@500;700;800&display=swap');
        html, body { background-color: #f7f2e8 !important; background-image: linear-gradient(rgba(10, 31, 61, .045) 1px, transparent 1px), linear-gradient(90deg, rgba(10, 31, 61, .045) 1px, transparent 1px) !important; background-size: 56px 56px !important; margin: 0; overflow-x: hidden; overflow-x: clip; }
        html::before { content: ""; position: fixed; z-index: 0; pointer-events: none; width: 44vw; height: 44vw; left: -14vw; top: 6vh; border-radius: 50%; background: radial-gradient(closest-side, rgba(6, 182, 212, .22), transparent 72%); transform: translateY(calc(var(--az-scroll, 0) * -16vh)); }
      `}</style>
      <style jsx>{`
        .ref-id-cell { display: flex; flex-direction: column; gap: 4px; }
        .asset-sub-info { display: flex; flex-direction: column; font-size: 10px; font-family: 'JetBrains Mono', monospace; }
        .sub-type { color: #64748b; font-weight: 700; text-transform: uppercase; }
        .sub-price { color: #0891b2; font-weight: 800; }

        /* ---------- MODALE ---------- */
        .modal-overlay { position: fixed; inset: 0; background: rgba(10, 31, 61, 0.72); backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; z-index: 1000; padding: 20px; box-sizing: border-box; animation: azFadeIn .3s ease-out; }
        .modal-content { position: relative; background: linear-gradient(135deg, #fbf8f1 0%, #fff 100%); width: 100%; max-width: 500px; border-radius: 26px; padding: 32px; box-shadow: 0 40px 90px rgba(3, 10, 25, 0.5); border: 1px solid rgba(10, 31, 61, 0.14); box-sizing: border-box; max-height: 92vh; overflow-y: auto; animation: azModalIn .5s cubic-bezier(.2, 1.1, .3, 1); }
        .modal-content::before { content: ""; position: absolute; left: 26px; right: 26px; top: 0; height: 3px; border-radius: 0 0 3px 3px; background: linear-gradient(90deg, transparent, #06b6d4, transparent); background-size: 200% 100%; animation: azScan 5s ease-in-out infinite; }
        .modal-header { margin-bottom: 24px; }
        .modal-title { font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; font-size: 20px; font-weight: 800; color: #0a1f3d; letter-spacing: -0.5px; margin: 0; }
        .modal-subtitle { font-size: 12px; color: #3b4a63; margin-top: 4px; font-weight: 600; }

        .modern-form { display: flex; flex-direction: column; gap: 16px; }
        .modern-form > * { animation: azRise .5s cubic-bezier(.2, .8, .2, 1) backwards; }
        .modern-form > *:nth-child(1) { animation-delay: .08s; } .modern-form > *:nth-child(2) { animation-delay: .14s; }
        .modern-form > *:nth-child(3) { animation-delay: .2s; } .modern-form > *:nth-child(4) { animation-delay: .26s; }
        .modern-form > *:nth-child(5) { animation-delay: .32s; } .modern-form > *:nth-child(6) { animation-delay: .38s; }
        .modern-form > *:nth-child(7) { animation-delay: .44s; }
        .form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
        .form-group { display: flex; flex-direction: column; gap: 6px; }
        .form-group label { font-size: 10px; font-weight: 800; color: #0891b2; letter-spacing: 0.8px; transition: color .2s ease; }
        .form-group:focus-within label { color: #0a1f3d; }
        .form-group input { background: rgba(255, 255, 255, .9); border: 1px solid rgba(8, 145, 178, .28); padding: 12px 16px; border-radius: 12px; font-size: 13px; font-weight: 600; color: #0a1f3d; outline: none; transition: border-color .2s ease, box-shadow .2s ease, background .2s ease; width: 100%; box-sizing: border-box; }
        .form-group input:focus { border-color: #0891b2; background: #fff; box-shadow: 0 0 0 4px rgba(6, 182, 212, 0.16); }
        .form-group input[readonly] { background: #e1f4f7; color: #12305a; }

        .modal-actions { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; }
        .execute-btn { position: relative; overflow: hidden; background: #0a1f3d; color: #fff; border: none; padding: 16px; border-radius: 12px; font-weight: 900; font-size: 12px; letter-spacing: .6px; cursor: pointer; transition: transform .18s ease, box-shadow .18s ease, background .18s ease; width: 100%; box-shadow: 0 10px 22px rgba(10, 31, 61, .22); }
        .execute-btn::after { content: ""; position: absolute; inset: 0; pointer-events: none; background: linear-gradient(100deg, transparent 30%, rgba(255,255,255,.28) 50%, transparent 70%); transform: translateX(-120%); }
        .execute-btn:hover { background: #12305a; transform: translateY(-2px); box-shadow: 0 16px 30px rgba(6, 182, 212, .28); }
        .execute-btn:hover::after { transform: translateX(120%); transition: transform .8s ease; }
        .execute-btn:active { transform: translateY(1px) scale(.99); }
        .abort-btn { background: transparent; color: #0a1f3d; border: 1px solid rgba(10, 31, 61, .28); padding: 12px; border-radius: 12px; font-weight: 800; font-size: 11px; font-family: inherit; letter-spacing: .4px; cursor: pointer; transition: background .2s ease, transform .2s ease, border-color .2s ease; }
        .abort-btn:hover { background: #e1f4f7; border-color: #06b6d4; transform: translateY(-1px); }

        /* ---------- STATUS ---------- */
        .status-badge { padding: 6px 12px; border-radius: 999px; font-size: 11px; font-weight: 900; letter-spacing: 1px; transition: transform .2s ease, box-shadow .2s ease; display: inline-block; min-width: 100px; text-align: center; box-sizing: border-box; }
        .status-badge::before { content: ""; display: inline-block; width: 6px; height: 6px; border-radius: 50%; margin-right: 7px; vertical-align: 1px; background: currentColor; }
        .status-badge.clickable { cursor: pointer; }
        .status-badge.clickable:hover { transform: translateY(-2px); box-shadow: 0 10px 20px rgba(10, 31, 61, .14); }
        .status-badge.clickable:active { transform: scale(.96); }
        .st-processing { background: #f8efd6; color: #7a5a12; border: 1px solid rgba(107, 78, 22, .22); }
        .st-processing::before { animation: azBlink 1.4s ease-in-out infinite; }
        .st-in_transit { background: #e1f4f7; color: #0b6e83; border: 1px solid rgba(8, 145, 178, .3); }
        .st-in_transit::before { animation: azPing 1.6s ease-out infinite; }
        .st-delivered { background: #e4f1ea; color: #1f6b45; border: 1px solid rgba(31, 107, 69, .25); }
        .st-on_hold { background: #f6e6e4; color: #a3362c; border: 1px solid rgba(163, 54, 44, .22); }

        /* ---------- LAYOUT ---------- */
        .portal-container { position: relative; background: transparent; min-height: 100vh; display: flex; flex-direction: column; box-sizing: border-box; color: #0a1f3d; font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif; }
        .portal-container::before { content: ""; position: fixed; top: 0; left: 0; right: 0; height: 3px; z-index: 2001; pointer-events: none; transform-origin: 0 50%; transform: scaleX(var(--az-scroll, 0)); background: linear-gradient(90deg, #12305a, #06b6d4); box-shadow: 0 0 12px rgba(6, 182, 212, .7); }
        .portal-container::after { content: ""; position: fixed; right: -16vw; bottom: -18vw; width: 52vw; height: 52vw; border-radius: 50%; z-index: 0; pointer-events: none; background: radial-gradient(closest-side, rgba(18, 48, 90, .18), transparent 72%); transform: translateY(calc(var(--az-scroll, 0) * 14vh)); }
        .sidebar { position: relative; z-index: 20; background: rgba(251, 248, 241, .82); backdrop-filter: blur(16px) saturate(1.3); border-bottom: 1px solid rgba(10, 31, 61, .14); padding: 15px 30px; box-sizing: border-box; animation: azDrop .8s cubic-bezier(.2, .9, .3, 1) backwards; }
        .sidebar-content { display: flex; align-items: center; justify-content: space-between; width: 100%; }
        .logo-group { display: flex; align-items: center; gap: 10px; cursor: pointer; }
        .main-logo { height: 42px; width: auto; transition: transform .35s cubic-bezier(.2, 1.4, .4, 1); }
        .logo-group:hover .main-logo { transform: scale(1.07) rotate(-3deg); }
        .status-orb { width: 8px; height: 8px; background: #06b6d4; border-radius: 50%; animation: azPing 2s ease-out infinite; }
        .nav-links { display: flex; gap: 25px; }
        .nav-item { position: relative; font-size: 13px; font-weight: 800; color: #64748b; cursor: pointer; display: flex; align-items: center; gap: 8px; font-family: 'JetBrains Mono', monospace; transition: color .2s ease, transform .2s ease; }
        .nav-item:hover { color: #0a1f3d; transform: translateX(3px); }
        .nav-item.active { color: #0a1f3d; }
        .nav-dot { color: #06b6d4; transition: transform .3s cubic-bezier(.2, 1.6, .4, 1); }
        .nav-item.active .nav-dot { transform: scale(1.6); animation: azBlink 2s ease-in-out infinite; }
        .back-btn { padding: 10px 20px; background: transparent; border-radius: 100px; font-weight: 800; cursor: pointer; border: 1px solid rgba(10, 31, 61, .28); color: #0a1f3d; font-size: 11px; font-family: inherit; letter-spacing: .4px; text-transform: uppercase; transition: background .2s ease, transform .2s ease, box-shadow .2s ease, border-color .2s ease; }
        .back-btn:hover { background: #e1f4f7; border-color: #06b6d4; transform: translateY(-1px); box-shadow: 0 10px 22px rgba(6, 182, 212, 0.2); }

        .main-content { position: relative; z-index: 1; padding: 30px 20px; max-width: 1400px; margin: 0 auto; width: 100%; box-sizing: border-box; }
        .header-wrapper { display: flex; flex-direction: column; gap: 20px; margin-bottom: 40px; animation: azRise .8s cubic-bezier(.2, .8, .2, 1) .1s backwards; }
        .phase-label { display: flex; align-items: center; gap: 8px; font-size: 10px; color: #0891b2; letter-spacing: 2px; font-weight: 800; font-family: 'JetBrains Mono', monospace; }
        .phase-label::before { content: ""; width: 18px; height: 2px; border-radius: 2px; background: #06b6d4; transform-origin: left; animation: azLineGrow 1s .3s cubic-bezier(.2, .8, .2, 1) backwards; }
        .main-title-cyan { font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; font-size: 32px; font-weight: 800; color: #0a1f3d; letter-spacing: -1px; margin: 5px 0 0 0; display: inline-block; background: linear-gradient(transparent 64%, rgba(6, 182, 212, .32) 64% 92%, transparent 92%) no-repeat; background-size: 0% 100%; animation: azSweep 1s .5s cubic-bezier(.6, 0, .2, 1) forwards; }

        .actions-section { display: flex; flex-wrap: wrap; gap: 15px; align-items: center; width: 100%; box-sizing: border-box; }
        .search-container { flex: 1; min-width: 200px; }
        .smooth-search { background: rgba(255, 255, 255, .9); border: 1px solid rgba(10, 31, 61, .14); padding: 14px 20px; border-radius: 14px; width: 100%; outline: none; font-size: 13px; font-weight: 600; color: #0a1f3d; box-sizing: border-box; box-shadow: 0 8px 22px rgba(10, 31, 61, .05); transition: border-color .2s ease, box-shadow .2s ease, transform .2s ease; }
        .smooth-search:focus { border-color: #0891b2; background: #fff; transform: translateY(-2px); box-shadow: 0 0 0 4px rgba(6, 182, 212, .14), 0 16px 34px rgba(10, 31, 61, .1); }
        .modern-add-btn { position: relative; overflow: hidden; background: #0a1f3d; color: #fff; border: none; padding: 14px 24px; border-radius: 14px; font-weight: 800; cursor: pointer; font-size: 12px; letter-spacing: 0.5px; box-sizing: border-box; width: 100%; box-shadow: 0 10px 22px rgba(10, 31, 61, .22); transition: transform .18s ease, box-shadow .18s ease, background .18s ease; }
        .modern-add-btn::after { content: ""; position: absolute; top: 0; bottom: 0; width: 40%; left: -60%; background: linear-gradient(100deg, transparent, rgba(255,255,255,.3), transparent); animation: azShine 3.6s ease-in-out infinite; }
        .modern-add-btn:hover { background: #06b6d4; color: #0a1f3d; transform: translateY(-2px); box-shadow: 0 16px 30px rgba(6, 182, 212, .32); }
        .modern-add-btn:active { transform: translateY(1px) scale(.98); }

        /* ---------- TABELLA ---------- */
        .data-container { width: 100%; animation: azRise .8s cubic-bezier(.2, .8, .2, 1) .2s backwards; }
        .desktop-table { background: #fff; border-radius: 22px; border: 1px solid rgba(10, 31, 61, .14); overflow: hidden; box-shadow: 0 24px 60px rgba(10, 31, 61, .09); width: 100%; overflow-x: auto; }
        table { width: 100%; border-collapse: collapse; min-width: 600px; }
        th { padding: 20px; text-align: left; font-size: 11px; color: #12305a; font-weight: 800; background: #fbf8f1; border-bottom: 1px solid rgba(10, 31, 61, .14); letter-spacing: 1px; font-family: 'JetBrains Mono', monospace; }
        td { padding: 20px; border-bottom: 1px solid rgba(10, 31, 61, .07); color: #0a1f3d; vertical-align: middle; transition: background .25s ease; }
        tbody tr { animation: azRow .6s cubic-bezier(.2, .8, .2, 1) backwards; }
        tbody tr:nth-child(1) { animation-delay: .25s; } tbody tr:nth-child(2) { animation-delay: .32s; } tbody tr:nth-child(3) { animation-delay: .39s; }
        tbody tr:nth-child(4) { animation-delay: .46s; } tbody tr:nth-child(5) { animation-delay: .53s; } tbody tr:nth-child(6) { animation-delay: .6s; }
        tbody tr:nth-child(7) { animation-delay: .67s; } tbody tr:nth-child(8) { animation-delay: .74s; } tbody tr:nth-child(n+9) { animation-delay: .8s; }
        tbody tr:hover td { background: rgba(225, 244, 247, .6); }
        tbody tr:last-child td { border-bottom: none; }
        .ref-id { font-family: 'JetBrains Mono', monospace; font-weight: 800; color: #0891b2; font-size: 15px; transition: transform .25s ease; }
        tbody tr:hover .ref-id { transform: translateX(4px); }
        .route-text { font-weight: 700; font-size: 14px; color: #0a1f3d; }
        .provider-text { font-size: 11px; color: #64748b; font-weight: 600; margin-top: 2px; }
        .empty-state { padding: 40px; text-align: center; color: #64748b; font-weight: 800; font-family: 'JetBrains Mono', monospace; font-size: 12px; animation: azBlink 2s ease-in-out infinite; }
        .info-card { background: #fff; border: 1px solid rgba(10, 31, 61, .14); padding: 30px; border-radius: 22px; box-shadow: 0 16px 40px rgba(10, 31, 61, .08); animation: azFocus .8s cubic-bezier(.2, .8, .2, 1) backwards; }
        .info-card h3 { font-family: 'Plus Jakarta Sans', 'Inter', sans-serif; color: #0a1f3d; }

        @keyframes azFadeIn { from { opacity: 0; } to { opacity: 1; } }
        @keyframes azModalIn { from { opacity: 0; transform: translateY(30px) scale(.95); } to { opacity: 1; transform: translateY(0) scale(1); } }
        @keyframes azDrop { from { opacity: 0; transform: translateY(-18px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes azRise { from { opacity: 0; transform: translateY(26px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes azRow { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes azFocus { from { opacity: 0; transform: scale(.97); filter: blur(8px); } to { opacity: 1; transform: scale(1); filter: blur(0); } }
        @keyframes azScan { 0% { background-position: 100% 0; } 100% { background-position: -100% 0; } }
        @keyframes azSweep { to { background-size: 100% 100%; } }
        @keyframes azLineGrow { from { transform: scaleX(0); } to { transform: scaleX(1); } }
        @keyframes azPing { 0% { box-shadow: 0 0 0 0 rgba(6, 182, 212, .55); } 100% { box-shadow: 0 0 0 9px rgba(6, 182, 212, 0); } }
        @keyframes azBlink { 0%, 100% { opacity: 1; } 50% { opacity: .35; } }
        @keyframes azShine { 0%, 55% { left: -60%; } 100% { left: 130%; } }

        @media (min-width: 768px) {
          .portal-container { flex-direction: row; }
          .sidebar { width: 280px; height: 100vh; border-right: 1px solid rgba(10, 31, 61, .14); border-bottom: none; position: sticky; top: 0; }
          .sidebar-content { flex-direction: column; height: 100%; padding: 40px 30px; align-items: flex-start; justify-content: flex-start; }
          .nav-links { flex-direction: column; width: 100%; margin: 60px 0; gap: 20px; }
          .back-btn { position: fixed; top: 20px; right: 40px; z-index: 50; margin-top: 0; width: auto; padding: 10px 20px; }
          .main-content { padding: 50px 40px; }
          .header-wrapper { flex-direction: row; justify-content: space-between; align-items: flex-end; }
          .main-title-cyan { font-size: 38px; }
          .actions-section { width: auto; justify-content: flex-end; }
          .smooth-search { width: 280px; }
          .modern-add-btn { width: auto; }
        }

        @media (max-width: 768px) {
          .sidebar-content { padding: 10px 0; }
          .nav-links { gap: 15px; }
          .nav-item { font-size: 11px; }
          .main-logo { height: 32px; }

          table, thead, tbody, th, td, tr { display: block; width: 100%; box-sizing: border-box; }
          thead { display: none; }
          tr {
            margin-bottom: 16px;
            border: 1px solid rgba(10, 31, 61, .14);
            border-radius: 18px;
            background: #fff;
            padding: 16px;
            box-shadow: 0 10px 24px rgba(10, 31, 61, 0.06);
          }
          td {
            padding: 10px 0;
            border: none;
            display: flex;
            justify-content: space-between;
            align-items: center;
            width: 100%;
            box-sizing: border-box;
          }
          td:not(:last-child) {
            border-bottom: 1px dashed rgba(10, 31, 61, .12);
          }
          tbody tr:hover td { background: transparent; }
          .ref-id-cell {
            flex-direction: row;
            justify-content: space-between;
            align-items: flex-start;
          }
          .asset-sub-info {
            align-items: flex-end;
            text-align: right;
          }
          .route-text {
            font-size: 13px;
            text-align: left;
          }
          .provider-text {
            text-align: right;
          }
          td:last-child {
            justify-content: flex-end;
            padding-top: 12px;
          }
          .status-badge {
            width: 100%;
            text-align: center;
            padding: 8px 12px;
          }
          .form-row { grid-template-columns: 1fr; gap: 16px; }
        }

        @media (prefers-reduced-motion: reduce) {
          .portal-container *, .portal-container *::before, .portal-container *::after, .modal-overlay, .modal-overlay *, .modal-overlay *::before { animation-duration: .01ms !important; animation-iteration-count: 1 !important; transition-duration: .01ms !important; }
        }
      `}</style>
    </div>
  );
}
