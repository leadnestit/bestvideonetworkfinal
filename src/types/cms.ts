export type LeadStatus = 'new' | 'contacted' | 'qualified' | 'won' | 'archived';
export type MessageStatus = 'unread' | 'read' | 'replied' | 'archived';
export type ClientStage =
  | 'lead'
  | 'contacted'
  | 'proposal'
  | 'active'
  | 'vip'
  | 'paused';

export interface SiteContent {
  images: {
    logoUrl: string;
    heroNinjaUrl: string;
    resultsNinjaUrl: string;
    screens: {
      main: {label: string; ads: string[]};
      cafe: {label: string; ads: string[]};
      barber: {label: string; ads: string[]};
      gym: {label: string; ads: string[]};
    };
    ninjas: {
      strategy: string;
      content: string;
      network: string;
      tech: string;
      update: string;
      results: string;
    };
  };
  text: {
    heroEyebrow: string;
    heroHeadlineStart: string;
    heroHeadlineAccent: string;
    heroLead: string;
    heroPrimaryCta: string;
    heroSecondaryCta: string;
    ctaBandTitle: string;
    ctaBandSubtitle: string;
    contactPhone: string;
    contactEmail: string;
    contactHours: string;
    contactArea: string;
    pricingStarterMonthly: string;
    pricingStarterContract: string;
    pricingStarterPromo: string;
    pricingPremierMonthly: string;
    pricingPremierContract: string;
    pricingPremierPromo: string;
    pricingVipMonthly: string;
    pricingVipContract: string;
    pricingVipPromo: string;
    footerAboutText: string;
    footerPartnerText: string;
  };
  updatedAt: string;
}

export interface LeadRecord {
  id: string;
  businessName: string;
  contactName: string;
  phone: string;
  email: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  plan: string;
  paymentOption: string;
  addons: string[];
  serviceInterest?: string;
  signature: string;
  signedDate: string;
  status: LeadStatus;
  notes: string;
  clientId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface MessageRecord {
  id: string;
  name: string;
  businessName: string;
  email: string;
  phone: string;
  topic: string;
  message: string;
  status: MessageStatus;
  replyNote: string;
  clientId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface CrmNote {
  id: string;
  text: string;
  author: string;
  createdAt: string;
}

export interface CrmClient {
  id: string;
  businessName: string;
  contactName: string;
  email: string;
  phone: string;
  city: string;
  state: string;
  stage: ClientStage;
  plan: string;
  monthlyValue: number;
  screenCount: number;
  nextFollowUp: string;
  source: string;
  tags: string[];
  notes: CrmNote[];
  createdAt: string;
  updatedAt: string;
}

export interface MediaItem {
  filename: string;
  url: string;
  size: number;
  uploadedAt: string;
}
