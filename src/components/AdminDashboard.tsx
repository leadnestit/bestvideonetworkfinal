import React, {useCallback, useEffect, useMemo, useState} from 'react';
import {
  ArrowLeft,
  Check,
  ChevronRight,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Image as ImageIcon,
  Inbox,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Menu,
  MessageSquarePlus,
  Phone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import type {
  ClientStage,
  CrmClient,
  LeadRecord,
  LeadStatus,
  MediaItem,
  MessageRecord,
  MessageStatus,
  SiteContent,
} from '../types/cms';

type AdminTab =
  | 'overview'
  | 'leads'
  | 'inbox'
  | 'crm'
  | 'cms'
  | 'settings';

type CmsSubTab = 'hero-images' | 'team-images' | 'text-pricing' | 'media-library';

interface AuthStatus {
  configured: boolean;
  envOverride: boolean;
  adminEmail: string | null;
  adminName: string | null;
}

interface AdminInfo {
  email: string;
  name: string;
}

interface AdminDashboardProps {
  initialSiteContent: SiteContent | null;
  onSiteContentUpdated: (next: SiteContent) => void;
  onExitToSite: (path?: string) => void;
}

const LEAD_STATUS_META: Record<
  LeadStatus,
  {label: string; cls: string}
> = {
  new: {label: 'New Lead', cls: 'bg-red-50 text-red-700 border-red-200'},
  contacted: {
    label: 'Contacted',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  qualified: {
    label: 'Qualified',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  won: {
    label: 'Closed Won',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  archived: {
    label: 'Archived',
    cls: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

const MESSAGE_STATUS_META: Record<
  MessageStatus,
  {label: string; cls: string}
> = {
  unread: {label: 'Unread', cls: 'bg-red-50 text-red-700 border-red-200'},
  read: {label: 'Read', cls: 'bg-slate-100 text-slate-700 border-slate-200'},
  replied: {
    label: 'Replied',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  archived: {
    label: 'Archived',
    cls: 'bg-slate-100 text-slate-500 border-slate-200',
  },
};

const CLIENT_STAGE_META: Record<
  ClientStage,
  {label: string; cls: string}
> = {
  lead: {label: 'New Lead', cls: 'bg-red-50 text-red-700 border-red-200'},
  contacted: {
    label: 'Contacted',
    cls: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  proposal: {
    label: 'Proposal Sent',
    cls: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  active: {
    label: 'Active Client',
    cls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  },
  vip: {
    label: 'VIP Partner',
    cls: 'bg-yellow-50 text-yellow-900 border-yellow-300',
  },
  paused: {
    label: 'Paused',
    cls: 'bg-slate-100 text-slate-600 border-slate-200',
  },
};

function formatDate(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDateTime(iso: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function triggerCsvDownload(filename: string, headers: string[], rows: unknown[][]) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  const blob = new Blob([lines.join('\n')], {type: 'text/csv;charset=utf-8;'});
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

export default function AdminDashboard({
  initialSiteContent,
  onSiteContentUpdated,
  onExitToSite,
}: AdminDashboardProps) {
  // Auth state (session token strictly held in React memory)
  const [token, setToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<AdminInfo | null>(null);
  const [authStatus, setAuthStatus] = useState<AuthStatus | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  // Auth form inputs
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [setupName, setSetupName] = useState('');
  const [setupEmail, setSetupEmail] = useState('');
  const [setupPassword, setSetupPassword] = useState('');
  const [setupConfirm, setSetupConfirm] = useState('');

  // Workspace navigation & responsive mobile drawer
  const [tab, setTab] = useState<AdminTab>('overview');
  const [cmsSubTab, setCmsSubTab] = useState<CmsSubTab>('hero-images');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [toast, setToast] = useState<{type: 'ok' | 'err'; text: string} | null>(
    null,
  );

  // Dashboard data
  const [dataLoading, setDataLoading] = useState(false);
  const [leads, setLeads] = useState<LeadRecord[]>([]);
  const [messages, setMessages] = useState<MessageRecord[]>([]);
  const [clients, setClients] = useState<CrmClient[]>([]);
  const [mediaItems, setMediaItems] = useState<MediaItem[]>([]);
  const [cmsDraft, setCmsDraft] = useState<SiteContent | null>(
    initialSiteContent,
  );
  const [cmsSaving, setCmsSaving] = useState(false);
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);

  // Filters & Selections
  const [leadSearch, setLeadSearch] = useState('');
  const [leadFilter, setLeadFilter] = useState<'all' | LeadStatus>('all');
  const [selectedLeadId, setSelectedLeadId] = useState<string | null>(null);
  const [leadNoteDraft, setLeadNoteDraft] = useState('');

  const [msgSearch, setMsgSearch] = useState('');
  const [msgFilter, setMsgFilter] = useState<'all' | MessageStatus>('all');
  const [selectedMsgId, setSelectedMsgId] = useState<string | null>(null);
  const [msgReplyDraft, setMsgReplyDraft] = useState('');

  const [crmSearch, setCrmSearch] = useState('');
  const [crmFilter, setCrmFilter] = useState<'all' | ClientStage>('all');
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [clientEditDraft, setClientEditDraft] = useState<CrmClient | null>(null);
  const [newClientNote, setNewClientNote] = useState('');
  const [showAddClient, setShowAddClient] = useState(false);
  const [newClientForm, setNewClientForm] = useState({
    businessName: '',
    contactName: '',
    email: '',
    phone: '',
    city: '',
    state: '',
    stage: 'lead' as ClientStage,
    plan: 'premier',
    monthlyValue: '200',
    screenCount: '1',
    nextFollowUp: '',
    initialNote: '',
  });

  // Add URL modal/inline inputs for screen ads
  const [screenUrlInputs, setScreenUrlInputs] = useState<
    Record<'main' | 'cafe' | 'barber' | 'gym', string>
  >({main: '', cafe: '', barber: '', gym: ''});

  // Change password state
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNext, setPwNext] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwSaving, setPwSaving] = useState(false);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setToast({type, text});
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(null), 3800);
    return () => window.clearTimeout(t);
  }, [toast]);

  const authFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      const res = await fetch(url, {...init, headers});
      if (res.status === 401) {
        setToken(null);
        setAdmin(null);
        throw new Error('Session expired. Please sign in again.');
      }
      return res;
    },
    [token],
  );

  // Check initial auth configuration
  useEffect(() => {
    let cancelled = false;
    fetch('/api/admin/auth-status')
      .then((res) => res.json())
      .then((data: AuthStatus) => {
        if (cancelled) return;
        setAuthStatus(data);
        if (data.adminEmail) {
          setLoginEmail(data.adminEmail);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setAuthError('Unable to reach backend server.');
        }
      })
      .finally(() => {
        if (!cancelled) setAuthLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    if (!token) return;
    setDataLoading(true);
    try {
      const [leadsRes, msgsRes, clientsRes, contentRes, mediaRes] =
        await Promise.all([
          authFetch('/api/admin/leads'),
          authFetch('/api/admin/messages'),
          authFetch('/api/admin/clients'),
          fetch('/api/site-content'),
          authFetch('/api/admin/media'),
        ]);

      if (leadsRes.ok) {
        const d = (await leadsRes.json()) as {leads: LeadRecord[]};
        setLeads(d.leads || []);
      }
      if (msgsRes.ok) {
        const d = (await msgsRes.json()) as {messages: MessageRecord[]};
        setMessages(d.messages || []);
      }
      if (clientsRes.ok) {
        const d = (await clientsRes.json()) as {clients: CrmClient[]};
        setClients(d.clients || []);
      }
      if (contentRes.ok) {
        const d = (await contentRes.json()) as SiteContent;
        setCmsDraft(d);
        onSiteContentUpdated(d);
      }
      if (mediaRes.ok) {
        const d = (await mediaRes.json()) as {items: MediaItem[]};
        setMediaItems(d.items || []);
      }
    } catch (err) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Failed to load dashboard data.',
      );
    } finally {
      setDataLoading(false);
    }
  }, [token, authFetch, onSiteContentUpdated, showToast]);

  useEffect(() => {
    if (token) {
      void loadWorkspaceData();
    }
  }, [token, loadWorkspaceData]);

  // Selected items synchronization
  const selectedLead = useMemo(
    () => leads.find((l) => l.id === selectedLeadId) || null,
    [leads, selectedLeadId],
  );
  useEffect(() => {
    setLeadNoteDraft(selectedLead?.notes || '');
  }, [selectedLead]);

  const selectedMessage = useMemo(
    () => messages.find((m) => m.id === selectedMsgId) || null,
    [messages, selectedMsgId],
  );
  useEffect(() => {
    setMsgReplyDraft(selectedMessage?.replyNote || '');
  }, [selectedMessage]);

  const selectedClient = useMemo(
    () => clients.find((c) => c.id === selectedClientId) || null,
    [clients, selectedClientId],
  );
  useEffect(() => {
    setClientEditDraft(selectedClient ? {...selectedClient} : null);
    setNewClientNote('');
  }, [selectedClient]);

  // Auth handlers
  const handleSetupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!setupEmail.trim()) {
      setAuthError('Please enter an admin email address.');
      return;
    }
    if (setupPassword.length < 8) {
      setAuthError('Password must be at least 8 characters.');
      return;
    }
    if (setupPassword !== setupConfirm) {
      setAuthError('Passwords do not match.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/setup', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          name: setupName.trim() || 'Admin',
          email: setupEmail.trim(),
          password: setupPassword,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        admin?: AdminInfo;
        error?: string;
      };
      if (!res.ok || !data.token || !data.admin) {
        setAuthError(data.error || 'Could not complete admin setup.');
        return;
      }
      setToken(data.token);
      setAdmin(data.admin);
      setAuthStatus({
        configured: true,
        envOverride: false,
        adminEmail: data.admin.email,
        adminName: data.admin.name,
      });
    } catch {
      setAuthError('Network error while setting up admin access.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    if (!loginPassword) {
      setAuthError('Please enter your password or passcode.');
      return;
    }
    setAuthBusy(true);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({
          email: loginEmail.trim(),
          password: loginPassword,
        }),
      });
      const data = (await res.json()) as {
        token?: string;
        admin?: AdminInfo;
        error?: string;
      };
      if (!res.ok || !data.token || !data.admin) {
        setAuthError(data.error || 'Invalid credentials.');
        return;
      }
      setLoginPassword('');
      setToken(data.token);
      setAdmin(data.admin);
    } catch {
      setAuthError('Unable to sign in right now.');
    } finally {
      setAuthBusy(false);
    }
  };

  // Filtered datasets
  const filteredLeads = useMemo(() => {
    const q = leadSearch.trim().toLowerCase();
    return leads.filter((l) => {
      if (leadFilter !== 'all' && l.status !== leadFilter) return false;
      if (!q) return true;
      return (
        l.businessName.toLowerCase().includes(q) ||
        l.contactName.toLowerCase().includes(q) ||
        l.email.toLowerCase().includes(q) ||
        l.phone.toLowerCase().includes(q) ||
        l.plan.toLowerCase().includes(q)
      );
    });
  }, [leads, leadSearch, leadFilter]);

  const filteredMessages = useMemo(() => {
    const q = msgSearch.trim().toLowerCase();
    return messages.filter((m) => {
      if (msgFilter !== 'all' && m.status !== msgFilter) return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.businessName.toLowerCase().includes(q) ||
        m.email.toLowerCase().includes(q) ||
        m.topic.toLowerCase().includes(q) ||
        m.message.toLowerCase().includes(q)
      );
    });
  }, [messages, msgSearch, msgFilter]);

  const filteredClients = useMemo(() => {
    const q = crmSearch.trim().toLowerCase();
    return clients.filter((c) => {
      if (crmFilter !== 'all' && c.stage !== crmFilter) return false;
      if (!q) return true;
      return (
        c.businessName.toLowerCase().includes(q) ||
        c.contactName.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.city.toLowerCase().includes(q)
      );
    });
  }, [clients, crmSearch, crmFilter]);

  // Overview KPIs
  const stats = useMemo(() => {
    const newLeads = leads.filter((l) => l.status === 'new').length;
    const unreadMsgs = messages.filter((m) => m.status === 'unread').length;
    const activeClients = clients.filter(
      (c) => c.stage === 'active' || c.stage === 'vip',
    ).length;
    const mrr = clients
      .filter((c) => c.stage === 'active' || c.stage === 'vip')
      .reduce((sum, c) => sum + (Number(c.monthlyValue) || 0), 0);
    return {
      totalLeads: leads.length,
      newLeads,
      totalMsgs: messages.length,
      unreadMsgs,
      totalClients: clients.length,
      activeClients,
      mrr,
    };
  }, [leads, messages, clients]);

  // Image upload helper
  const uploadImageFile = async (
    slotKey: string,
    file: File,
    onUploadedUrl: (url: string) => void,
  ) => {
    if (file.size > 6 * 1024 * 1024) {
      showToast('err', 'Image file must be under 6 MB.');
      return;
    }
    setUploadingSlot(slotKey);
    try {
      const dataBase64 = await readFileAsBase64(file);
      const res = await authFetch('/api/admin/upload', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          dataBase64,
        }),
      });
      const data = (await res.json()) as {item?: MediaItem; error?: string};
      if (!res.ok || !data.item) {
        showToast('err', data.error || 'Image upload failed.');
        return;
      }
      setMediaItems((prev) => [data.item!, ...prev]);
      onUploadedUrl(data.item.url);
      showToast('ok', 'Image uploaded. Click "Save Changes" to publish.');
    } catch (err) {
      showToast(
        'err',
        err instanceof Error ? err.message : 'Upload failed.',
      );
    } finally {
      setUploadingSlot(null);
    }
  };

  // Lead handlers
  const handleUpdateLead = async (
    id: string,
    patch: {status?: LeadStatus; notes?: string},
  ) => {
    try {
      const res = await authFetch(`/api/admin/leads/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as {lead?: LeadRecord; error?: string};
      if (!res.ok || !data.lead) {
        showToast('err', data.error || 'Could not update lead.');
        return;
      }
      setLeads((prev) => prev.map((l) => (l.id === id ? data.lead! : l)));
      showToast('ok', 'Lead updated.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDeleteLead = async (id: string) => {
    try {
      const res = await authFetch(`/api/admin/leads/${id}`, {method: 'DELETE'});
      if (!res.ok) {
        showToast('err', 'Could not delete lead.');
        return;
      }
      setLeads((prev) => prev.filter((l) => l.id !== id));
      if (selectedLeadId === id) setSelectedLeadId(null);
      showToast('ok', 'Lead deleted.');
    } catch {
      showToast('err', 'Delete failed.');
    }
  };

  // Message handlers
  const handleSelectMessage = async (msg: MessageRecord) => {
    setSelectedMsgId(msg.id);
    if (msg.status === 'unread') {
      try {
        const res = await authFetch(`/api/admin/messages/${msg.id}`, {
          method: 'PATCH',
          body: JSON.stringify({status: 'read'}),
        });
        if (res.ok) {
          const d = (await res.json()) as {message?: MessageRecord};
          if (d.message) {
            setMessages((prev) =>
              prev.map((m) => (m.id === msg.id ? d.message! : m)),
            );
          }
        }
      } catch {
        // Non-blocking read mark
      }
    }
  };

  const handleUpdateMessage = async (
    id: string,
    patch: {status?: MessageStatus; replyNote?: string},
  ) => {
    try {
      const res = await authFetch(`/api/admin/messages/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      const data = (await res.json()) as {
        message?: MessageRecord;
        error?: string;
      };
      if (!res.ok || !data.message) {
        showToast('err', data.error || 'Could not update message.');
        return;
      }
      setMessages((prev) => prev.map((m) => (m.id === id ? data.message! : m)));
      showToast('ok', 'Message status saved.');
    } catch (err) {
      showToast('err', err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const handleDeleteMessage = async (id: string) => {
    try {
      const res = await authFetch(`/api/admin/messages/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        showToast('err', 'Could not delete message.');
        return;
      }
      setMessages((prev) => prev.filter((m) => m.id !== id));
      if (selectedMsgId === id) setSelectedMsgId(null);
      showToast('ok', 'Email message deleted.');
    } catch {
      showToast('err', 'Delete failed.');
    }
  };

  // CRM handlers
  const openClientInCrm = (clientId?: string) => {
    if (!clientId) return;
    setTab('crm');
    setSelectedClientId(clientId);
  };

  const handleCreateClient = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newClientForm.businessName.trim() && !newClientForm.contactName.trim()) {
      showToast('err', 'Enter a business name or contact name.');
      return;
    }
    try {
      const res = await authFetch('/api/admin/clients', {
        method: 'POST',
        body: JSON.stringify({
          ...newClientForm,
          monthlyValue: Number(newClientForm.monthlyValue) || 0,
          screenCount: Number(newClientForm.screenCount) || 0,
          source: 'Manual CRM',
        }),
      });
      const data = (await res.json()) as {client?: CrmClient; error?: string};
      if (!res.ok || !data.client) {
        showToast('err', data.error || 'Failed to add client.');
        return;
      }
      setClients((prev) => [data.client!, ...prev]);
      setSelectedClientId(data.client.id);
      setShowAddClient(false);
      setNewClientForm({
        businessName: '',
        contactName: '',
        email: '',
        phone: '',
        city: '',
        state: '',
        stage: 'lead',
        plan: 'premier',
        monthlyValue: '200',
        screenCount: '1',
        nextFollowUp: '',
        initialNote: '',
      });
      showToast('ok', 'Client added to CRM.');
    } catch {
      showToast('err', 'Could not create client.');
    }
  };

  const handleSaveClientEdit = async () => {
    if (!clientEditDraft) return;
    try {
      const res = await authFetch(`/api/admin/clients/${clientEditDraft.id}`, {
        method: 'PATCH',
        body: JSON.stringify(clientEditDraft),
      });
      const data = (await res.json()) as {client?: CrmClient; error?: string};
      if (!res.ok || !data.client) {
        showToast('err', data.error || 'Could not save client.');
        return;
      }
      setClients((prev) =>
        prev.map((c) => (c.id === data.client!.id ? data.client! : c)),
      );
      showToast('ok', 'Client CRM profile updated.');
    } catch {
      showToast('err', 'Failed to update client.');
    }
  };

  const handleAddClientNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !newClientNote.trim()) return;
    try {
      const res = await authFetch(
        `/api/admin/clients/${selectedClient.id}/notes`,
        {
          method: 'POST',
          body: JSON.stringify({text: newClientNote.trim()}),
        },
      );
      const data = (await res.json()) as {client?: CrmClient; error?: string};
      if (!res.ok || !data.client) {
        showToast('err', data.error || 'Could not add note.');
        return;
      }
      setClients((prev) =>
        prev.map((c) => (c.id === data.client!.id ? data.client! : c)),
      );
      setNewClientNote('');
      showToast('ok', 'Note added to client timeline.');
    } catch {
      showToast('err', 'Could not save note.');
    }
  };

  const handleDeleteClient = async (id: string) => {
    try {
      const res = await authFetch(`/api/admin/clients/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        showToast('err', 'Failed to delete client.');
        return;
      }
      setClients((prev) => prev.filter((c) => c.id !== id));
      if (selectedClientId === id) setSelectedClientId(null);
      showToast('ok', 'Client removed.');
    } catch {
      showToast('err', 'Delete failed.');
    }
  };

  // CMS handlers
  const handleSaveCms = async () => {
    if (!cmsDraft) return;
    setCmsSaving(true);
    try {
      const res = await authFetch('/api/admin/site-content', {
        method: 'PUT',
        body: JSON.stringify(cmsDraft),
      });
      const updated = (await res.json()) as SiteContent;
      if (!res.ok) {
        showToast('err', 'Failed to publish website updates.');
        return;
      }
      setCmsDraft(updated);
      onSiteContentUpdated(updated);
      showToast('ok', 'Website images and content published!');
    } catch {
      showToast('err', 'Could not save website changes.');
    } finally {
      setCmsSaving(false);
    }
  };

  const handleResetCms = async () => {
    setCmsSaving(true);
    try {
      const res = await authFetch('/api/admin/site-content/reset', {
        method: 'POST',
      });
      if (!res.ok) {
        showToast('err', 'Reset failed.');
        return;
      }
      const updated = (await res.json()) as SiteContent;
      setCmsDraft(updated);
      onSiteContentUpdated(updated);
      showToast('ok', 'Website content restored to defaults.');
    } catch {
      showToast('err', 'Could not reset content.');
    } finally {
      setCmsSaving(false);
    }
  };

  const handleDeleteMedia = async (filename: string) => {
    try {
      const res = await authFetch(
        `/api/admin/media/${encodeURIComponent(filename)}`,
        {method: 'DELETE'},
      );
      if (!res.ok) {
        showToast('err', 'Could not delete media file.');
        return;
      }
      setMediaItems((prev) => prev.filter((m) => m.filename !== filename));
      showToast('ok', 'Uploaded file removed.');
    } catch {
      showToast('err', 'Delete failed.');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (pwNext.length < 8) {
      showToast('err', 'New password must be at least 8 characters.');
      return;
    }
    if (pwNext !== pwConfirm) {
      showToast('err', 'New passwords do not match.');
      return;
    }
    setPwSaving(true);
    try {
      const res = await authFetch('/api/admin/change-password', {
        method: 'POST',
        body: JSON.stringify({
          currentPassword: pwCurrent,
          newPassword: pwNext,
        }),
      });
      const data = (await res.json()) as {ok?: boolean; error?: string};
      if (!res.ok || !data.ok) {
        showToast('err', data.error || 'Could not update password.');
        return;
      }
      setPwCurrent('');
      setPwNext('');
      setPwConfirm('');
      showToast('ok', 'Admin password updated.');
    } catch {
      showToast('err', 'Failed to update password.');
    } finally {
      setPwSaving(false);
    }
  };

  const pageTitleMap: Record<AdminTab, string> = {
    overview: 'Dashboard Overview',
    leads: 'Leads & Order Requests',
    inbox: 'Emails & Contact Inbox',
    crm: 'Client CRM',
    cms: 'Website Content & Images',
    settings: 'Admin Settings',
  };

  // ---------- Render Loading or Login / First-Run Setup ----------
  if (authLoading) {
    return (
      <div
        className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6"
        style={{fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"}}
      >
        <div className="w-full max-w-md rounded-xl border border-slate-800 bg-slate-900 p-8 text-center">
          <p className="text-sm font-medium text-slate-300">
            Loading Best Video Network Admin Console…
          </p>
        </div>
      </div>
    );
  }

  if (!token) {
    const needsSetup = authStatus && !authStatus.configured;
    return (
      <div
        className="min-h-screen bg-slate-950 text-slate-100 flex flex-col justify-center px-4 py-10"
        style={{fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"}}
      >
        <div className="mx-auto w-full max-w-md">
          <div className="mb-6 flex items-center justify-between">
            <button
              type="button"
              onClick={() => onExitToSite('/')}
              className="inline-flex items-center gap-2 text-sm font-medium text-slate-400 hover:text-white transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to website
            </button>
            <span className="text-xs font-medium text-slate-400">
              Best Video Network
            </span>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900 p-6 sm:p-8 shadow-xl">
            <div className="mb-6">
              <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-red-600/15 text-red-500 border border-red-500/25">
                <Lock className="h-5 w-5" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-white">
                {needsSetup ? 'Set Up Admin Access' : 'Admin Sign In'}
              </h1>
              <p className="mt-1.5 text-sm text-slate-400">
                {needsSetup
                  ? 'Create the administrator account to manage website images, leads, emails, and your client CRM.'
                  : 'Sign in to update website media, review incoming leads & emails, and manage clients.'}
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="mb-5 rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200"
              >
                {authError}
              </div>
            )}

            {needsSetup ? (
              <form onSubmit={handleSetupSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="setup-name"
                    className="block text-sm font-medium text-slate-200 mb-1.5"
                  >
                    Admin Name
                  </label>
                  <input
                    id="setup-name"
                    type="text"
                    required
                    value={setupName}
                    onChange={(e) => setSetupName(e.target.value)}
                    placeholder="e.g. Owner / Manager"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="setup-email"
                    className="block text-sm font-medium text-slate-200 mb-1.5"
                  >
                    Admin Email
                  </label>
                  <input
                    id="setup-email"
                    type="email"
                    required
                    value={setupEmail}
                    onChange={(e) => setSetupEmail(e.target.value)}
                    placeholder="you@bestvideonetwork.com"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="setup-pw"
                    className="block text-sm font-medium text-slate-200 mb-1.5"
                  >
                    Password (minimum 8 characters)
                  </label>
                  <div className="relative">
                    <input
                      id="setup-pw"
                      type={showPass ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={setupPassword}
                      onChange={(e) => setSetupPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                    >
                      {showPass ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="setup-pw2"
                    className="block text-sm font-medium text-slate-200 mb-1.5"
                  >
                    Confirm Password
                  </label>
                  <input
                    id="setup-pw2"
                    type={showPass ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={setupConfirm}
                    onChange={(e) => setSetupConfirm(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-lg bg-[#d71920] px-4 py-3 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60 transition-colors"
                >
                  {authBusy ? 'Creating Admin Account…' : 'Create Admin Account'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleLoginSubmit} className="space-y-4">
                {!authStatus?.envOverride && (
                  <div>
                    <label
                      htmlFor="login-email"
                      className="block text-sm font-medium text-slate-200 mb-1.5"
                    >
                      Admin Email
                    </label>
                    <input
                      id="login-email"
                      type="email"
                      required
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="admin@bestvideonetwork.com"
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
                    />
                  </div>
                )}
                <div>
                  <label
                    htmlFor="login-pw"
                    className="block text-sm font-medium text-slate-200 mb-1.5"
                  >
                    {authStatus?.envOverride ? 'Admin Passcode' : 'Password'}
                  </label>
                  <div className="relative">
                    <input
                      id="login-pw"
                      type={showPass ? 'text' : 'password'}
                      required
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder={
                        authStatus?.envOverride
                          ? 'Enter server admin passcode'
                          : 'Enter admin password'
                      }
                      className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3.5 py-2.5 pr-10 text-sm text-white placeholder:text-slate-500 focus:border-red-500 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPass((v) => !v)}
                      aria-label={showPass ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white"
                    >
                      {showPass ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
                <button
                  type="submit"
                  disabled={authBusy}
                  className="w-full rounded-lg bg-[#d71920] px-4 py-3 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60 transition-colors"
                >
                  {authBusy ? 'Signing In…' : 'Sign In to Dashboard'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ---------- Authenticated SaaS Dashboard Workspace ----------
  const navItems: Array<{
    key: AdminTab;
    label: string;
    icon: React.ReactNode;
    count?: number;
  }> = [
    {
      key: 'overview',
      label: 'Overview',
      icon: <LayoutDashboard className="h-4 w-4" />,
    },
    {
      key: 'leads',
      label: 'Leads & Orders',
      icon: <FileText className="h-4 w-4" />,
      count: stats.newLeads > 0 ? stats.newLeads : undefined,
    },
    {
      key: 'inbox',
      label: 'Emails & Inbox',
      icon: <Inbox className="h-4 w-4" />,
      count: stats.unreadMsgs > 0 ? stats.unreadMsgs : undefined,
    },
    {
      key: 'crm',
      label: 'Client CRM',
      icon: <Users className="h-4 w-4" />,
      count: stats.totalClients > 0 ? stats.totalClients : undefined,
    },
    {
      key: 'cms',
      label: 'Site Content & Media',
      icon: <ImageIcon className="h-4 w-4" />,
    },
    {
      key: 'settings',
      label: 'Admin Settings',
      icon: <Settings className="h-4 w-4" />,
    },
  ];

  const renderSlotUploader = (
    slotKey: string,
    label: string,
    hint: string,
    value: string,
    onChange: (nextUrl: string) => void,
  ) => (
    <div className="rounded-lg border border-slate-200 bg-white p-4">
      <div className="flex flex-col sm:flex-row gap-4 items-start">
        <div className="h-24 w-32 shrink-0 rounded-md border border-slate-200 bg-slate-900 flex items-center justify-center overflow-hidden">
          {value ? (
            <img
              src={value}
              alt={label}
              referrerPolicy="no-referrer"
              className="h-full w-full object-contain"
            />
          ) : (
            <div className="text-center px-2">
              <ImageIcon className="h-5 w-5 text-slate-400 mx-auto mb-1" />
              <span className="text-[11px] text-slate-400">Default Asset</span>
            </div>
          )}
        </div>
        <div className="flex-1 min-w-0 w-full space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-sm font-semibold text-slate-900">{label}</h4>
              <p className="text-xs text-slate-500">{hint}</p>
            </div>
            {value && (
              <button
                type="button"
                onClick={() => onChange('')}
                className="text-xs font-medium text-slate-500 hover:text-red-600 whitespace-nowrap shrink-0"
              >
                Use Default
              </button>
            )}
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="text"
              value={value}
              onChange={(e) => onChange(e.target.value)}
              placeholder="Paste image URL or upload a file →"
              className="flex-1 min-w-0 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
            />
            <label className="inline-flex items-center justify-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 cursor-pointer whitespace-nowrap shrink-0 min-h-[36px]">
              <Upload className="h-3.5 w-3.5" />
              {uploadingSlot === slotKey ? 'Uploading…' : 'Upload Image'}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                className="sr-only"
                disabled={uploadingSlot === slotKey}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) {
                    void uploadImageFile(slotKey, file, onChange);
                  }
                  e.target.value = '';
                }}
              />
            </label>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <div
      className="min-h-screen bg-slate-50 text-slate-900 flex"
      style={{fontFamily: "'Plus Jakarta Sans', system-ui, sans-serif"}}
    >
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Left Sidebar (Desktop static, Mobile slide-over) */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-64 bg-slate-950 text-slate-100 flex flex-col border-r border-slate-800 transition-transform duration-200 lg:static lg:translate-x-0 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between px-5 h-16 border-b border-slate-800">
          <span className="text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            BVN Admin Console
          </span>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="p-2 text-slate-400 hover:text-white lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Admin navigation">
          {navItems.map((item) => {
            const active = tab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setTab(item.key);
                  setSidebarOpen(false);
                }}
                className={`w-full flex items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#d71920] text-white'
                    : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  {item.icon}
                  <span className="truncate">{item.label}</span>
                </span>
                {item.count !== undefined && (
                  <span
                    className={`font-mono text-xs tabular-nums ${
                      active ? 'text-white/90' : 'text-slate-400'
                    }`}
                  >
                    {item.count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-800 space-y-1">
          <div className="px-3 py-2">
            <p className="text-xs font-medium text-white truncate">
              {admin?.name || 'Administrator'}
            </p>
            <p className="text-xs text-slate-400 truncate">
              {admin?.email || 'admin@bestvideonetwork.com'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onExitToSite('/')}
            className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-white transition-colors"
          >
            <ExternalLink className="h-4 w-4" />
            View Live Website
          </button>
          <button
            type="button"
            onClick={() => {
              setToken(null);
              setAdmin(null);
            }}
            className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-300 hover:bg-slate-900 hover:text-red-300 transition-colors"
          >
            <LogOut className="h-4 w-4" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar (3-zone contract) */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation menu"
              className="p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0 truncate">
              <span className="text-slate-400 hidden sm:inline">BVN Admin</span>
              <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <h1 className="font-semibold text-slate-900 truncate">
                {pageTitleMap[tab]}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => void loadWorkspaceData()}
              disabled={dataLoading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 min-h-[38px]"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${dataLoading ? 'animate-spin' : ''}`}
              />
              <span className="hidden sm:inline">Refresh</span>
            </button>
            {tab === 'cms' ? (
              <button
                type="button"
                onClick={() => void handleSaveCms()}
                disabled={cmsSaving || !cmsDraft}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#d71920] px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60 whitespace-nowrap shrink-0 min-h-[38px]"
              >
                <Save className="h-3.5 w-3.5" />
                {cmsSaving ? 'Saving…' : 'Save Changes'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setTab('crm');
                  setShowAddClient(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap shrink-0 min-h-[38px]"
              >
                <Plus className="h-3.5 w-3.5" />
                Add Client
              </button>
            )}
          </div>
        </header>

        {/* Feedback Banner */}
        {toast && (
          <div className="px-4 sm:px-6 pt-4 max-w-[1280px] w-full mx-auto">
            <div
              role="status"
              className={`rounded-lg border px-4 py-3 text-sm font-medium flex items-center justify-between gap-3 ${
                toast.type === 'ok'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : 'border-red-200 bg-red-50 text-red-800'
              }`}
            >
              <span>{toast.text}</span>
              <button
                type="button"
                onClick={() => setToast(null)}
                aria-label="Dismiss notification"
                className="p-1 opacity-70 hover:opacity-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Viewport Container */}
        <main className="flex-1 p-4 sm:p-6 max-w-[1280px] w-full mx-auto space-y-6">
          {/* ================= OVERVIEW TAB ================= */}
          {tab === 'overview' && (
            <div className="space-y-6">
              {/* 4 KPI Strip */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">
                    Website Order Leads
                  </p>
                  <p
                    className="mt-2 text-3xl font-bold text-slate-900 tabular-nums"
                    style={{fontFamily: "'JetBrains Mono', monospace"}}
                  >
                    {stats.totalLeads}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {stats.newLeads} awaiting first contact
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">
                    Emails & Inquiries
                  </p>
                  <p
                    className="mt-2 text-3xl font-bold text-slate-900 tabular-nums"
                    style={{fontFamily: "'JetBrains Mono', monospace"}}
                  >
                    {stats.totalMsgs}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    {stats.unreadMsgs} unread messages
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">
                    Active CRM Clients
                  </p>
                  <p
                    className="mt-2 text-3xl font-bold text-slate-900 tabular-nums"
                    style={{fontFamily: "'JetBrains Mono', monospace"}}
                  >
                    {stats.activeClients}
                  </p>
                  <p className="mt-1 text-xs text-slate-500 tabular-nums">
                    Out of {stats.totalClients} total records
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-white p-5">
                  <p className="text-xs font-medium text-slate-500">
                    Active Monthly Revenue
                  </p>
                  <p
                    className="mt-2 text-3xl font-bold text-slate-900 tabular-nums"
                    style={{fontFamily: "'JetBrains Mono', monospace"}}
                  >
                    ${stats.mrr.toLocaleString()}
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Active & VIP recurring plans
                  </p>
                </div>
              </div>

              {/* Quick Management Shortcuts */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => setTab('cms')}
                  className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">
                      Update Website Images & Text
                    </span>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Upload hero screen ads, logo, ninja portraits, and update
                    pricing or contact copy.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('inbox')}
                  className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">
                      Review Direct Website Emails
                    </span>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Read every message from the contact page and track replies
                    directly inside CRM.
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setTab('crm')}
                  className="text-left rounded-xl border border-slate-200 bg-white p-5 hover:border-slate-300 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-slate-900">
                      Organize Client CRM Pipeline
                    </span>
                    <ChevronRight className="h-4 w-4 text-slate-400" />
                  </div>
                  <p className="mt-1.5 text-xs text-slate-500">
                    Track client stages, screen counts, renewal follow-ups, and
                    activity notes.
                  </p>
                </button>
              </div>

              {/* Recent Leads & Recent Emails */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Latest Order Leads
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('leads')}
                      className="text-xs font-medium text-[#d71920] hover:underline"
                    >
                      View all
                    </button>
                  </div>
                  {leads.length === 0 ? (
                    <div className="p-8 text-center">
                      <p className="text-sm font-medium text-slate-700">
                        No website order leads yet
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Submissions from the Order page will automatically
                        appear here and sync into your CRM.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {leads.slice(0, 5).map((lead) => (
                        <button
                          key={lead.id}
                          type="button"
                          onClick={() => {
                            setSelectedLeadId(lead.id);
                            setTab('leads');
                          }}
                          className="w-full px-5 py-3.5 text-left hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {lead.businessName}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {lead.contactName} · {lead.plan.toUpperCase()} ·{' '}
                              <span className="tabular-nums">
                                {formatDate(lead.createdAt)}
                              </span>
                            </p>
                          </div>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${LEAD_STATUS_META[lead.status].cls}`}
                          >
                            {LEAD_STATUS_META[lead.status].label}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>

                <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Recent Website Emails
                    </h2>
                    <button
                      type="button"
                      onClick={() => setTab('inbox')}
                      className="text-xs font-medium text-[#d71920] hover:underline"
                    >
                      Open inbox
                    </button>
                  </div>
                  {messages.length === 0 ? (
                    <div className="p-8 text-center">
                      <p className="text-sm font-medium text-slate-700">
                        No contact emails received yet
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Inquiries submitted via the Contact page will arrive
                        directly in this inbox.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {messages.slice(0, 5).map((msg) => (
                        <button
                          key={msg.id}
                          type="button"
                          onClick={() => {
                            void handleSelectMessage(msg);
                            setTab('inbox');
                          }}
                          className="w-full px-5 py-3.5 text-left hover:bg-slate-50 flex items-center justify-between gap-3 transition-colors"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium text-slate-900 truncate">
                              {msg.name}{' '}
                              {msg.businessName ? `(${msg.businessName})` : ''}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {msg.topic} ·{' '}
                              <span className="tabular-nums">
                                {formatDateTime(msg.createdAt)}
                              </span>
                            </p>
                          </div>
                          <span
                            className={`rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap shrink-0 ${MESSAGE_STATUS_META[msg.status].cls}`}
                          >
                            {MESSAGE_STATUS_META[msg.status].label}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </section>
              </div>
            </div>
          )}

          {/* ================= LEADS & ORDERS TAB ================= */}
          {tab === 'leads' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={leadSearch}
                    onChange={(e) => setLeadSearch(e.target.value)}
                    placeholder="Search business, contact, email, phone…"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
                    {(
                      [
                        ['all', 'All'],
                        ['new', 'New'],
                        ['contacted', 'Contacted'],
                        ['qualified', 'Qualified'],
                        ['won', 'Won'],
                        ['archived', 'Archived'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setLeadFilter(key)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          leadFilter === key
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      triggerCsvDownload(
                        'bvn-leads.csv',
                        [
                          'Business',
                          'Contact',
                          'Phone',
                          'Email',
                          'City',
                          'State',
                          'Plan',
                          'Payment',
                          'Status',
                          'Created',
                        ],
                        filteredLeads.map((l) => [
                          l.businessName,
                          l.contactName,
                          l.phone,
                          l.email,
                          l.city,
                          l.state,
                          l.plan,
                          l.paymentOption,
                          l.status,
                          l.createdAt,
                        ]),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    CSV
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                <div
                  className={`${
                    selectedLead ? 'lg:col-span-7' : 'lg:col-span-12'
                  } rounded-xl border border-slate-200 bg-white overflow-hidden`}
                >
                  {filteredLeads.length === 0 ? (
                    <div className="p-10 text-center">
                      <p className="text-sm font-medium text-slate-800">
                        No matching order leads found
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        When prospects fill out the Order form on the website,
                        their complete request appears here.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                            <th className="py-3 px-4">Business & Contact</th>
                            <th className="py-3 px-4">Plan</th>
                            <th className="py-3 px-4 hidden sm:table-cell">
                              Location
                            </th>
                            <th className="py-3 px-4">Date</th>
                            <th className="py-3 px-4">Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {filteredLeads.map((lead) => (
                            <tr
                              key={lead.id}
                              onClick={() => setSelectedLeadId(lead.id)}
                              className={`cursor-pointer transition-colors ${
                                selectedLeadId === lead.id
                                  ? 'bg-red-50/40'
                                  : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="py-3 px-4">
                                <p className="font-medium text-slate-900">
                                  {lead.businessName}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {lead.contactName} · {lead.phone}
                                </p>
                              </td>
                              <td className="py-3 px-4">
                                <p className="font-medium text-slate-800 uppercase text-xs">
                                  {lead.plan}
                                </p>
                                <p className="text-xs text-slate-500 capitalize">
                                  {lead.paymentOption}
                                </p>
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-600 hidden sm:table-cell">
                                {[lead.city, lead.state]
                                  .filter(Boolean)
                                  .join(', ') || '—'}
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-500 tabular-nums whitespace-nowrap">
                                {formatDate(lead.createdAt)}
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${LEAD_STATUS_META[lead.status].cls}`}
                                >
                                  {LEAD_STATUS_META[lead.status].label}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {selectedLead && (
                  <aside className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                      <div>
                        <p className="text-xs text-slate-500 tabular-nums">
                          Submitted {formatDateTime(selectedLead.createdAt)}
                        </p>
                        <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                          {selectedLead.businessName}
                        </h3>
                        <p className="text-sm text-slate-600">
                          {selectedLead.contactName}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedLeadId(null)}
                        aria-label="Close lead details"
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 text-xs">
                      <div>
                        <span className="text-slate-500 block">Phone</span>
                        <a
                          href={`tel:${selectedLead.phone}`}
                          className="font-medium text-slate-900 hover:underline tabular-nums"
                        >
                          {selectedLead.phone}
                        </a>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Email</span>
                        <a
                          href={`mailto:${selectedLead.email}`}
                          className="font-medium text-slate-900 hover:underline break-all"
                        >
                          {selectedLead.email}
                        </a>
                      </div>
                      <div className="col-span-2">
                        <span className="text-slate-500 block">
                          Installation Address
                        </span>
                        <span className="font-medium text-slate-900">
                          {[
                            selectedLead.address,
                            selectedLead.city,
                            selectedLead.state,
                            selectedLead.zip,
                          ]
                            .filter(Boolean)
                            .join(', ') || '—'}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">
                          Selected Plan
                        </span>
                        <span className="font-semibold text-slate-900 uppercase">
                          {selectedLead.plan} ({selectedLead.paymentOption})
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500 block">Signature</span>
                        <span className="font-medium text-slate-900">
                          {selectedLead.signature || '—'} (
                          {selectedLead.signedDate || '—'})
                        </span>
                      </div>
                      {selectedLead.addons.length > 0 && (
                        <div className="col-span-2">
                          <span className="text-slate-500 block">Add-ons</span>
                          <span className="font-medium text-slate-900">
                            {selectedLead.addons.join(' · ')}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Lead Status
                      </label>
                      <select
                        value={selectedLead.status}
                        onChange={(e) =>
                          void handleUpdateLead(selectedLead.id, {
                            status: e.target.value as LeadStatus,
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      >
                        <option value="new">New Lead</option>
                        <option value="contacted">Contacted</option>
                        <option value="qualified">Qualified</option>
                        <option value="won">Closed Won</option>
                        <option value="archived">Archived</option>
                      </select>
                    </div>

                    <div className="space-y-2">
                      <label className="block text-xs font-semibold text-slate-700">
                        Internal Follow-Up Notes
                      </label>
                      <textarea
                        rows={3}
                        value={leadNoteDraft}
                        onChange={(e) => setLeadNoteDraft(e.target.value)}
                        placeholder="Record call outcomes, installation schedule, or pricing notes…"
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                      <div className="flex items-center justify-between gap-2 pt-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateLead(selectedLead.id, {
                                notes: leadNoteDraft,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                          >
                            <Save className="h-3.5 w-3.5" />
                            Save Notes
                          </button>
                          {selectedLead.clientId && (
                            <button
                              type="button"
                              onClick={() =>
                                openClientInCrm(selectedLead.clientId)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Open in CRM
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDeleteLead(selectedLead.id)}
                          aria-label="Delete lead"
                          className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </aside>
                )}
              </div>
            </div>
          )}

          {/* ================= EMAILS & INBOX TAB ================= */}
          {tab === 'inbox' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={msgSearch}
                    onChange={(e) => setMsgSearch(e.target.value)}
                    placeholder="Search sender, business, topic, or message…"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
                  {(
                    [
                      ['all', 'All'],
                      ['unread', 'Unread'],
                      ['read', 'Read'],
                      ['replied', 'Replied'],
                      ['archived', 'Archived'],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setMsgFilter(key)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        msgFilter === key
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Mail List */}
                <div className="lg:col-span-5 rounded-xl border border-slate-200 bg-white overflow-hidden">
                  {filteredMessages.length === 0 ? (
                    <div className="p-10 text-center">
                      <p className="text-sm font-medium text-slate-800">
                        Inbox is empty
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Emails sent from the website Contact page appear here in
                        real time.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {filteredMessages.map((msg) => {
                        const active = selectedMsgId === msg.id;
                        return (
                          <button
                            key={msg.id}
                            type="button"
                            onClick={() => void handleSelectMessage(msg)}
                            className={`w-full text-left px-4 py-3.5 transition-colors ${
                              active ? 'bg-red-50/40' : 'hover:bg-slate-50'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span
                                className={`text-sm truncate ${
                                  msg.status === 'unread'
                                    ? 'font-bold text-slate-950'
                                    : 'font-medium text-slate-800'
                                }`}
                              >
                                {msg.name}
                              </span>
                              <span className="text-xs text-slate-500 tabular-nums shrink-0">
                                {formatDate(msg.createdAt)}
                              </span>
                            </div>
                            <p className="text-xs text-slate-600 mt-0.5 truncate">
                              {msg.topic}
                              {msg.businessName ? ` · ${msg.businessName}` : ''}
                            </p>
                            <p className="text-xs text-slate-500 mt-1 line-clamp-2">
                              {msg.message}
                            </p>
                            <div className="mt-2">
                              <span
                                className={`inline-block rounded-md border px-2 py-0.5 text-[11px] font-medium ${MESSAGE_STATUS_META[msg.status].cls}`}
                              >
                                {MESSAGE_STATUS_META[msg.status].label}
                              </span>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Email Reader */}
                <div className="lg:col-span-7 rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
                  {!selectedMessage ? (
                    <div className="py-16 text-center">
                      <Mail className="h-8 w-8 text-slate-300 mx-auto mb-3" />
                      <p className="text-sm font-medium text-slate-700">
                        Select an email message to read and respond
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-5">
                      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
                        <div>
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span>{selectedMessage.topic}</span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">
                              {formatDateTime(selectedMessage.createdAt)}
                            </span>
                          </div>
                          <h3 className="text-lg font-bold text-slate-900 mt-1">
                            {selectedMessage.name}
                            {selectedMessage.businessName
                              ? ` — ${selectedMessage.businessName}`
                              : ''}
                          </h3>
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                            <a
                              href={`mailto:${selectedMessage.email}`}
                              className="inline-flex items-center gap-1 hover:text-slate-900 hover:underline"
                            >
                              <Mail className="h-3.5 w-3.5" />
                              {selectedMessage.email}
                            </a>
                            {selectedMessage.phone && (
                              <a
                                href={`tel:${selectedMessage.phone}`}
                                className="inline-flex items-center gap-1 tabular-nums hover:text-slate-900 hover:underline"
                              >
                                <Phone className="h-3.5 w-3.5" />
                                {selectedMessage.phone}
                              </a>
                            )}
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <select
                            value={selectedMessage.status}
                            onChange={(e) =>
                              void handleUpdateMessage(selectedMessage.id, {
                                status: e.target.value as MessageStatus,
                              })
                            }
                            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                          >
                            <option value="unread">Unread</option>
                            <option value="read">Read</option>
                            <option value="replied">Replied</option>
                            <option value="archived">Archived</option>
                          </select>
                          <button
                            type="button"
                            onClick={() =>
                              void handleDeleteMessage(selectedMessage.id)
                            }
                            aria-label="Delete message"
                            className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      <div className="rounded-lg bg-slate-50 border border-slate-200/80 p-4 text-sm text-slate-800 whitespace-pre-wrap leading-relaxed">
                        {selectedMessage.message}
                      </div>

                      <div className="space-y-3 pt-2 border-t border-slate-100">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <label className="text-xs font-semibold text-slate-700">
                            Reply Log & Follow-Up Notes
                          </label>
                          <a
                            href={`mailto:${selectedMessage.email}?subject=${encodeURIComponent(`Re: ${selectedMessage.topic} — Best Video Network`)}`}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#d71920] hover:underline"
                          >
                            <Mail className="h-3.5 w-3.5" />
                            Reply via Email App
                          </a>
                        </div>
                        <textarea
                          rows={3}
                          value={msgReplyDraft}
                          onChange={(e) => setMsgReplyDraft(e.target.value)}
                          placeholder="Log what you replied or next action needed…"
                          className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() =>
                              void handleUpdateMessage(selectedMessage.id, {
                                status: 'replied',
                                replyNote: msgReplyDraft,
                              })
                            }
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#d71920] px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
                          >
                            <Check className="h-3.5 w-3.5" />
                            Save Note & Mark Replied
                          </button>
                          {selectedMessage.clientId && (
                            <button
                              type="button"
                              onClick={() =>
                                openClientInCrm(selectedMessage.clientId)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                              Open Client in CRM
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* ================= CLIENT CRM TAB ================= */}
          {tab === 'crm' && (
            <div className="space-y-4">
              {/* Pipeline Filter + Search + CSV */}
              <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                <div className="relative flex-1 max-w-md">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={crmSearch}
                    onChange={(e) => setCrmSearch(e.target.value)}
                    placeholder="Search client business, contact, city, email…"
                    className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                  <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto max-w-full">
                    {(
                      [
                        ['all', 'All'],
                        ['lead', 'New Lead'],
                        ['contacted', 'Contacted'],
                        ['proposal', 'Proposal'],
                        ['active', 'Active'],
                        ['vip', 'VIP'],
                        ['paused', 'Paused'],
                      ] as const
                    ).map(([key, label]) => (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setCrmFilter(key)}
                        className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                          crmFilter === key
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      triggerCsvDownload(
                        'bvn-crm-clients.csv',
                        [
                          'Business',
                          'Contact',
                          'Email',
                          'Phone',
                          'City',
                          'State',
                          'Stage',
                          'Plan',
                          'Monthly Value',
                          'Screens',
                          'Next Follow Up',
                          'Source',
                        ],
                        filteredClients.map((c) => [
                          c.businessName,
                          c.contactName,
                          c.email,
                          c.phone,
                          c.city,
                          c.state,
                          c.stage,
                          c.plan,
                          c.monthlyValue,
                          c.screenCount,
                          c.nextFollowUp,
                          c.source,
                        ]),
                      )
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Export CSV
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* CRM Directory Table */}
                <div
                  className={`${
                    clientEditDraft ? 'lg:col-span-7' : 'lg:col-span-12'
                  } rounded-xl border border-slate-200 bg-white overflow-hidden`}
                >
                  {filteredClients.length === 0 ? (
                    <div className="p-10 text-center space-y-3">
                      <p className="text-sm font-medium text-slate-800">
                        No clients in this CRM view yet
                      </p>
                      <p className="text-xs text-slate-500 max-w-md mx-auto">
                        Every website Order and Contact inquiry creates a CRM
                        client automatically, or you can add existing clients
                        manually.
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowAddClient(true)}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#d71920] px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        <Plus className="h-4 w-4" />
                        Add First Client
                      </button>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-semibold text-slate-600">
                            <th className="py-3 px-4">Client / Business</th>
                            <th className="py-3 px-4">Stage</th>
                            <th className="py-3 px-4">Plan & MRR</th>
                            <th className="py-3 px-4 hidden sm:table-cell">
                              Follow-Up
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 text-sm">
                          {filteredClients.map((client) => (
                            <tr
                              key={client.id}
                              onClick={() => setSelectedClientId(client.id)}
                              className={`cursor-pointer transition-colors ${
                                selectedClientId === client.id
                                  ? 'bg-red-50/40'
                                  : 'hover:bg-slate-50'
                              }`}
                            >
                              <td className="py-3 px-4">
                                <p className="font-semibold text-slate-900">
                                  {client.businessName}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {client.contactName}
                                  {client.phone ? ` · ${client.phone}` : ''}
                                </p>
                              </td>
                              <td className="py-3 px-4">
                                <span
                                  className={`inline-block rounded-md border px-2 py-0.5 text-xs font-medium whitespace-nowrap ${CLIENT_STAGE_META[client.stage].cls}`}
                                >
                                  {CLIENT_STAGE_META[client.stage].label}
                                </span>
                              </td>
                              <td className="py-3 px-4">
                                <p className="text-xs font-semibold uppercase text-slate-800">
                                  {client.plan}
                                </p>
                                <p className="text-xs text-slate-500 tabular-nums">
                                  ${client.monthlyValue}/mo ·{' '}
                                  {client.screenCount} scr
                                </p>
                              </td>
                              <td className="py-3 px-4 text-xs text-slate-600 tabular-nums hidden sm:table-cell">
                                {client.nextFollowUp || '—'}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* CRM Client Profile & Notes Timeline */}
                {clientEditDraft && (
                  <aside className="lg:col-span-5 rounded-xl border border-slate-200 bg-white p-5 space-y-5">
                    <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
                      <div>
                        <p className="text-xs text-slate-500">
                          Source: {clientEditDraft.source} · Updated{' '}
                          <span className="tabular-nums">
                            {formatDate(clientEditDraft.updatedAt)}
                          </span>
                        </p>
                        <h3 className="text-lg font-bold text-slate-900 mt-0.5">
                          {clientEditDraft.businessName}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedClientId(null)}
                        aria-label="Close client profile"
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                      <div className="sm:col-span-2">
                        <label className="block font-medium text-slate-600 mb-1">
                          Business Name
                        </label>
                        <input
                          type="text"
                          value={clientEditDraft.businessName}
                          onChange={(e) =>
                            setClientEditDraft({
                              ...clientEditDraft,
                              businessName: e.target.value,
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          Contact Person
                        </label>
                        <input
                          type="text"
                          value={clientEditDraft.contactName}
                          onChange={(e) =>
                            setClientEditDraft({
                              ...clientEditDraft,
                              contactName: e.target.value,
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          Phone
                        </label>
                        <input
                          type="text"
                          value={clientEditDraft.phone}
                          onChange={(e) =>
                            setClientEditDraft({
                              ...clientEditDraft,
                              phone: e.target.value,
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-medium text-slate-600 mb-1">
                          Email
                        </label>
                        <input
                          type="email"
                          value={clientEditDraft.email}
                          onChange={(e) =>
                            setClientEditDraft({
                              ...clientEditDraft,
                              email: e.target.value,
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          Pipeline Stage
                        </label>
                        <select
                          value={clientEditDraft.stage}
                          onChange={(e) =>
                            setClientEditDraft({
                              ...clientEditDraft,
                              stage: e.target.value as ClientStage,
                            })
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                        >
                          <option value="lead">New Lead</option>
                          <option value="contacted">Contacted</option>
                          <option value="proposal">Proposal Sent</option>
                          <option value="active">Active Client</option>
                          <option value="vip">VIP Partner</option>
                          <option value="paused">Paused</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          Membership Plan
                        </label>
                        <select
                          value={clientEditDraft.plan}
                          onChange={(e) =>
                            setClientEditDraft({
                              ...clientEditDraft,
                              plan: e.target.value,
                            })
                          }
                          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                        >
                          <option value="starter">Starter</option>
                          <option value="premier">Premier</option>
                          <option value="vip">VIP</option>
                          <option value="custom">Custom</option>
                        </select>
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          Monthly Value ($)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={clientEditDraft.monthlyValue}
                          onChange={(e) =>
                            setClientEditDraft({
                              ...clientEditDraft,
                              monthlyValue: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          Screens Active
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={clientEditDraft.screenCount}
                          onChange={(e) =>
                            setClientEditDraft({
                              ...clientEditDraft,
                              screenCount: Number(e.target.value) || 0,
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900 tabular-nums"
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block font-medium text-slate-600 mb-1">
                          Next Follow-Up Date
                        </label>
                        <input
                          type="date"
                          value={clientEditDraft.nextFollowUp}
                          onChange={(e) =>
                            setClientEditDraft({
                              ...clientEditDraft,
                              nextFollowUp: e.target.value,
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => void handleSaveClientEdit()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                      >
                        <Save className="h-3.5 w-3.5" />
                        Save Client Profile
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void handleDeleteClient(clientEditDraft.id)
                        }
                        aria-label="Delete client"
                        className="p-2 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>

                    {/* Activity Notes Timeline */}
                    <div className="pt-4 border-t border-slate-200 space-y-3">
                      <h4 className="text-xs font-semibold text-slate-800 uppercase tracking-wide">
                        CRM Activity & Notes
                      </h4>
                      <form
                        onSubmit={handleAddClientNote}
                        className="flex gap-2"
                      >
                        <input
                          type="text"
                          value={newClientNote}
                          onChange={(e) => setNewClientNote(e.target.value)}
                          placeholder="Log call, ad artwork update, or renewal note…"
                          className="flex-1 min-w-0 rounded-md border border-slate-300 px-3 py-2 text-xs text-slate-900 focus:border-slate-900 focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1 rounded-md bg-[#d71920] px-3 py-2 text-xs font-semibold text-white hover:bg-red-700 shrink-0"
                        >
                          <MessageSquarePlus className="h-3.5 w-3.5" />
                          Add
                        </button>
                      </form>

                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        {clientEditDraft.notes.length === 0 ? (
                          <p className="text-xs text-slate-500">
                            No activity notes recorded yet.
                          </p>
                        ) : (
                          clientEditDraft.notes.map((note) => (
                            <div
                              key={note.id}
                              className="rounded-lg bg-slate-50 border border-slate-200/80 p-3 text-xs"
                            >
                              <div className="flex items-center justify-between gap-2 text-slate-500 mb-1">
                                <span className="font-medium text-slate-700">
                                  {note.author}
                                </span>
                                <span className="tabular-nums">
                                  {formatDateTime(note.createdAt)}
                                </span>
                              </div>
                              <p className="text-slate-800 leading-relaxed">
                                {note.text}
                              </p>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </aside>
                )}
              </div>
            </div>
          )}

          {/* ================= WEBSITE CONTENT & IMAGES (CMS) TAB ================= */}
          {tab === 'cms' && cmsDraft && (
            <div className="space-y-5">
              {/* Sub-tabs + Reset */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-lg overflow-x-auto">
                  {(
                    [
                      ['hero-images', 'Hero & Screen Ads'],
                      ['team-images', 'Team Ninjas'],
                      ['text-pricing', 'Text & Pricing'],
                      ['media-library', `Media Library (${mediaItems.length})`],
                    ] as const
                  ).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setCmsSubTab(key)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        cmsSubTab === key
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => void handleResetCms()}
                  disabled={cmsSaving}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Defaults
                </button>
              </div>

              {/* 1. Hero, Brand & 4 Video Wall Screen Ads */}
              {cmsSubTab === 'hero-images' && (
                <div className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {renderSlotUploader(
                      'logo',
                      'Website Logo (Header & Footer)',
                      'PNG with transparent or clean white background recommended.',
                      cmsDraft.images.logoUrl,
                      (url) =>
                        setCmsDraft({
                          ...cmsDraft,
                          images: {...cmsDraft.images, logoUrl: url},
                        }),
                    )}
                    {renderSlotUploader(
                      'heroNinja',
                      'Homepage Hero Ninja Mascot',
                      'Displayed bottom-right in front of the 3D screen wall.',
                      cmsDraft.images.heroNinjaUrl,
                      (url) =>
                        setCmsDraft({
                          ...cmsDraft,
                          images: {...cmsDraft.images, heroNinjaUrl: url},
                        }),
                    )}
                  </div>

                  {/* 4 Crossfading Screen Slots */}
                  <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Homepage 4-Screen Ad Wall
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Each screen automatically crossfades between its
                        assigned ad images on the live homepage.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {(
                        [
                          ['main', 'Screen 4 — Center Featured Screen'],
                          ['cafe', 'Screen 1 — Top Left Screen'],
                          ['barber', 'Screen 2 — Top Right Screen'],
                          ['gym', 'Screen 3 — Bottom Left Screen'],
                        ] as const
                      ).map(([screenKey, title]) => {
                        const screen = cmsDraft.images.screens[screenKey];
                        return (
                          <div
                            key={screenKey}
                            className="rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3"
                          >
                            <div className="flex items-center justify-between gap-3">
                              <h4 className="text-sm font-semibold text-slate-900">
                                {title}
                              </h4>
                              <label className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0">
                                <Upload className="h-3.5 w-3.5" />
                                {uploadingSlot === `screen-${screenKey}`
                                  ? 'Uploading…'
                                  : 'Add Ad Image'}
                                <input
                                  type="file"
                                  accept="image/png,image/jpeg,image/webp,image/gif"
                                  className="sr-only"
                                  onChange={(e) => {
                                    const file = e.target.files?.[0];
                                    if (file) {
                                      void uploadImageFile(
                                        `screen-${screenKey}`,
                                        file,
                                        (url) =>
                                          setCmsDraft((prev) =>
                                            prev
                                              ? {
                                                  ...prev,
                                                  images: {
                                                    ...prev.images,
                                                    screens: {
                                                      ...prev.images.screens,
                                                      [screenKey]: {
                                                        ...prev.images.screens[
                                                          screenKey
                                                        ],
                                                        ads: [
                                                          ...prev.images.screens[
                                                            screenKey
                                                          ].ads,
                                                          url,
                                                        ],
                                                      },
                                                    },
                                                  },
                                                }
                                              : prev,
                                          ),
                                      );
                                    }
                                    e.target.value = '';
                                  }}
                                />
                              </label>
                            </div>

                            <div>
                              <label className="block text-xs font-medium text-slate-600 mb-1">
                                Screen Caption Label
                              </label>
                              <input
                                type="text"
                                value={screen.label}
                                onChange={(e) =>
                                  setCmsDraft({
                                    ...cmsDraft,
                                    images: {
                                      ...cmsDraft.images,
                                      screens: {
                                        ...cmsDraft.images.screens,
                                        [screenKey]: {
                                          ...screen,
                                          label: e.target.value,
                                        },
                                      },
                                    },
                                  })
                                }
                                className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                              />
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              {screen.ads.map((adUrl, idx) => (
                                <div
                                  key={`${screenKey}-${idx}`}
                                  className="relative group rounded-md border border-slate-200 bg-slate-900 overflow-hidden aspect-video"
                                >
                                  <img
                                    src={adUrl}
                                    alt={`${screen.label} ad ${idx + 1}`}
                                    referrerPolicy="no-referrer"
                                    className="h-full w-full object-cover"
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setCmsDraft({
                                        ...cmsDraft,
                                        images: {
                                          ...cmsDraft.images,
                                          screens: {
                                            ...cmsDraft.images.screens,
                                            [screenKey]: {
                                              ...screen,
                                              ads: screen.ads.filter(
                                                (_, i) => i !== idx,
                                              ),
                                            },
                                          },
                                        },
                                      })
                                    }
                                    aria-label="Remove screen ad"
                                    className="absolute top-1 right-1 h-6 w-6 rounded bg-slate-950/80 text-white flex items-center justify-center hover:bg-red-600"
                                  >
                                    <X className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              ))}
                            </div>

                            <div className="flex gap-2">
                              <input
                                type="text"
                                value={screenUrlInputs[screenKey]}
                                onChange={(e) =>
                                  setScreenUrlInputs({
                                    ...screenUrlInputs,
                                    [screenKey]: e.target.value,
                                  })
                                }
                                placeholder="Or paste ad image URL…"
                                className="flex-1 min-w-0 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  const u = screenUrlInputs[screenKey].trim();
                                  if (!u) return;
                                  const valid =
                                    (u.startsWith('/') && !u.startsWith('//')) ||
                                    /^https?:\/\//i.test(u);
                                  if (!valid) {
                                    showToast(
                                      'err',
                                      'Enter a valid /uploads/... path or https:// image URL.',
                                    );
                                    return;
                                  }
                                  setCmsDraft({
                                    ...cmsDraft,
                                    images: {
                                      ...cmsDraft.images,
                                      screens: {
                                        ...cmsDraft.images.screens,
                                        [screenKey]: {
                                          ...screen,
                                          ads: [...screen.ads, u],
                                        },
                                      },
                                    },
                                  });
                                  setScreenUrlInputs({
                                    ...screenUrlInputs,
                                    [screenKey]: '',
                                  });
                                }}
                                className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 shrink-0"
                              >
                                Add URL
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* 2. Team Ninjas Images */}
              {cmsSubTab === 'team-images' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {(
                    [
                      ['strategy', 'Step 01 — Strategy Ninja'],
                      ['content', 'Step 02 — Content Ninja'],
                      ['network', 'Step 03 — Network Ninja'],
                      ['tech', 'Step 04 — Tech Ninja'],
                      ['update', 'Step 05 — Update Ninja'],
                      ['results', 'Step 06 — Results Ninja'],
                    ] as const
                  ).map(([key, label]) => (
                    <React.Fragment key={key}>
                      {renderSlotUploader(
                        `ninja-${key}`,
                        label,
                        'Shown on Homepage Team section and Ninja profile pages.',
                        cmsDraft.images.ninjas[key],
                        (url) =>
                          setCmsDraft({
                            ...cmsDraft,
                            images: {
                              ...cmsDraft.images,
                              ninjas: {...cmsDraft.images.ninjas, [key]: url},
                            },
                          }),
                      )}
                    </React.Fragment>
                  ))}
                  {renderSlotUploader(
                    'resultsNinja',
                    'Real Results Chart Ninja',
                    'Displayed inside the Real Results animated growth section.',
                    cmsDraft.images.resultsNinjaUrl,
                    (url) =>
                      setCmsDraft({
                        ...cmsDraft,
                        images: {...cmsDraft.images, resultsNinjaUrl: url},
                      }),
                  )}
                </div>
              )}

              {/* 3. Editable Text & Pricing Copy */}
              {cmsSubTab === 'text-pricing' && (
                <div className="space-y-5">
                  <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">
                      Homepage Hero & Call-To-Action Copy
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          Hero Eyebrow
                        </label>
                        <input
                          type="text"
                          value={cmsDraft.text.heroEyebrow}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              text: {
                                ...cmsDraft.text,
                                heroEyebrow: e.target.value,
                              },
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block font-medium text-slate-600 mb-1">
                            Headline Start
                          </label>
                          <input
                            type="text"
                            value={cmsDraft.text.heroHeadlineStart}
                            onChange={(e) =>
                              setCmsDraft({
                                ...cmsDraft,
                                text: {
                                  ...cmsDraft.text,
                                  heroHeadlineStart: e.target.value,
                                },
                              })
                            }
                            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block font-medium text-slate-600 mb-1">
                            Red Accent Text
                          </label>
                          <input
                            type="text"
                            value={cmsDraft.text.heroHeadlineAccent}
                            onChange={(e) =>
                              setCmsDraft({
                                ...cmsDraft,
                                text: {
                                  ...cmsDraft.text,
                                  heroHeadlineAccent: e.target.value,
                                },
                              })
                            }
                            className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                          />
                        </div>
                      </div>
                      <div className="md:col-span-2">
                        <label className="block font-medium text-slate-600 mb-1">
                          Hero Subheadline
                        </label>
                        <textarea
                          rows={2}
                          value={cmsDraft.text.heroLead}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              text: {
                                ...cmsDraft.text,
                                heroLead: e.target.value,
                              },
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          Primary Button Label
                        </label>
                        <input
                          type="text"
                          value={cmsDraft.text.heroPrimaryCta}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              text: {
                                ...cmsDraft.text,
                                heroPrimaryCta: e.target.value,
                              },
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          Secondary Button Label
                        </label>
                        <input
                          type="text"
                          value={cmsDraft.text.heroSecondaryCta}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              text: {
                                ...cmsDraft.text,
                                heroSecondaryCta: e.target.value,
                              },
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm text-slate-900"
                        />
                      </div>
                    </div>
                  </section>

                  <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">
                      Membership Plan Pricing Numbers
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                      <div className="rounded-lg border border-slate-200 p-3.5 space-y-2.5">
                        <h4 className="font-semibold text-emerald-700">
                          Starter Plan
                        </h4>
                        <div>
                          <label className="block text-slate-600 mb-1">
                            Regular Monthly
                          </label>
                          <input
                            type="text"
                            value={cmsDraft.text.pricingStarterMonthly}
                            onChange={(e) =>
                              setCmsDraft({
                                ...cmsDraft,
                                text: {
                                  ...cmsDraft.text,
                                  pricingStarterMonthly: e.target.value,
                                },
                              })
                            }
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-600 mb-1">
                            Contract Rate
                          </label>
                          <input
                            type="text"
                            value={cmsDraft.text.pricingStarterContract}
                            onChange={(e) =>
                              setCmsDraft({
                                ...cmsDraft,
                                text: {
                                  ...cmsDraft.text,
                                  pricingStarterContract: e.target.value,
                                },
                              })
                            }
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-600 mb-1">
                            Grand Opening Promo
                          </label>
                          <input
                            type="text"
                            value={cmsDraft.text.pricingStarterPromo}
                            onChange={(e) =>
                              setCmsDraft({
                                ...cmsDraft,
                                text: {
                                  ...cmsDraft.text,
                                  pricingStarterPromo: e.target.value,
                                },
                              })
                            }
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 p-3.5 space-y-2.5">
                        <h4 className="font-semibold text-sky-700">
                          Premier Plan
                        </h4>
                        <div>
                          <label className="block text-slate-600 mb-1">
                            Regular Monthly
                          </label>
                          <input
                            type="text"
                            value={cmsDraft.text.pricingPremierMonthly}
                            onChange={(e) =>
                              setCmsDraft({
                                ...cmsDraft,
                                text: {
                                  ...cmsDraft.text,
                                  pricingPremierMonthly: e.target.value,
                                },
                              })
                            }
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-600 mb-1">
                            Contract Rate
                          </label>
                          <input
                            type="text"
                            value={cmsDraft.text.pricingPremierContract}
                            onChange={(e) =>
                              setCmsDraft({
                                ...cmsDraft,
                                text: {
                                  ...cmsDraft.text,
                                  pricingPremierContract: e.target.value,
                                },
                              })
                            }
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-600 mb-1">
                            Grand Opening Promo
                          </label>
                          <input
                            type="text"
                            value={cmsDraft.text.pricingPremierPromo}
                            onChange={(e) =>
                              setCmsDraft({
                                ...cmsDraft,
                                text: {
                                  ...cmsDraft.text,
                                  pricingPremierPromo: e.target.value,
                                },
                              })
                            }
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        </div>
                      </div>

                      <div className="rounded-lg border border-slate-200 p-3.5 space-y-2.5">
                        <h4 className="font-semibold text-red-700">VIP Plan</h4>
                        <div>
                          <label className="block text-slate-600 mb-1">
                            Regular Monthly
                          </label>
                          <input
                            type="text"
                            value={cmsDraft.text.pricingVipMonthly}
                            onChange={(e) =>
                              setCmsDraft({
                                ...cmsDraft,
                                text: {
                                  ...cmsDraft.text,
                                  pricingVipMonthly: e.target.value,
                                },
                              })
                            }
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-600 mb-1">
                            Contract Rate
                          </label>
                          <input
                            type="text"
                            value={cmsDraft.text.pricingVipContract}
                            onChange={(e) =>
                              setCmsDraft({
                                ...cmsDraft,
                                text: {
                                  ...cmsDraft.text,
                                  pricingVipContract: e.target.value,
                                },
                              })
                            }
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-slate-600 mb-1">
                            Grand Opening Promo
                          </label>
                          <input
                            type="text"
                            value={cmsDraft.text.pricingVipPromo}
                            onChange={(e) =>
                              setCmsDraft({
                                ...cmsDraft,
                                text: {
                                  ...cmsDraft.text,
                                  pricingVipPromo: e.target.value,
                                },
                              })
                            }
                            className="w-full rounded-md border border-slate-300 px-2.5 py-1.5 text-sm tabular-nums"
                          />
                        </div>
                      </div>
                    </div>
                  </section>

                  <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                    <h3 className="text-sm font-bold text-slate-900">
                      Contact Details & Footer Copy
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          Business Phone
                        </label>
                        <input
                          type="text"
                          value={cmsDraft.text.contactPhone}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              text: {
                                ...cmsDraft.text,
                                contactPhone: e.target.value,
                              },
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          Contact Email
                        </label>
                        <input
                          type="email"
                          value={cmsDraft.text.contactEmail}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              text: {
                                ...cmsDraft.text,
                                contactEmail: e.target.value,
                              },
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          CTA Band Headline
                        </label>
                        <input
                          type="text"
                          value={cmsDraft.text.ctaBandTitle}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              text: {
                                ...cmsDraft.text,
                                ctaBandTitle: e.target.value,
                              },
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block font-medium text-slate-600 mb-1">
                          CTA Band Subtitle
                        </label>
                        <input
                          type="text"
                          value={cmsDraft.text.ctaBandSubtitle}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              text: {
                                ...cmsDraft.text,
                                ctaBandSubtitle: e.target.value,
                              },
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="md:col-span-2">
                        <label className="block font-medium text-slate-600 mb-1">
                          Footer Brand Summary
                        </label>
                        <input
                          type="text"
                          value={cmsDraft.text.footerAboutText}
                          onChange={(e) =>
                            setCmsDraft({
                              ...cmsDraft,
                              text: {
                                ...cmsDraft.text,
                                footerAboutText: e.target.value,
                              },
                            })
                          }
                          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  </section>
                </div>
              )}

              {/* 4. Media Library */}
              {cmsSubTab === 'media-library' && (
                <div className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Uploaded Media Library
                      </h3>
                      <p className="text-xs text-slate-500">
                        Upload reusable images here or delete unused assets from
                        the server.
                      </p>
                    </div>
                    <label className="inline-flex items-center gap-1.5 rounded-lg bg-[#d71920] px-4 py-2 text-xs font-semibold text-white hover:bg-red-700 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      {uploadingSlot === 'library'
                        ? 'Uploading…'
                        : 'Upload New Image'}
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp,image/gif"
                        className="sr-only"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) {
                            void uploadImageFile('library', file, () => {
                              // Uploaded directly into library list
                            });
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>

                  {mediaItems.length === 0 ? (
                    <div className="py-12 text-center border border-dashed border-slate-200 rounded-lg">
                      <p className="text-sm font-medium text-slate-700">
                        No uploaded images yet
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        Images you upload for your logo, screen ads, or mascots
                        will be stored and listed here.
                      </p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
                      {mediaItems.map((item) => (
                        <div
                          key={item.filename}
                          className="rounded-lg border border-slate-200 overflow-hidden bg-slate-50 flex flex-col"
                        >
                          <div className="aspect-video bg-slate-900 overflow-hidden">
                            <img
                              src={item.url}
                              alt={item.filename}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </div>
                          <div className="p-2.5 flex-1 flex flex-col justify-between gap-2 text-xs">
                            <div>
                              <p className="font-medium text-slate-800 truncate">
                                {item.filename}
                              </p>
                              <p className="text-slate-500 tabular-nums">
                                {formatBytes(item.size)}
                              </p>
                            </div>
                            <div className="flex items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  void navigator.clipboard?.writeText(item.url);
                                  showToast('ok', `Copied ${item.url}`);
                                }}
                                className="text-xs font-medium text-slate-700 hover:text-slate-950 hover:underline"
                              >
                                Copy URL
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDeleteMedia(item.filename)
                                }
                                aria-label={`Delete ${item.filename}`}
                                className="text-slate-400 hover:text-red-600 p-1"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* ================= ADMIN SETTINGS TAB ================= */}
          {tab === 'settings' && (
            <div className="max-w-xl space-y-5">
              <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
                <h2 className="text-base font-bold text-slate-900">
                  Signed-In Account
                </h2>
                <p className="text-sm text-slate-600">
                  Signed in as{' '}
                  <strong className="text-slate-900">{admin?.name}</strong> (
                  {admin?.email}).
                </p>
                <p className="text-xs text-slate-500">
                  {authStatus?.envOverride
                    ? 'Admin authentication is currently controlled by the server ADMIN_PASSCODE environment variable.'
                    : 'Session tokens stay in memory during this browser session and verify every admin action on the server.'}
                </p>
              </section>

              {!authStatus?.envOverride && (
                <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-4">
                  <h2 className="text-base font-bold text-slate-900">
                    Change Admin Password
                  </h2>
                  <form onSubmit={handleChangePassword} className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Current Password
                      </label>
                      <input
                        type="password"
                        required
                        value={pwCurrent}
                        onChange={(e) => setPwCurrent(e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        New Password (minimum 8 characters)
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={pwNext}
                        onChange={(e) => setPwNext(e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Confirm New Password
                      </label>
                      <input
                        type="password"
                        required
                        minLength={8}
                        value={pwConfirm}
                        onChange={(e) => setPwConfirm(e.target.value)}
                        className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={pwSaving}
                      className="rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                    >
                      {pwSaving ? 'Updating…' : 'Update Password'}
                    </button>
                  </form>
                </section>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Add CRM Client Modal */}
      {showAddClient && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-5 sm:p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
              <h2 className="text-base font-bold text-slate-900">
                Add New CRM Client
              </h2>
              <button
                type="button"
                onClick={() => setShowAddClient(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleCreateClient} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Business Name *
                  </label>
                  <input
                    type="text"
                    required
                    value={newClientForm.businessName}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        businessName: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Contact Name
                  </label>
                  <input
                    type="text"
                    value={newClientForm.contactName}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        contactName: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Phone
                  </label>
                  <input
                    type="tel"
                    value={newClientForm.phone}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        phone: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Email
                  </label>
                  <input
                    type="email"
                    value={newClientForm.email}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        email: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    City
                  </label>
                  <input
                    type="text"
                    value={newClientForm.city}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        city: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    State
                  </label>
                  <input
                    type="text"
                    value={newClientForm.state}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        state: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Pipeline Stage
                  </label>
                  <select
                    value={newClientForm.stage}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        stage: e.target.value as ClientStage,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="lead">New Lead</option>
                    <option value="contacted">Contacted</option>
                    <option value="proposal">Proposal Sent</option>
                    <option value="active">Active Client</option>
                    <option value="vip">VIP Partner</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Plan
                  </label>
                  <select
                    value={newClientForm.plan}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        plan: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="starter">Starter</option>
                    <option value="premier">Premier</option>
                    <option value="vip">VIP</option>
                    <option value="custom">Custom</option>
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Monthly Value ($)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={newClientForm.monthlyValue}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        monthlyValue: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Next Follow-Up
                  </label>
                  <input
                    type="date"
                    value={newClientForm.nextFollowUp}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        nextFollowUp: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block font-medium text-slate-700 mb-1">
                    Initial Note
                  </label>
                  <textarea
                    rows={2}
                    value={newClientForm.initialNote}
                    onChange={(e) =>
                      setNewClientForm({
                        ...newClientForm,
                        initialNote: e.target.value,
                      })
                    }
                    className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddClient(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-[#d71920] px-4 py-2 text-xs font-semibold text-white hover:bg-red-700"
                >
                  Create Client
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
