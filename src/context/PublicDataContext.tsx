import React, { createContext, useContext, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useLocation } from 'react-router-dom';
import { apiFetch } from '../lib/api.ts';

export interface PublicBootstrapData {
  branding: {
    companyName: string;
    trainingCentreName: string;
    tagline: string;
    logoUrl: string | null;
    faviconUrl: string | null;
    primaryBlue: string;
    cyanAccent: string;
    skyLight: string;
    avianceGreen: string;
    darkNavy: string;
    lightBg: string;
    footerText: string;
    socialLinks: Record<string, string>;
    contactInfo: Record<string, string>;
  } | null;
  publicEnquiriesEnabled: boolean;
  allowGoogleSignIn: boolean;
  navigation: Array<{ id: number; label: string; path: string; sortOrder: number; isVisible: boolean; openInNewTab: boolean }>;
  pages: Array<{
    id: number;
    slug: string;
    title: string;
    heroEyebrow: string | null;
    heroTitle: string;
    heroSubtitle: string | null;
    heroImageUrl: string | null;
    contentJson: Record<string, any>;
    seoTitle: string | null;
    seoDescription: string | null;
    status: string;
  }>;
  categories: Array<{ id: number; name: string; slug: string; description: string | null }>;
  featuredCourses: any[];
  courses: any[];
  news: any[];
  faqs: any[];
  gallery: any[];
  venues: Array<{ id: number; name: string; location: string; capacity: number; roomType: string; equipment: string | null }>;
  isPreviewMode: boolean;
}

const PublicDataContext = createContext<{
  data: PublicBootstrapData | undefined;
  isLoading: boolean;
  isError: boolean;
  errorMessage: string | null;
  refetch: () => void;
} | null>(null);

export const PublicDataProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const isPreview = new URLSearchParams(location.search).get('preview') === '1';

  const { data, isLoading, isError, error, refetch } = useQuery<PublicBootstrapData>({
    queryKey: ['public-bootstrap', isPreview],
    queryFn: () => apiFetch<PublicBootstrapData>(`/api/public/bootstrap${isPreview ? '?preview=1' : ''}`),
    staleTime: 30000,
  });

  useEffect(() => {
    if (!data?.branding) return;
    const root = document.documentElement;
    root.style.setProperty('--aviance-blue', data.branding.primaryBlue || '#284898');
    root.style.setProperty('--aviance-cyan', data.branding.cyanAccent || '#00B0D8');
    root.style.setProperty('--aviance-sky', data.branding.skyLight || '#88D0E8');
    root.style.setProperty('--aviance-green', data.branding.avianceGreen || '#80C040');
    root.style.setProperty('--aviance-navy', data.branding.darkNavy || '#172B4D');
    root.style.setProperty('--aviance-bg', data.branding.lightBg || '#F5F8FC');
  }, [data?.branding]);

  return (
    <PublicDataContext.Provider
      value={{
        data,
        isLoading,
        isError,
        errorMessage: error instanceof Error ? error.message : null,
        refetch,
      }}
    >
      {children}
    </PublicDataContext.Provider>
  );
};

export function usePublicData() {
  const ctx = useContext(PublicDataContext);
  if (!ctx) throw new Error('usePublicData must be used inside PublicDataProvider');
  return ctx;
}
