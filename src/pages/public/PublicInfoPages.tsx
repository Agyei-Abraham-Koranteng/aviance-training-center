import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, MapPin, Users, Building2, ChevronRight } from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext.tsx';
import { apiFetch, formatAccraDate } from '../../lib/api.ts';
import { AccordionItem, Card, ModalDialog, Tabs } from '../../components/ui/Primitives.tsx';

export const PublicCmsPage: React.FC<{ slugOverride?: string }> = ({ slugOverride }) => {
  const params = useParams();
  const slug = slugOverride || params.slug || 'about';
  const { data } = usePublicData();
  const page = data?.pages?.find((p) => p.slug === slug);

  if (!page) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-[var(--aviance-navy)]">Page Not Found</h1>
        <p className="mt-2 text-sm text-slate-600">This page is currently unpublished or unavailable.</p>
        <Link to="/" className="mt-6 inline-block text-sm font-semibold text-[var(--aviance-blue)]">
          Return Home
        </Link>
      </div>
    );
  }

  const content = page.contentJson || {};

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div>
        {page.heroEyebrow && (
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)]">{page.heroEyebrow}</p>
        )}
        <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold font-display text-[var(--aviance-navy)] tracking-tight">
          {page.heroTitle}
        </h1>
        {page.heroSubtitle && <p className="mt-3 text-lg text-slate-600 leading-relaxed">{page.heroSubtitle}</p>}
      </div>

      {page.heroImageUrl && (
        <div className="aspect-[16/9] rounded-2xl overflow-hidden border border-slate-200 bg-white">
          <img src={page.heroImageUrl} alt={page.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
        </div>
      )}

      <Card className="p-6 sm:p-10 space-y-6">
        {content.overview && <p className="text-slate-700 leading-relaxed whitespace-pre-line">{content.overview}</p>}
        {content.body && <p className="text-slate-700 leading-relaxed whitespace-pre-line">{content.body}</p>}
        {content.summary && <p className="text-slate-700 leading-relaxed whitespace-pre-line">{content.summary}</p>}
        {Array.isArray(content.stations) && (
          <div>
            <h2 className="text-base font-bold font-display text-[var(--aviance-navy)] mb-3">Supported Operational Stations</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {content.stations.map((st: string) => (
                <div key={st} className="p-4 rounded-xl bg-[var(--aviance-bg)] border border-slate-200 flex items-center gap-2.5 text-sm font-medium">
                  <MapPin className="w-4 h-4 text-[var(--aviance-cyan)] shrink-0" />
                  <span>{st}</span>
                </div>
              ))}
            </div>
          </div>
        )}
        {Array.isArray(content.sections) && (
          <div className="space-y-6">
            {content.sections.map((sec: { heading: string; body: string }) => (
              <div key={sec.heading}>
                <h2 className="text-lg font-bold font-display text-[var(--aviance-navy)]">{sec.heading}</h2>
                <p className="mt-2 text-sm text-slate-600 leading-relaxed">{sec.body}</p>
              </div>
            ))}
          </div>
        )}
        {content.disclaimer && (
          <p className="text-xs text-slate-500 pt-4 border-t border-slate-100">{content.disclaimer}</p>
        )}
      </Card>
    </div>
  );
};

export const FacilitiesPage: React.FC = () => {
  const { data } = usePublicData();
  const page = data?.pages?.find((p) => p.slug === 'facilities');
  const venues = data?.venues || [];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)]">
          {page?.heroEyebrow || 'Learning Environment'}
        </p>
        <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold font-display text-[var(--aviance-navy)]">
          {page?.heroTitle || 'Purpose-Built Training Facilities'}
        </h1>
        <p className="mt-3 text-slate-600 leading-relaxed">
          {page?.heroSubtitle ||
            'Our dedicated Training Centre spaces support full-cohort safety briefings, focused workshops, and small-group practical assessments.'}
        </p>
      </div>

      <div className="aspect-[16/9] max-h-[440px] rounded-2xl overflow-hidden border border-slate-200 bg-white">
        <img
          src={page?.heroImageUrl || '/src/assets/images/training_centre_classroom_1795820250509.jpg'}
          alt="Aviance Ghana Training Centre classroom"
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {venues.map((v) => (
          <Card key={v.id} hoverable className="p-6 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#0086a6]">{v.roomType}</span>
              <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-[var(--aviance-blue)] tabular-nums">
                <Users className="w-3.5 h-3.5" />
                Capacity: {v.capacity} people
              </span>
            </div>
            <h2 className="text-xl font-bold font-display text-[var(--aviance-navy)]">{v.name}</h2>
            <p className="text-sm text-slate-600 flex items-start gap-2">
              <Building2 className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
              <span>{v.location}</span>
            </p>
            {v.equipment && <p className="text-xs text-slate-500 pt-3 border-t border-slate-100">{v.equipment}</p>}
          </Card>
        ))}
      </div>
    </div>
  );
};

export const TrainingAreasPage: React.FC = () => {
  const { data } = usePublicData();
  const courses = data?.courses || [];
  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)]">Core Competencies</p>
        <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold font-display text-[var(--aviance-navy)]">
          Aviation Ground-Handling Training Areas
        </h1>
        <p className="mt-3 text-slate-600 leading-relaxed">
          Explore the core operational training disciplines maintained by the Aviance Ghana Training Centre.
        </p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {courses.map((c: any, idx: number) => (
          <Link
            key={c.id}
            to={`/programmes/${c.slug}`}
            className="group p-6 bg-white border border-slate-200/90 rounded-2xl hover:border-[var(--aviance-cyan)] hover:shadow-[0_8px_24px_rgba(23,43,77,0.06)] transition-all duration-200 flex flex-col justify-between"
          >
            <div>
              <span className="font-mono text-xs text-[var(--aviance-blue)] font-bold">
                {String(idx + 1).padStart(2, '0')}.
              </span>
              <h2 className="mt-2 text-lg font-bold text-[var(--aviance-navy)] group-hover:text-[var(--aviance-blue)]">
                {c.title}
              </h2>
              <p className="mt-2 text-sm text-slate-600 line-clamp-3 leading-relaxed">{c.summary}</p>
            </div>
            <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-[var(--aviance-blue)]">
              <span>Inspect Discipline</span>
              <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
};

export const NewsPage: React.FC = () => {
  const { data } = usePublicData();
  const news = data?.news || [];
  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)]">Announcements &amp; Briefings</p>
        <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold font-display text-[var(--aviance-navy)]">News &amp; Updates</h1>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {news.map((a: any) => (
          <Link
            key={a.id}
            to={`/news/${a.slug}`}
            className="group bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col hover:border-[var(--aviance-cyan)] hover:shadow-[0_8px_24px_rgba(23,43,77,0.06)] transition-all duration-200"
          >
            {a.coverImageUrl && (
              <div className="aspect-[16/9] bg-slate-100 overflow-hidden">
                <img
                  src={a.coverImageUrl}
                  alt={a.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                />
              </div>
            )}
            <div className="p-6 flex-1 flex flex-col">
              <p className="text-xs text-slate-500">
                <span className="font-semibold text-[var(--aviance-cyan)]">{a.category}</span>
                <span> · {formatAccraDate(a.publishedAt || a.createdAt)}</span>
              </p>
              <h2 className="mt-2 text-lg font-bold text-[var(--aviance-navy)] group-hover:text-[var(--aviance-blue)]">{a.title}</h2>
              <p className="mt-2 text-sm text-slate-600 line-clamp-3 flex-1 leading-relaxed">{a.excerpt}</p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
};

export const NewsDetailPage: React.FC = () => {
  const { slug } = useParams();
  const { data: article, isLoading } = useQuery<any>({
    queryKey: ['public-news', slug],
    queryFn: () => apiFetch(`/api/public/news/${slug}`),
    enabled: Boolean(slug),
  });

  if (isLoading) return <div className="max-w-3xl mx-auto px-4 py-16 text-sm text-slate-500">Loading article...</div>;
  if (!article) return <div className="max-w-3xl mx-auto px-4 py-16 text-center">Article not found.</div>;

  return (
    <article className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-6">
      <Link to="/news" className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--aviance-blue)] hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to News &amp; Updates</span>
      </Link>
      <p className="text-xs text-slate-500">
        <span className="font-semibold text-[var(--aviance-cyan)]">{article.category}</span> ·{' '}
        {formatAccraDate(article.publishedAt || article.createdAt)} · {article.authorName}
      </p>
      <h1 className="text-3xl sm:text-4xl font-bold font-display text-[var(--aviance-navy)] tracking-tight">{article.title}</h1>
      {article.coverImageUrl && (
        <div className="aspect-[16/9] rounded-2xl overflow-hidden border border-slate-200 bg-white">
          <img src={article.coverImageUrl} alt={article.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
        </div>
      )}
      <div className="text-slate-700 leading-relaxed whitespace-pre-line text-base">{article.content}</div>
    </article>
  );
};

export const GalleryPage: React.FC = () => {
  const { data } = usePublicData();
  const [cat, setCat] = useState('all');
  const [lightboxImg, setLightboxImg] = useState<any>(null);
  const images = data?.gallery || [];
  const categories = Array.from(new Set(images.map((g: any) => String(g.category))));
  const filtered = cat === 'all' ? images : images.filter((g: any) => g.category === cat);

  const tabs = [
    { id: 'all', label: 'All', count: images.length },
    ...categories.map((c) => ({ id: c, label: c, count: images.filter((g: any) => g.category === c).length })),
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)]">Visual Showcase</p>
          <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold font-display text-[var(--aviance-navy)]">
            Training &amp; Operations Gallery
          </h1>
        </div>
        <Tabs tabs={tabs} activeTab={cat} onChange={setCat} layoutId="gallery-tabs" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
        {filtered.map((img: any) => (
          <button
            key={img.id}
            type="button"
            onClick={() => setLightboxImg(img)}
            className="text-left group bg-white border border-slate-200/90 rounded-2xl overflow-hidden hover:border-[var(--aviance-cyan)] transition-all cursor-pointer"
          >
            <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
              <img
                src={img.imageUrl}
                alt={img.title}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
              />
            </div>
            <div className="p-5">
              <p className="text-xs text-[var(--aviance-cyan)] font-semibold">{img.category}</p>
              <h2 className="mt-1 text-sm font-bold text-[var(--aviance-navy)]">{img.title}</h2>
              <p className="mt-1 text-xs text-slate-600 line-clamp-2">{img.caption}</p>
            </div>
          </button>
        ))}
      </div>

      <ModalDialog
        open={Boolean(lightboxImg)}
        onClose={() => setLightboxImg(null)}
        title={lightboxImg?.title || 'Gallery Photo'}
        subtitle={lightboxImg?.category}
        maxWidthClass="max-w-3xl"
      >
        {lightboxImg && (
          <div className="space-y-3">
            <img
              src={lightboxImg.imageUrl}
              alt={lightboxImg.title}
              referrerPolicy="no-referrer"
              className="w-full max-h-[60vh] object-contain rounded-xl bg-slate-100"
            />
            {lightboxImg.caption && <p className="text-sm text-slate-600">{lightboxImg.caption}</p>}
          </div>
        )}
      </ModalDialog>
    </div>
  );
};

export const FaqsPage: React.FC = () => {
  const { data } = usePublicData();
  const [openId, setOpenId] = useState<number | null>(null);
  const faqs = data?.faqs || [];

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div>
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)]">Help &amp; Guidance</p>
        <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold font-display text-[var(--aviance-navy)]">
          Frequently Asked Questions
        </h1>
      </div>
      <div className="space-y-3">
        {faqs.map((f: any) => (
          <AccordionItem
            key={f.id}
            question={f.question}
            answer={f.answer}
            isOpen={openId === f.id}
            onToggle={() => setOpenId(openId === f.id ? null : f.id)}
          />
        ))}
      </div>
    </div>
  );
};
