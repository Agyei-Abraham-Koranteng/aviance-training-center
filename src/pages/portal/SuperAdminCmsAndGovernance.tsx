import React, { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
  LineChart,
  Line,
} from 'recharts';
import {
  Eye,
  Download,
  Printer,
  Plus,
  Trash2,
  Activity,
  Users,
  CheckCircle2,
  Clock,
  Wallet,
  Globe,
  BookOpen,
  Navigation,
  Newspaper,
  Image as ImageIcon,
  HelpCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch, fileToBase64, formatAccraDateTime } from '../../lib/api.ts';
import {
  Button,
  Card,
  ConfirmDialog,
  Input,
  ModalDialog,
  PageHeader,
  Select,
  SkeletonBlock,
  StatusLabel,
  Tabs,
  Textarea,
  UnsavedChangesBanner,
} from '../../components/ui/Primitives.tsx';
import { DataTable, DataTableColumn } from '../../components/ui/DataTable.tsx';
import { DonutDistributionChart, KpiCard, StaffCourseProgressChart } from '../../components/ui/ChartsAndKpis.tsx';

export const PublicCmsPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<'pages' | 'courses' | 'navigation' | 'news' | 'gallery' | 'faqs'>('pages');

  const { data: cms, isLoading } = useQuery<any>({
    queryKey: ['admin-cms-bundle'],
    queryFn: () => apiFetch('/api/admin/cms/bundle'),
  });

  const [editingPage, setEditingPage] = useState<any>(null);
  const [confirmPublishPage, setConfirmPublishPage] = useState<any>(null);
  const [pageTitle, setPageTitle] = useState('');
  const [heroEyebrow, setHeroEyebrow] = useState('');
  const [heroTitle, setHeroTitle] = useState('');
  const [heroSubtitle, setHeroSubtitle] = useState('');
  const [heroImageUrl, setHeroImageUrl] = useState('');
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');
  const [pageStatus, setPageStatus] = useState('published');
  const [pageScheduledAt, setPageScheduledAt] = useState('');
  const [contentJsonStr, setContentJsonStr] = useState('{}');
  const [pageDirty, setPageDirty] = useState(false);

  const [editingPubCourse, setEditingPubCourse] = useState<any>(null);
  const [pcTitle, setPcTitle] = useState('');
  const [pcSummary, setPcSummary] = useState('');
  const [pcDesc, setPcDesc] = useState('');
  const [pcObjectives, setPcObjectives] = useState('');
  const [pcStatus, setPcStatus] = useState('published');
  const [pcFeatured, setPcFeatured] = useState(false);

  const [newsOpen, setNewsOpen] = useState(false);
  const [newsTitle, setNewsTitle] = useState('');
  const [newsExcerpt, setNewsExcerpt] = useState('');
  const [newsContent, setNewsContent] = useState('');
  const [newsStatus, setNewsStatus] = useState('published');
  const [newsScheduledAt, setNewsScheduledAt] = useState('');
  const [newsCover, setNewsCover] = useState('');

  const [galTitle, setGalTitle] = useState('');
  const [galCaption, setGalCaption] = useState('');
  const [galCat, setGalCat] = useState('Facilities');
  const [galUrl, setGalUrl] = useState('');

  const [faqQ, setFaqQ] = useState('');
  const [faqA, setFaqA] = useState('');

  if (isLoading) return <SkeletonBlock className="h-96" />;

  const openPageEditor = (p: any) => {
    setEditingPage(p);
    setPageTitle(p.title);
    setHeroEyebrow(p.heroEyebrow || '');
    setHeroTitle(p.heroTitle || '');
    setHeroSubtitle(p.heroSubtitle || '');
    setHeroImageUrl(p.heroImageUrl || '');
    setSeoTitle(p.seoTitle || '');
    setSeoDescription(p.seoDescription || '');
    setPageStatus(p.status);
    setPageScheduledAt(p.scheduledPublishAt ? new Date(p.scheduledPublishAt).toISOString().slice(0, 16) : '');
    setContentJsonStr(JSON.stringify(p.contentJson || {}, null, 2));
    setPageDirty(false);
  };

  const handleUploadImage = async (file: File, onDone: (url: string) => void) => {
    try {
      const base64Data = await fileToBase64(file);
      const res = await apiFetch<{ url: string }>('/api/admin/upload', {
        method: 'POST',
        body: JSON.stringify({ fileName: file.name, mimeType: file.type, base64Data }),
      });
      onDone(res.url);
      toast.success('Image uploaded.');
    } catch (err: any) {
      toast.error(err.message || 'Image upload failed.');
    }
  };

  const savePageChanges = async (targetStatus?: string) => {
    if (!editingPage) return;
    let parsedJson = {};
    try {
      parsedJson = JSON.parse(contentJsonStr);
    } catch {
      toast.error('Content JSON must be valid JSON.');
      return;
    }
    const finalStatus = targetStatus || pageStatus;
    try {
      await apiFetch(`/api/admin/cms/pages/${editingPage.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          title: pageTitle,
          heroEyebrow,
          heroTitle,
          heroSubtitle,
          heroImageUrl,
          seoTitle,
          seoDescription,
          status: finalStatus,
          scheduledPublishAt: finalStatus === 'scheduled' && pageScheduledAt ? pageScheduledAt : null,
          contentJson: parsedJson,
        }),
      });
      toast.success(`Page "${pageTitle}" saved (${finalStatus}).`);
      setEditingPage(null);
      setConfirmPublishPage(null);
      setPageDirty(false);
      queryClient.invalidateQueries({ queryKey: ['admin-cms-bundle'] });
      queryClient.invalidateQueries({ queryKey: ['public-bootstrap'] });
    } catch (err: any) {
      toast.error(err.message || 'Failed to update page.');
    }
  };

  const savePubCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPubCourse) return;
    try {
      await apiFetch(`/api/admin/cms/public-courses/${editingPubCourse.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...editingPubCourse,
          title: pcTitle,
          summary: pcSummary,
          description: pcDesc,
          learningObjectives: pcObjectives,
          status: pcStatus,
          isFeatured: pcFeatured,
        }),
      });
      toast.success('Public catalogue programme updated.');
      setEditingPubCourse(null);
      queryClient.invalidateQueries({ queryKey: ['admin-cms-bundle'] });
      queryClient.invalidateQueries({ queryKey: ['public-bootstrap'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to update public programme.');
    }
  };

  const createNews = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/cms/news', {
        method: 'POST',
        body: JSON.stringify({
          title: newsTitle,
          excerpt: newsExcerpt,
          content: newsContent,
          coverImageUrl: newsCover,
          status: newsStatus,
          scheduledPublishAt: newsStatus === 'scheduled' && newsScheduledAt ? newsScheduledAt : null,
        }),
      });
      toast.success('News article saved.');
      setNewsOpen(false);
      setNewsTitle('');
      setNewsExcerpt('');
      setNewsContent('');
      setNewsScheduledAt('');
      queryClient.invalidateQueries({ queryKey: ['admin-cms-bundle'] });
      queryClient.invalidateQueries({ queryKey: ['public-bootstrap'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to save news article.');
    }
  };

  const addGallery = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/cms/gallery', {
        method: 'POST',
        body: JSON.stringify({ title: galTitle, caption: galCaption, category: galCat, imageUrl: galUrl, status: 'published' }),
      });
      toast.success('Gallery photo added.');
      setGalTitle('');
      setGalCaption('');
      setGalUrl('');
      queryClient.invalidateQueries({ queryKey: ['admin-cms-bundle'] });
      queryClient.invalidateQueries({ queryKey: ['public-bootstrap'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to add gallery photograph.');
    }
  };

  const addFaq = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/cms/faqs', {
        method: 'POST',
        body: JSON.stringify({ question: faqQ, answer: faqA, category: 'General', status: 'published' }),
      });
      toast.success('FAQ published.');
      setFaqQ('');
      setFaqA('');
      queryClient.invalidateQueries({ queryKey: ['admin-cms-bundle'] });
      queryClient.invalidateQueries({ queryKey: ['public-bootstrap'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to publish FAQ.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Editorial & Governance"
        title="Public Website Content Management (CMS)"
        description="Manage homepage, pages, public training catalogue, news, gallery, and FAQs"
        actions={
          <a
            href="/?preview=1"
            target="_blank"
            rel="noreferrer"
            className="min-h-[40px] inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-[var(--aviance-blue)] hover:bg-slate-50"
          >
            <Eye className="w-4 h-4" />
            <span>Preview Public Site</span>
          </a>
        }
      />

      <Tabs
        layoutId="cms-section-tabs"
        activeTab={tab}
        onChange={(id) => setTab(id as any)}
        tabs={[
          { id: 'pages', label: 'Pages & Homepage', count: (cms?.pages || []).length, icon: <Globe className="w-3.5 h-3.5" /> },
          { id: 'courses', label: 'Public Catalogue', count: (cms?.publicCourses || []).length, icon: <BookOpen className="w-3.5 h-3.5" /> },
          { id: 'navigation', label: 'Navigation', icon: <Navigation className="w-3.5 h-3.5" /> },
          { id: 'news', label: 'News Articles', count: (cms?.news || []).length, icon: <Newspaper className="w-3.5 h-3.5" /> },
          { id: 'gallery', label: 'Gallery', count: (cms?.gallery || []).length, icon: <ImageIcon className="w-3.5 h-3.5" /> },
          { id: 'faqs', label: 'FAQs', count: (cms?.faqs || []).length, icon: <HelpCircle className="w-3.5 h-3.5" /> },
        ]}
      />

      {tab === 'pages' && (
        <Card className="divide-y divide-slate-100">
          {(cms?.pages || []).map((p: any) => (
            <div key={p.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="font-mono text-xs text-[var(--aviance-blue)] font-semibold">/{p.slug === 'home' ? '' : p.slug}</span>
                  <StatusLabel status={p.status} />
                </div>
                <h2 className="text-base font-bold text-[var(--aviance-navy)] mt-1">{p.title}</h2>
                <p className="text-xs text-slate-500">{p.heroTitle}</p>
              </div>
              <Button size="sm" variant="outline" onClick={() => openPageEditor(p)}>
                Edit Page &amp; SEO
              </Button>
            </div>
          ))}
        </Card>
      )}

      {tab === 'courses' && (
        <Card className="divide-y divide-slate-100">
          {(cms?.publicCourses || []).map((pc: any) => (
            <div key={pc.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <StatusLabel status={pc.status} />
                  {pc.isFeatured && <span className="text-xs font-semibold text-[var(--aviance-cyan)]">Featured on Homepage</span>}
                </div>
                <h2 className="text-base font-bold text-[var(--aviance-navy)] mt-1">{pc.title}</h2>
                <p className="text-xs text-slate-500 line-clamp-1">{pc.summary}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditingPubCourse(pc);
                  setPcTitle(pc.title);
                  setPcSummary(pc.summary);
                  setPcDesc(pc.description);
                  setPcObjectives(pc.learningObjectives);
                  setPcStatus(pc.status);
                  setPcFeatured(pc.isFeatured);
                }}
              >
                Edit / Publish
              </Button>
            </div>
          ))}
        </Card>
      )}

      {tab === 'navigation' && (
        <Card className="p-6 space-y-4">
          <p className="text-xs text-slate-500">Toggle public top navigation link visibility.</p>
          <div className="divide-y divide-slate-100">
            {(cms?.navigation || []).map((item: any) => (
              <div key={item.id} className="py-3 flex items-center justify-between text-sm">
                <div>
                  <span className="font-semibold text-[var(--aviance-navy)]">{item.label}</span>
                  <span className="font-mono text-xs text-slate-400 ml-3">{item.path}</span>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const updated = cms.navigation.map((n: any) => (n.id === item.id ? { ...n, isVisible: !n.isVisible } : n));
                    await apiFetch('/api/admin/cms/navigation', { method: 'PUT', body: JSON.stringify({ items: updated }) });
                    toast.success('Navigation updated.');
                    queryClient.invalidateQueries({ queryKey: ['admin-cms-bundle'] });
                    queryClient.invalidateQueries({ queryKey: ['public-bootstrap'] });
                  }}
                >
                  {item.isVisible ? 'Visible (Hide)' : 'Hidden (Show)'}
                </Button>
              </div>
            ))}
          </div>
        </Card>
      )}

      {tab === 'news' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button size="sm" onClick={() => setNewsOpen(true)}>
              <Plus className="w-4 h-4" />
              <span>Create News Article</span>
            </Button>
          </div>
          <Card className="divide-y divide-slate-100">
            {(cms?.news || []).map((n: any) => (
              <div key={n.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <StatusLabel status={n.status} />
                  <h3 className="text-sm font-bold text-[var(--aviance-navy)] mt-1">{n.title}</h3>
                  <p className="text-xs text-slate-500">{n.excerpt}</p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    await apiFetch(`/api/admin/cms/news/${n.id}`, {
                      method: 'PUT',
                      body: JSON.stringify({ ...n, status: n.status === 'published' ? 'archived' : 'published' }),
                    });
                    toast.success('Article status updated.');
                    queryClient.invalidateQueries({ queryKey: ['admin-cms-bundle'] });
                  }}
                >
                  {n.status === 'published' ? 'Archive' : 'Publish'}
                </Button>
              </div>
            ))}
          </Card>
        </div>
      )}

      {tab === 'gallery' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-5 p-6 space-y-4 h-fit">
            <h2 className="text-base font-bold text-[var(--aviance-navy)]">Add Gallery Photograph</h2>
            <form onSubmit={addGallery} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Upload Image</label>
                <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && handleUploadImage(e.target.files[0], setGalUrl)} className="text-xs" />
              </div>
              <Input required value={galUrl} onChange={(e) => setGalUrl(e.target.value)} placeholder="Image URL (/uploads/...)" />
              <Input required value={galTitle} onChange={(e) => setGalTitle(e.target.value)} placeholder="Title" />
              <Input required value={galCaption} onChange={(e) => setGalCaption(e.target.value)} placeholder="Caption" />
              <Input required value={galCat} onChange={(e) => setGalCat(e.target.value)} placeholder="Category" />
              <Button type="submit" size="sm">Publish to Gallery</Button>
            </form>
          </Card>
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(cms?.gallery || []).map((g: any) => (
              <Card key={g.id} className="overflow-hidden">
                <img src={g.imageUrl} alt={g.title} className="w-full h-36 object-cover" />
                <div className="p-3.5 flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold truncate text-[var(--aviance-navy)]">{g.title}</p>
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/admin/cms/gallery/${g.id}`, { method: 'DELETE' });
                      queryClient.invalidateQueries({ queryKey: ['admin-cms-bundle'] });
                    }}
                    className="text-red-600 p-1.5 hover:bg-red-50 rounded-lg"
                    aria-label="Delete photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </Card>
            ))}
          </div>
        </div>
      )}

      {tab === 'faqs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-5 p-6 space-y-4 h-fit">
            <h2 className="text-base font-bold text-[var(--aviance-navy)]">Add FAQ</h2>
            <form onSubmit={addFaq} className="space-y-3">
              <Input required value={faqQ} onChange={(e) => setFaqQ(e.target.value)} placeholder="Question" />
              <Textarea required rows={4} value={faqA} onChange={(e) => setFaqA(e.target.value)} placeholder="Answer" />
              <Button type="submit" size="sm">Save FAQ</Button>
            </form>
          </Card>
          <Card className="lg:col-span-7 divide-y divide-slate-100">
            {(cms?.faqs || []).map((f: any) => (
              <div key={f.id} className="p-4 flex items-start justify-between gap-4">
                <div>
                  <p className="text-sm font-bold text-[var(--aviance-navy)]">{f.question}</p>
                  <p className="text-xs text-slate-600 mt-1">{f.answer}</p>
                </div>
                <button
                  onClick={async () => {
                    await apiFetch(`/api/admin/cms/faqs/${f.id}`, { method: 'DELETE' });
                    queryClient.invalidateQueries({ queryKey: ['admin-cms-bundle'] });
                  }}
                  className="text-red-600 p-1.5 hover:bg-red-50 rounded-lg"
                  aria-label="Delete FAQ"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </Card>
        </div>
      )}

      {/* Page Editor Modal */}
      <ModalDialog open={Boolean(editingPage)} onClose={() => setEditingPage(null)} title={`Edit Page: ${editingPage?.title || ''}`} maxWidthClass="max-w-2xl">
        <div className="space-y-4">
          <UnsavedChangesBanner visible={pageDirty} />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">Page Title</label>
              <Input value={pageTitle} onChange={(e) => { setPageTitle(e.target.value); setPageDirty(true); }} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">Publication Status</label>
              <Select value={pageStatus} onChange={(e) => { setPageStatus(e.target.value); setPageDirty(true); }}>
                <option value="draft">Draft (Preview only)</option>
                <option value="scheduled">Scheduled Publication</option>
                <option value="published">Published (Live)</option>
                <option value="archived">Archived</option>
              </Select>
            </div>
          </div>
          {pageStatus === 'scheduled' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Scheduled Publish Date &amp; Time (GMT)</label>
              <Input type="datetime-local" value={pageScheduledAt} onChange={(e) => { setPageScheduledAt(e.target.value); setPageDirty(true); }} />
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold mb-1">Hero Eyebrow</label>
            <Input value={heroEyebrow} onChange={(e) => { setHeroEyebrow(e.target.value); setPageDirty(true); }} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Hero Headline</label>
            <Input value={heroTitle} onChange={(e) => { setHeroTitle(e.target.value); setPageDirty(true); }} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Hero Subtitle</label>
            <Textarea rows={2} value={heroSubtitle} onChange={(e) => { setHeroSubtitle(e.target.value); setPageDirty(true); }} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Hero Image URL / Upload</label>
            <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
              <Input value={heroImageUrl} onChange={(e) => { setHeroImageUrl(e.target.value); setPageDirty(true); }} />
              <input type="file" accept="image/*" onChange={(e) => e.target.files?.[0] && handleUploadImage(e.target.files[0], (u) => { setHeroImageUrl(u); setPageDirty(true); })} className="text-xs sm:w-48" />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1">SEO Title</label>
              <Input value={seoTitle} onChange={(e) => { setSeoTitle(e.target.value); setPageDirty(true); }} />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">SEO Description</label>
              <Input value={seoDescription} onChange={(e) => { setSeoDescription(e.target.value); setPageDirty(true); }} />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Structured Page Sections (JSON)</label>
            <Textarea rows={6} value={contentJsonStr} onChange={(e) => { setContentJsonStr(e.target.value); setPageDirty(true); }} className="font-mono text-xs" />
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="outline" onClick={() => savePageChanges(pageStatus === 'scheduled' ? 'scheduled' : 'draft')}>
              {pageStatus === 'scheduled' ? 'Save Schedule' : 'Save as Draft'}
            </Button>
            <Button onClick={() => setConfirmPublishPage(editingPage)}>Publish Live</Button>
          </div>
        </div>
      </ModalDialog>

      <ConfirmDialog
        open={Boolean(confirmPublishPage)}
        onClose={() => setConfirmPublishPage(null)}
        onConfirm={() => savePageChanges('published')}
        title="Confirm Public Publication"
        message={`Publishing "${pageTitle}" will immediately update the live public website for all visitors. Proceed?`}
        confirmLabel="Publish Changes"
      />

      <ModalDialog open={Boolean(editingPubCourse)} onClose={() => setEditingPubCourse(null)} title="Edit Public Catalogue Programme">
        <form onSubmit={savePubCourse} className="space-y-4">
          <Input required value={pcTitle} onChange={(e) => setPcTitle(e.target.value)} />
          <Textarea rows={2} required value={pcSummary} onChange={(e) => setPcSummary(e.target.value)} />
          <Textarea rows={3} required value={pcDesc} onChange={(e) => setPcDesc(e.target.value)} />
          <Textarea rows={2} required value={pcObjectives} onChange={(e) => setPcObjectives(e.target.value)} />
          <div className="grid grid-cols-2 gap-4 items-center">
            <Select value={pcStatus} onChange={(e) => setPcStatus(e.target.value)}>
              <option value="published">Published</option>
              <option value="draft">Draft</option>
              <option value="archived">Archived</option>
            </Select>
            <label className="flex items-center gap-2 text-xs font-semibold">
              <input type="checkbox" checked={pcFeatured} onChange={(e) => setPcFeatured(e.target.checked)} />
              <span>Feature on Homepage</span>
            </label>
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setEditingPubCourse(null)}>Cancel</Button>
            <Button type="submit">Save Programme</Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog open={newsOpen} onClose={() => setNewsOpen(false)} title="Create News Article">
        <form onSubmit={createNews} className="space-y-4">
          <Input required value={newsTitle} onChange={(e) => setNewsTitle(e.target.value)} placeholder="Article Headline" />
          <Input required value={newsExcerpt} onChange={(e) => setNewsExcerpt(e.target.value)} placeholder="Short excerpt" />
          <Textarea required rows={5} value={newsContent} onChange={(e) => setNewsContent(e.target.value)} placeholder="Full article content" />
          <Input value={newsCover} onChange={(e) => setNewsCover(e.target.value)} placeholder="Cover image URL (optional)" />
          <Select value={newsStatus} onChange={(e) => setNewsStatus(e.target.value)}>
            <option value="published">Publish Immediately</option>
            <option value="scheduled">Schedule Publication</option>
            <option value="draft">Save as Draft</option>
          </Select>
          {newsStatus === 'scheduled' && (
            <div>
              <label className="block text-xs font-semibold mb-1">Scheduled Publish Date &amp; Time (GMT)</label>
              <Input type="datetime-local" required value={newsScheduledAt} onChange={(e) => setNewsScheduledAt(e.target.value)} />
            </div>
          )}
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setNewsOpen(false)}>Cancel</Button>
            <Button type="submit">Save Article</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};

export const EnquiriesPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [statusFilter, setStatusFilter] = useState('all');
  const { data: rows = [] } = useQuery<any[]>({ queryKey: ['admin-enquiries'], queryFn: () => apiFetch('/api/admin/enquiries') });

  const updateStatus = async (id: number, status: string) => {
    await apiFetch(`/api/admin/enquiries/${id}`, { method: 'PATCH', body: JSON.stringify({ status }) });
    toast.success('Enquiry status updated.');
    queryClient.invalidateQueries({ queryKey: ['admin-enquiries'] });
  };

  const filtered = rows.filter((r) => statusFilter === 'all' || r.status === statusFilter);

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Public Desk"
        title="Public Contact Enquiries"
        description="Track and respond to training enquiries submitted via the public website"
        actions={
          <Tabs
            layoutId="enquiries-filter"
            activeTab={statusFilter}
            onChange={setStatusFilter}
            tabs={[
              { id: 'all', label: 'All', count: rows.length },
              { id: 'new', label: 'New', count: rows.filter((r) => r.status === 'new').length },
              { id: 'in_review', label: 'In Review', count: rows.filter((r) => r.status === 'in_review').length },
              { id: 'responded', label: 'Responded', count: rows.filter((r) => r.status === 'responded').length },
            ]}
          />
        }
      />
      <Card className="divide-y divide-slate-100">
        {filtered.length === 0 ? (
          <p className="p-8 text-center text-sm text-slate-500">No enquiries in this view.</p>
        ) : (
          filtered.map((e) => (
            <div key={e.id} className="p-5 sm:p-6 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2.5">
                  <StatusLabel status={e.status} />
                  <span className="text-xs text-slate-400 font-mono">{formatAccraDateTime(e.createdAt)}</span>
                </div>
                <h2 className="text-base font-bold text-[var(--aviance-navy)]">{e.subject}</h2>
                <p className="text-xs text-slate-500">{e.fullName} · {e.email} {e.phone ? `· ${e.phone}` : ''}</p>
                <p className="text-sm text-slate-700 pt-1 leading-relaxed">{e.message}</p>
              </div>
              <Select value={e.status} onChange={(ev) => updateStatus(e.id, ev.target.value)} className="w-full md:w-44 shrink-0">
                <option value="new">New</option>
                <option value="in_review">In Review</option>
                <option value="responded">Responded</option>
                <option value="archived">Archived</option>
              </Select>
            </div>
          ))
        )}
      </Card>
    </div>
  );
};

export const ReportsAndAnalyticsPage: React.FC = () => {
  const { user } = useAuth();
  const { data, isLoading } = useQuery<any>({
    queryKey: ['executive-reports'],
    queryFn: () => apiFetch('/api/reports/executive'),
  });

  if (isLoading) return <SkeletonBlock className="h-96" />;
  const kpis = data?.kpis || {};
  const deptData = data?.departmentalParticipation || [];
  const monthlyData = data?.monthlyTrends || [];
  const coursePerf = data?.coursePerformance || [];
  const trainerPerf = data?.trainerPerformance || [];

  const totalEnrol = Number(kpis.totalEnrolments || 0);
  const completedCount = coursePerf.reduce((acc: number, c: any) => acc + Number(c.completed || 0), 0);
  const activeCount = Math.max(0, totalEnrol - completedCount);

  const completionDonutData = [
    { name: 'Completed Enrolments', value: completedCount, color: '#80C040' },
    { name: 'Active / In Progress', value: activeCount, color: '#00B0D8' },
  ].filter((d) => d.value > 0);

  const exportCsv = async () => {
    const res = await apiFetch<string>('/api/reports/export?type=executive');
    const blob = new Blob([res], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aviance-training-report.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const coursePerfColumns: DataTableColumn<any>[] = [
    {
      key: 'title',
      header: 'Programme',
      accessor: (c) => <span className="font-semibold text-[var(--aviance-navy)]">{c.title}</span>,
      sortValue: (c) => c.title,
    },
    {
      key: 'enrolled',
      header: 'Enrolled',
      align: 'right',
      accessor: (c) => <span className="font-mono tabular-nums">{c.enrolled}</span>,
      sortValue: (c) => Number(c.enrolled),
    },
    {
      key: 'completed',
      header: 'Completed',
      align: 'right',
      accessor: (c) => <span className="font-mono tabular-nums font-semibold text-[#467815]">{c.completed}</span>,
      sortValue: (c) => Number(c.completed),
    },
    {
      key: 'cost',
      header: 'Cost (GHS)',
      align: 'right',
      accessor: (c) => <span className="font-mono tabular-nums">GHS {Number(c.costGhs || 0).toFixed(2)}</span>,
      sortValue: (c) => Number(c.costGhs || 0),
    },
  ];

  return (
    <div className="space-y-6">
      <div className="no-print">
        <PageHeader
          eyebrow="Executive & Management Intelligence"
          title="Training Analytics & Performance"
          description="Live organizational training metrics, completion trajectories, and GHS expenditure snapshots"
          actions={
            <>
              <Button variant="outline" size="sm" onClick={() => window.print()}>
                <Printer className="w-4 h-4" />
                <span>Print / PDF</span>
              </Button>
              <Button size="sm" onClick={exportCsv}>
                <Download className="w-4 h-4" />
                <span>Export CSV / Excel</span>
              </Button>
            </>
          }
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          label="Employees Trained"
          value={kpis.totalEmployeesTrained || 0}
          sublabel={`Out of ${kpis.totalStaffCount || 0} registered staff`}
          icon={<Users className="w-5 h-5" />}
          accent="blue"
        />
        <KpiCard
          label="Completion Rate"
          value={`${kpis.completionRate || 0}%`}
          sublabel={`${kpis.totalEnrolments || 0} total enrolments`}
          icon={<CheckCircle2 className="w-5 h-5" />}
          accent="green"
          progressPercent={Number(kpis.completionRate || 0)}
        />
        <KpiCard
          label="Delivered Training Hours"
          value={`${kpis.totalTrainingHours || 0} hrs`}
          sublabel={`${kpis.activeCoursesCount || 0} active courses`}
          icon={<Clock className="w-5 h-5" />}
          accent="navy"
        />
        <KpiCard
          label="Recorded Training Expenditure"
          value={`GHS ${Number(kpis.totalRecordedTrainingCostGhs || 0).toFixed(2)}`}
          sublabel={`${kpis.certificatesIssued || 0} certificates issued`}
          icon={<Wallet className="w-5 h-5" />}
          accent="cyan"
        />
      </div>

      <StaffCourseProgressChart
        title="Department Staff Course Progress"
        currentDepartment={user?.departmentName}
        departments={data?.departments || []}
        entries={data?.departmentCourseProgress || []}
        allowDepartmentSwitch
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <Card className="lg:col-span-5 p-6 space-y-4 min-w-0">
          <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Departmental Participation</h2>
          <div className="h-64 min-w-0">
            {deptData.length === 0 ? (
              <p className="text-xs text-slate-500 pt-20 text-center">No departmental enrolment records yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={deptData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="department" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="enrolments" name="Enrolments" fill="#284898" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="completed" name="Completed" fill="#80C040" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-4 p-6 space-y-4 min-w-0">
          <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Monthly Training Trends</h2>
          <div className="h-64 min-w-0">
            {monthlyData.length === 0 ? (
              <p className="text-xs text-slate-500 pt-20 text-center">No monthly trend records yet.</p>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="enrolments" name="Enrolments" stroke="#284898" strokeWidth={2.5} />
                  <Line type="monotone" dataKey="completed" name="Completed" stroke="#00B0D8" strokeWidth={2.5} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </Card>

        <Card className="lg:col-span-3 p-6 space-y-4 min-w-0">
          <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Completion Distribution</h2>
          <DonutDistributionChart
            data={completionDonutData}
            emptyText="No enrolment completions logged yet."
          />
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 space-y-3">
          <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Course Performance</h2>
          <DataTable
            rows={coursePerf}
            columns={coursePerfColumns}
            getRowId={(c) => c.title}
            searchPlaceholder="Filter courses..."
            defaultPageSize={10}
            mobileCardTitle={(c) => c.title}
            mobileCardSubtitle={(c) => `${c.completed}/${c.enrolled} completed · GHS ${Number(c.costGhs || 0).toFixed(2)}`}
          />
        </div>

        <div className="lg:col-span-5 space-y-3">
          <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Trainer Performance</h2>
          <Card className="p-5 sm:p-6 divide-y divide-slate-100 text-xs">
            {trainerPerf.length === 0 ? (
              <p className="text-slate-500 py-4">No trainers provisioned yet.</p>
            ) : (
              trainerPerf.map((t: any) => (
                <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold text-sm text-[var(--aviance-navy)]">{t.fullName}</p>
                    <p className="text-slate-500">{t.specialization}</p>
                  </div>
                  <span className="font-mono font-semibold text-[var(--aviance-blue)] shrink-0 tabular-nums">
                    {t.coursesCount} courses · {t.completedCount}/{t.enrolmentsCount}
                  </span>
                </div>
              ))
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};

export const AuditLogsPage: React.FC = () => {
  const { data: logs = [], isLoading } = useQuery<any[]>({ queryKey: ['audit-logs'], queryFn: () => apiFetch('/api/admin/audit-logs') });

  const columns: DataTableColumn<any>[] = [
    {
      key: 'timestamp',
      header: 'Timestamp (GMT)',
      accessor: (l) => <span className="font-mono text-xs text-slate-500 whitespace-nowrap">{formatAccraDateTime(l.createdAt)}</span>,
      sortValue: (l) => l.createdAt,
    },
    {
      key: 'actor',
      header: 'Actor',
      accessor: (l) => (
        <span className="text-xs">
          {l.actorEmail || 'Public / System'} <span className="text-slate-400">({l.actorRole || 'ANON'})</span>
        </span>
      ),
      sortValue: (l) => l.actorEmail || 'System',
    },
    {
      key: 'action',
      header: 'Action',
      accessor: (l) => <span className="font-mono text-xs font-semibold text-[var(--aviance-blue)]">{l.action}</span>,
      sortValue: (l) => l.action,
    },
    {
      key: 'summary',
      header: 'Summary',
      accessor: (l) => <span className="text-xs text-slate-700">{l.summary}</span>,
      sortValue: (l) => l.summary,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Security & Compliance"
        title="Security Audit Logs"
        description="Immutable chronological trail of security, enrolment, grading, and CMS actions"
      />
      <DataTable
        rows={logs}
        columns={columns}
        getRowId={(l) => l.id}
        isLoading={isLoading}
        searchPlaceholder="Filter action, actor, or summary..."
        exportFilename="aviance-audit-logs.csv"
        defaultPageSize={25}
        mobileCardTitle={(l) => l.action}
        mobileCardSubtitle={(l) => formatAccraDateTime(l.createdAt)}
      />
    </div>
  );
};

export const SettingsAndBrandingPage: React.FC = () => {
  const queryClient = useQueryClient();
  const { data: cms } = useQuery<any>({ queryKey: ['admin-cms-bundle'], queryFn: () => apiFetch('/api/admin/cms/bundle') });
  const { data: health } = useQuery<any>({ queryKey: ['system-health'], queryFn: () => apiFetch('/api/admin/system-health') });

  const [companyName, setCompanyName] = useState('Aviance Ghana Limited');
  const [tagline, setTagline] = useState('Developing People. Strengthening Aviation.');
  const [logoUrl, setLogoUrl] = useState('/assets/aistudio/AVIANCEGHANA_4662d3c8.jpg');
  const [primaryBlue, setPrimaryBlue] = useState('#284898');
  const [cyanAccent, setCyanAccent] = useState('#00B0D8');
  const [avianceGreen, setAvianceGreen] = useState('#80C040');
  const [footerText, setFooterText] = useState('');

  const [sessionTimeout, setSessionTimeout] = useState('45');
  const [signatoryName, setSignatoryName] = useState('Head of Training & Development');
  const [publicPortalUrl, setPublicPortalUrl] = useState('');
  const [allowGoogle, setAllowGoogle] = useState(true);
  const [publicEnquiries, setPublicEnquiries] = useState(true);

  const [editingTpl, setEditingTpl] = useState<any>(null);
  const [tplSubject, setTplSubject] = useState('');
  const [tplBody, setTplBody] = useState('');
  const [tplInApp, setTplInApp] = useState(true);
  const [tplEmail, setTplEmail] = useState(true);

  useEffect(() => {
    if (cms?.branding) {
      const b = cms.branding;
      setCompanyName(b.companyName || 'Aviance Ghana Limited');
      setTagline(b.tagline || 'Developing People. Strengthening Aviation.');
      setLogoUrl(b.logoUrl || '/assets/aistudio/AVIANCEGHANA_4662d3c8.jpg');
      setPrimaryBlue(b.primaryBlue || '#284898');
      setCyanAccent(b.cyanAccent || '#00B0D8');
      setAvianceGreen(b.avianceGreen || '#80C040');
      setFooterText(b.footerText || '');
    }
    if (cms?.appConfig) {
      const app = cms.appConfig;
      setSessionTimeout(String(app.sessionTimeoutMinutes || 45));
      setSignatoryName(app.signatoryName || 'Head of Training & Development');
      setPublicPortalUrl(app.publicPortalUrl || '');
      setAllowGoogle(app.allowGoogleSignIn ?? true);
      setPublicEnquiries(app.publicEnquiriesEnabled ?? true);
    }
  }, [cms]);

  const uploadLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const base64Data = await fileToBase64(file);
      const res = await apiFetch<{ url: string }>('/api/admin/upload', {
        method: 'POST',
        body: JSON.stringify({ fileName: file.name, mimeType: file.type, base64Data }),
      });
      setLogoUrl(res.url);
      toast.success('Official logo uploaded. Click Save Branding to publish.');
    } catch (err: any) {
      toast.error(err.message || 'Logo upload failed.');
    }
  };

  const saveBranding = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/cms/branding', {
        method: 'PUT',
        body: JSON.stringify({ companyName, tagline, logoUrl: logoUrl || null, primaryBlue, cyanAccent, avianceGreen, footerText }),
      });
      toast.success('Branding settings saved.');
      queryClient.invalidateQueries({ queryKey: ['admin-cms-bundle'] });
      queryClient.invalidateQueries({ queryKey: ['public-bootstrap'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to save branding settings.');
    }
  };

  const saveAppSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/cms/app-settings', {
        method: 'PUT',
        body: JSON.stringify({
          sessionTimeoutMinutes: Number(sessionTimeout),
          signatoryName,
          publicPortalUrl: publicPortalUrl.trim() || null,
          allowGoogleSignIn: allowGoogle,
          publicEnquiriesEnabled: publicEnquiries,
        }),
      });
      toast.success('Security & application settings updated.');
      queryClient.invalidateQueries({ queryKey: ['admin-cms-bundle'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to save application settings.');
    }
  };

  const saveTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTpl) return;
    try {
      await apiFetch(`/api/admin/notification-templates/${editingTpl.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          subjectTemplate: tplSubject,
          bodyTemplate: tplBody,
          inAppEnabled: tplInApp,
          emailEnabled: tplEmail,
        }),
      });
      toast.success('Notification template updated.');
      setEditingTpl(null);
      queryClient.invalidateQueries({ queryKey: ['admin-cms-bundle'] });
    } catch (err: any) {
      toast.error(err.message || 'Unable to update notification template.');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Platform Governance"
        title="Branding, Security Settings & System Health"
        description="Configure approved Aviance Ghana brand tokens, official logo, security policies, and notification templates"
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="p-6 space-y-4">
          <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Aviance Branding &amp; Official Logo</h2>
          <form onSubmit={saveBranding} className="space-y-3">
            {(logoUrl || '/assets/aistudio/AVIANCEGHANA_4662d3c8.jpg') && (
              <div className="p-3 rounded-xl bg-white border border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={logoUrl || '/assets/aistudio/AVIANCEGHANA_4662d3c8.jpg'}
                    alt="Official Logo Preview"
                    className="h-10 w-auto object-contain"
                  />
                  <span className="text-xs text-slate-500">Current official logo preview</span>
                </div>
                {logoUrl !== '/assets/aistudio/AVIANCEGHANA_4662d3c8.jpg' && (
                  <button
                    type="button"
                    onClick={() => setLogoUrl('/assets/aistudio/AVIANCEGHANA_4662d3c8.jpg')}
                    className="text-xs font-semibold text-[var(--aviance-blue)] hover:underline"
                  >
                    Restore Official Aviance Logo
                  </button>
                )}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1">Upload Custom Aviance Ghana Logo (PNG/SVG/JPG)</label>
              <input type="file" accept="image/*" onChange={uploadLogo} className="text-xs" />
            </div>
            <Input value={logoUrl} onChange={(e) => setLogoUrl(e.target.value)} placeholder="Logo URL (/assets/aistudio/AVIANCEGHANA_4662d3c8.jpg)" />
            <Input value={companyName} onChange={(e) => setCompanyName(e.target.value)} placeholder="Company Name" />
            <Input value={tagline} onChange={(e) => setTagline(e.target.value)} placeholder="Tagline" />
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1">Brand Blue</label>
                <Input value={primaryBlue} onChange={(e) => setPrimaryBlue(e.target.value)} className="font-mono text-xs" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Cyan</label>
                <Input value={cyanAccent} onChange={(e) => setCyanAccent(e.target.value)} className="font-mono text-xs" />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1">Aviance Green</label>
                <Input value={avianceGreen} onChange={(e) => setAvianceGreen(e.target.value)} className="font-mono text-xs" />
              </div>
            </div>
            <Textarea rows={2} value={footerText} onChange={(e) => setFooterText(e.target.value)} placeholder="Footer text" />
            <Button type="submit" size="sm">Save Branding Settings</Button>
          </form>
        </Card>

        <div className="space-y-6">
          <Card className="p-6 space-y-4">
            <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Security &amp; Application Controls</h2>
            <form onSubmit={saveAppSettings} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1">Session Inactivity Timeout (Minutes)</label>
                <Input type="number" value={sessionTimeout} onChange={(e) => setSessionTimeout(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Certificate Signatory Name</label>
                <Input value={signatoryName} onChange={(e) => setSignatoryName(e.target.value)} />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">Public Portal Base URL (for Activation Emails)</label>
                <Input
                  type="url"
                  value={publicPortalUrl}
                  onChange={(e) => setPublicPortalUrl(e.target.value)}
                  placeholder="https://ais-pre-...run.app or https://training.avianceghana.com"
                  className="font-mono text-xs"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Leave blank to automatically use your Shared App URL instead of private <span className="font-mono">ais-dev-</span> preview URLs.
                </p>
              </div>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input type="checkbox" checked={allowGoogle} onChange={(e) => setAllowGoogle(e.target.checked)} />
                <span>Allow Google SSO for provisioned staff</span>
              </label>
              <label className="flex items-center gap-2 text-xs font-medium">
                <input type="checkbox" checked={publicEnquiries} onChange={(e) => setPublicEnquiries(e.target.checked)} />
                <span>Accept public contact form enquiries</span>
              </label>
              <Button type="submit" size="sm">Save Application Settings</Button>
            </form>
          </Card>

          <Card className="p-6 space-y-3">
            <h2 className="text-base font-bold font-display text-[var(--aviance-navy)] flex items-center gap-2">
              <Activity className="w-4 h-4 text-[var(--aviance-green)]" />
              <span>System Health</span>
            </h2>
            <dl className="grid grid-cols-2 gap-3 text-xs">
              <div><dt className="text-slate-500">Firestore Status</dt><dd className="font-semibold text-[#467815]">{health?.databaseConnected ? 'Healthy' : 'Checking...'}</dd></div>
              <div><dt className="text-slate-500">DB Latency</dt><dd className="font-mono tabular-nums">{health?.dbLatencyMs ?? '—'} ms</dd></div>
              <div><dt className="text-slate-500">Default Timezone</dt><dd className="font-mono">{health?.timezone || 'Africa/Accra'}</dd></div>
              <div><dt className="text-slate-500">Memory Usage</dt><dd className="font-mono tabular-nums">{health?.memoryMb ?? '—'} MB</dd></div>
            </dl>
          </Card>
        </div>
      </div>

      <Card className="p-6 space-y-4">
        <div>
          <h2 className="text-base font-bold font-display text-[var(--aviance-navy)]">Notification Templates</h2>
          <p className="text-xs text-slate-500">Configure automated in-app and email notice templates for training events</p>
        </div>
        <div className="divide-y divide-slate-100">
          {(cms?.templates || []).map((tpl: any) => (
            <div key={tpl.id} className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div>
                <p className="font-mono font-semibold text-[var(--aviance-blue)]">{tpl.eventKey}</p>
                <p className="font-semibold text-[var(--aviance-navy)] mt-0.5">{tpl.subjectTemplate}</p>
                <p className="text-slate-500">{tpl.bodyTemplate}</p>
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setEditingTpl(tpl);
                  setTplSubject(tpl.subjectTemplate);
                  setTplBody(tpl.bodyTemplate);
                  setTplInApp(tpl.inAppEnabled);
                  setTplEmail(tpl.emailEnabled);
                }}
              >
                Edit Template
              </Button>
            </div>
          ))}
        </div>
      </Card>

      <ModalDialog open={Boolean(editingTpl)} onClose={() => setEditingTpl(null)} title={`Edit Template: ${editingTpl?.eventKey || ''}`}>
        <form onSubmit={saveTemplate} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold mb-1">Subject Template</label>
            <Input required value={tplSubject} onChange={(e) => setTplSubject(e.target.value)} />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1">Body Template</label>
            <Textarea required rows={3} value={tplBody} onChange={(e) => setTplBody(e.target.value)} />
          </div>
          <div className="flex items-center gap-6 text-xs">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={tplInApp} onChange={(e) => setTplInApp(e.target.checked)} />
              <span>In-App Notification</span>
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={tplEmail} onChange={(e) => setTplEmail(e.target.checked)} />
              <span>Email Dispatch</span>
            </label>
          </div>
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={() => setEditingTpl(null)}>Cancel</Button>
            <Button type="submit">Save Template</Button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
};
