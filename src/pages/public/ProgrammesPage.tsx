import React, { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, BookOpen, ArrowLeft, Users, Clock, Mail, CheckCircle2, ChevronRight } from 'lucide-react';
import { usePublicData } from '../../context/PublicDataContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { Card, EmptyState, Input, SkeletonBlock, Tabs } from '../../components/ui/Primitives.tsx';

export const ProgrammesPage: React.FC = () => {
  const { data } = usePublicData();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const { data: courses = [], isLoading } = useQuery<any[]>({
    queryKey: ['public-courses'],
    queryFn: () => apiFetch<any[]>('/api/public/courses'),
  });

  const categories = data?.categories || [];

  const filtered = useMemo(() => {
    return courses.filter((c) => {
      const matchCat = selectedCategory === 'all' || String(c.categoryId) === selectedCategory;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.summary.toLowerCase().includes(q) ||
        (c.intendedAudience || '').toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [courses, selectedCategory, search]);

  const tabs = [
    { id: 'all', label: 'All Areas', count: courses.length },
    ...categories.map((cat) => ({
      id: String(cat.id),
      label: cat.name,
      count: courses.filter((c) => String(c.categoryId) === String(cat.id)).length,
    })),
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-8">
      <div className="max-w-3xl">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)]">Aviance Ghana Training Centre</p>
        <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold font-display text-[var(--aviance-navy)] tracking-tight">
          Training Programmes
        </h1>
        <p className="mt-3 text-slate-600 leading-relaxed">
          Browse approved public aviation ground-handling training programmes. Public availability and staff enrolments are administered exclusively by authorized Aviance Ghana Training Administrators.
        </p>
      </div>

      {/* Search & Category Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="relative w-full lg:w-80">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search programmes..."
            className="pl-10"
            aria-label="Search training programmes"
          />
        </div>

        <Tabs
          tabs={tabs}
          activeTab={selectedCategory}
          onChange={setSelectedCategory}
          layoutId="programme-category-tabs"
        />
      </div>

      {/* Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <SkeletonBlock key={i} className="h-80" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="w-6 h-6" />}
          title="No matching programmes"
          description="Try adjusting your search query or selecting another training category."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((course) => (
            <Link
              key={course.id}
              to={`/programmes/${course.slug}`}
              className="group bg-white border border-slate-200/90 rounded-2xl overflow-hidden flex flex-col hover:border-[var(--aviance-cyan)] hover:shadow-[0_8px_24px_rgba(23,43,77,0.07)] transition-all duration-200"
            >
              <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                {course.imageUrl ? (
                  <img
                    src={course.imageUrl}
                    alt={course.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-[var(--aviance-bg)] text-[var(--aviance-blue)]">
                    <BookOpen className="w-8 h-8" />
                  </div>
                )}
              </div>
              <div className="p-6 flex-1 flex flex-col">
                <p className="text-xs text-slate-500">
                  <span className="font-semibold text-[var(--aviance-cyan)]">{course.categoryName || 'Aviation Training'}</span>
                  {course.showDuration && course.generalDuration && (
                    <>
                      <span aria-hidden="true"> · </span>
                      <span>{course.generalDuration}</span>
                    </>
                  )}
                </p>
                <h2 className="mt-1.5 text-lg font-bold text-[var(--aviance-navy)] group-hover:text-[var(--aviance-blue)] transition-colors">
                  {course.title}
                </h2>
                <p className="mt-2 text-sm text-slate-600 line-clamp-3 flex-1 leading-relaxed">{course.summary}</p>
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs font-semibold text-[var(--aviance-blue)]">
                  <span>View Objectives &amp; Syllabus</span>
                  <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
};

export const ProgrammeDetailPage: React.FC = () => {
  const { slug } = useParams();
  const { data: course, isLoading, error } = useQuery<any>({
    queryKey: ['public-course', slug],
    queryFn: () => apiFetch<any>(`/api/public/courses/${slug}`),
    enabled: Boolean(slug),
  });

  if (isLoading) {
    return (
      <div className="max-w-5xl mx-auto px-4 py-12 space-y-6">
        <SkeletonBlock className="h-10 w-64" />
        <SkeletonBlock className="h-80 w-full" />
      </div>
    );
  }

  if (error || !course) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-[var(--aviance-navy)]">Programme Not Available</h1>
        <p className="mt-2 text-sm text-slate-600">This training programme is either unpublished or does not exist.</p>
        <Link to="/programmes" className="mt-6 inline-flex items-center gap-2 text-sm font-semibold text-[var(--aviance-blue)]">
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Training Programmes</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <Link to="/programmes" className="inline-flex items-center gap-2 text-xs font-semibold text-[var(--aviance-blue)] hover:underline mb-6">
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>All Training Programmes</span>
      </Link>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 space-y-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)]">
              {course.categoryName || 'Training Programme'}
            </p>
            <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold font-display text-[var(--aviance-navy)] tracking-tight">
              {course.title}
            </h1>
            <p className="mt-4 text-slate-600 leading-relaxed text-base">{course.description}</p>
          </div>

          {course.imageUrl && (
            <div className="aspect-[16/9] rounded-2xl overflow-hidden border border-slate-200 bg-white">
              <img src={course.imageUrl} alt={course.title} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
            </div>
          )}

          <Card className="p-6 sm:p-7 space-y-3">
            <h2 className="text-lg font-bold font-display text-[var(--aviance-navy)] flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[var(--aviance-green)]" />
              <span>Learning Objectives</span>
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">{course.learningObjectives}</p>
          </Card>

          <Card className="p-6 sm:p-7 space-y-3">
            <h2 className="text-lg font-bold font-display text-[var(--aviance-navy)]">General Course Content</h2>
            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">{course.courseContent}</p>
          </Card>
        </div>

        <div className="lg:col-span-4 lg:sticky lg:top-24 space-y-6">
          <Card className="p-6 space-y-5">
            <h3 className="text-base font-bold font-display text-[var(--aviance-navy)]">Programme Overview</h3>
            <div className="space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <Users className="w-4 h-4 text-[var(--aviance-blue)] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs text-slate-500">Intended Audience</p>
                  <p className="font-medium text-[var(--aviance-navy)]">{course.intendedAudience}</p>
                </div>
              </div>
              {course.showDuration && course.generalDuration && (
                <div className="flex items-start gap-3">
                  <Clock className="w-4 h-4 text-[var(--aviance-cyan)] shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs text-slate-500">Duration Guidance</p>
                    <p className="font-medium text-[var(--aviance-navy)]">{course.generalDuration}</p>
                  </div>
                </div>
              )}
              <div className="flex items-start gap-3">
                <Mail className="w-4 h-4 text-[var(--aviance-blue)] shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs text-slate-500">Enquiries</p>
                  <p className="font-medium text-[var(--aviance-navy)] break-all">
                    {course.enquiryContactEmail || 'training@avianceghana.com'}
                  </p>
                </div>
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-3">
              <p className="text-xs text-slate-500 leading-relaxed">
                Public visitors cannot self-enrol. Aviance Ghana staff are enrolled by Training Administrators; external training enquiries are welcomed via our contact desk.
              </p>
              <Link
                to={`/contact?subject=${encodeURIComponent(`Enquiry: ${course.title}`)}`}
                className="min-h-[44px] flex items-center justify-center w-full text-center py-2.5 px-4 rounded-xl bg-[var(--aviance-blue)] hover:bg-[#1e3778] text-white text-sm font-semibold transition-colors"
              >
                Submit Programme Enquiry
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
};
