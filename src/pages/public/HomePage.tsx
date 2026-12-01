import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  Building2,
  ShieldCheck,
  Compass,
  BookOpen,
  CheckCircle2,
  MapPin,
  ChevronRight,
  Users,
} from 'lucide-react';
import { motion } from 'motion/react';
import { usePublicData } from '../../context/PublicDataContext.tsx';
import { formatAccraDate } from '../../lib/api.ts';
import { AccordionItem, Card, SkeletonBlock } from '../../components/ui/Primitives.tsx';

export const HomePage: React.FC = () => {
  const { data, isLoading } = usePublicData();
  const [openFaqId, setOpenFaqId] = useState<number | null>(null);

  const homePage = data?.pages?.find((p) => p.slug === 'home');
  const content = homePage?.contentJson || {};

  const heroTitle = homePage?.heroTitle || 'Developing People. Strengthening Aviation.';
  const heroSubtitle =
    homePage?.heroSubtitle ||
    'Building professional competence, operational excellence and a culture of continuous learning through aviation-focused training and development across Accra, Kumasi, and Tamale.';
  const heroImage = homePage?.heroImageUrl || '/src/assets/images/hero_aviation_ground_handling_1795820250481.jpg';

  const values: Array<{ title: string; description: string }> = content.values || [
    { title: 'Safety', description: 'Uncompromising priority across every ramp, cargo, and passenger procedure.' },
    { title: 'Integrity', description: 'Accountable conduct, transparent compliance, and ethical aviation standards.' },
    { title: 'Quality', description: 'Consistent, reliable service execution aligned with international airline expectations.' },
    { title: 'Teamwork', description: 'Coordinated multi-unit collaboration across airside, terminal, and cargo teams.' },
  ];

  const featuredCourses = data?.featuredCourses?.length ? data.featuredCourses : (data?.courses || []).slice(0, 4);
  const venues = data?.venues || [];
  const news = (data?.news || []).slice(0, 2);
  const gallery = (data?.gallery || []).slice(0, 4);
  const faqs = (data?.faqs || []).slice(0, 4);

  return (
    <div>
      {/* Hero Section */}
      <section className="relative bg-[#172B4D] text-white overflow-hidden">
        <div className="absolute inset-0">
          <img
            src={heroImage}
            alt="Aviance Ghana aviation ground-handling operations"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover object-center opacity-50"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#172B4D]/95 via-[#172B4D]/80 to-[#284898]/40" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 lg:py-28">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.32 }}
            className="max-w-2xl"
          >
            <p className="text-xs sm:text-sm font-semibold tracking-wider uppercase text-[#88D0E8] mb-3">
              {homePage?.heroEyebrow || 'Aviance Ghana Training Centre · Established 1994'}
            </p>
            <h1 className="font-display font-bold tracking-tight leading-[1.08] text-white text-[clamp(2rem,4.2vw,3.5rem)] [text-wrap:balance]">
              {heroTitle}
            </h1>
            <p className="mt-5 text-base sm:text-lg text-slate-200 leading-relaxed max-w-xl">
              {heroSubtitle}
            </p>
            <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-3.5 sm:gap-4">
              <Link
                to={content.primaryCtaPath || '/programmes'}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#00B0D8] hover:bg-[#0094b6] text-white font-semibold text-sm transition-colors whitespace-nowrap shadow-[0_4px_14px_rgba(0,176,216,0.28)]"
              >
                <span>{content.primaryCtaLabel || 'Explore Programmes'}</span>
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to={content.secondaryCtaPath || '/portal-access'}
                className="min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl border border-white/30 bg-white/10 hover:bg-white/20 text-white font-semibold text-sm transition-colors whitespace-nowrap backdrop-blur-sm"
              >
                <span>{content.secondaryCtaLabel || 'Staff Portal Access'}</span>
              </Link>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Station & Heritage Strip */}
      <section className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 grid grid-cols-1 md:grid-cols-3 gap-8 md:divide-x md:divide-slate-200">
          <div className="flex items-start gap-3.5 md:pr-4">
            <div className="w-10 h-10 rounded-xl bg-[#284898]/10 text-[#284898] flex items-center justify-center shrink-0">
              <Building2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--aviance-navy)]">Established in 1994</h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Aviation, ground-handling, and cargo-related services grounded in operational discipline.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5 md:px-6">
            <div className="w-10 h-10 rounded-xl bg-[#00B0D8]/12 text-[#0086a6] flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--aviance-navy)]">Accra · Kumasi · Tamale</h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Supporting airline ground operations and staff readiness across Ghana’s primary stations.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5 md:pl-6">
            <div className="w-10 h-10 rounded-xl bg-[#80C040]/15 text-[#467815] flex items-center justify-center shrink-0">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-[var(--aviance-navy)]">Safety, Integrity, Quality, Teamwork</h2>
              <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                Continuous learning reinforcing safe, secure, and competitive ground-handling standards.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* About Aviance Ghana & Training Centre */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)] mb-2">Corporate Purpose</p>
              <h2 className="text-2xl sm:text-3xl font-bold font-display text-[var(--aviance-navy)] tracking-tight [text-wrap:balance]">
                {content.aboutHeading || 'About Aviance Ghana Limited'}
              </h2>
              <p className="mt-4 text-slate-600 leading-relaxed">
                {content.aboutSummary ||
                  'Established in 1994, Aviance Ghana Limited provides aviation, ground-handling, and cargo-related services supporting airline operations across Accra, Kumasi, and Tamale.'}
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pt-5 border-t border-slate-200">
              <Card className="p-5 bg-[var(--aviance-bg)] border-slate-200/80">
                <h3 className="text-sm font-bold text-[var(--aviance-blue)] flex items-center gap-2">
                  <Compass className="w-4 h-4 text-[var(--aviance-cyan)]" />
                  <span>Our Vision</span>
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {content.visionText ||
                    'To become a leading and reliable provider of aircraft ground-handling services on the African continent.'}
                </p>
              </Card>
              <Card className="p-5 bg-[var(--aviance-bg)] border-slate-200/80">
                <h3 className="text-sm font-bold text-[var(--aviance-blue)] flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[var(--aviance-green)]" />
                  <span>Our Mission</span>
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {content.missionText ||
                    'Delivering safe, secure, and competitive ground-handling services grounded in operational discipline and continuous staff development.'}
                </p>
              </Card>
            </div>

            <div className="flex flex-wrap gap-6 pt-1 text-sm font-semibold">
              <Link to="/about" className="text-[var(--aviance-blue)] hover:text-[var(--aviance-cyan)] inline-flex items-center gap-1 transition-colors">
                <span>About Aviance Ghana</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
              <Link to="/training-centre" className="text-[var(--aviance-blue)] hover:text-[var(--aviance-cyan)] inline-flex items-center gap-1 transition-colors">
                <span>Explore the Training Centre</span>
                <ChevronRight className="w-4 h-4" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="h-full min-h-[280px] sm:min-h-[360px] rounded-2xl overflow-hidden border border-slate-200 bg-white shadow-sm">
              <img
                src="/src/assets/images/training_centre_classroom_1795820250509.jpg"
                alt="Aviance Ghana Training Centre classroom"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Core Values */}
      <section className="bg-white border-y border-slate-200 py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)] mb-1.5">Principles in Practice</p>
            <h2 className="text-2xl sm:text-3xl font-bold font-display text-[var(--aviance-navy)]">Core Values Driving Every Session</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6">
            {values.map((val, idx) => (
              <div
                key={val.title}
                className="p-6 rounded-2xl border border-slate-200/90 bg-[var(--aviance-bg)] flex flex-col justify-between"
              >
                <div>
                  <span className="font-mono text-xs font-bold text-[var(--aviance-blue)]">0{idx + 1}.</span>
                  <h3 className="mt-2 text-lg font-bold font-display text-[var(--aviance-navy)]">{val.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{val.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Featured Training Programmes */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)] mb-1.5">Public Training Catalogue</p>
            <h2 className="text-2xl sm:text-3xl font-bold font-display text-[var(--aviance-navy)]">Featured Training Programmes</h2>
          </div>
          <Link to="/programmes" className="text-sm font-semibold text-[var(--aviance-blue)] hover:text-[var(--aviance-cyan)] inline-flex items-center gap-1 whitespace-nowrap">
            <span>View All Programmes</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((i) => (
              <SkeletonBlock key={i} className="h-80" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {featuredCourses.map((course: any) => (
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
                    <div className="w-full h-full flex items-center justify-center bg-[#F5F8FC] text-[var(--aviance-blue)]">
                      <BookOpen className="w-8 h-8" />
                    </div>
                  )}
                </div>
                <div className="p-5 flex-1 flex flex-col">
                  <h3 className="text-base font-bold text-[var(--aviance-navy)] group-hover:text-[var(--aviance-blue)] transition-colors">
                    {course.title}
                  </h3>
                  <p className="mt-2 text-xs text-slate-600 line-clamp-3 leading-relaxed flex-1">
                    {course.summary}
                  </p>
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-[var(--aviance-blue)] font-semibold">
                    <span>Programme Details</span>
                    <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Training Facilities */}
      <section className="bg-white border-y border-slate-200 py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)] mb-1.5">Dedicated Learning Spaces</p>
              <h2 className="text-2xl sm:text-3xl font-bold font-display text-[var(--aviance-navy)]">Training Centre Facilities</h2>
            </div>
            <Link to="/facilities" className="text-sm font-semibold text-[var(--aviance-blue)] hover:text-[var(--aviance-cyan)] inline-flex items-center gap-1">
              <span>Inspect Facilities</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {venues.map((v) => (
              <Card key={v.id} className="p-5 bg-[var(--aviance-bg)]">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-medium text-[#0086a6]">{v.roomType}</span>
                  <span className="font-mono font-semibold text-[var(--aviance-blue)] tabular-nums inline-flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    {v.capacity} Seats
                  </span>
                </div>
                <h3 className="mt-2.5 text-base font-bold text-[var(--aviance-navy)]">{v.name}</h3>
                <p className="mt-2 text-xs text-slate-600 leading-relaxed">{v.equipment || v.location}</p>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* Why Development Matters + News + Gallery + FAQs */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 space-y-16">
        <div className="bg-gradient-to-br from-[#284898] to-[#172B4D] text-white rounded-2xl p-8 sm:p-12 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center shadow-lg">
          <div className="lg:col-span-8">
            <h2 className="text-2xl sm:text-3xl font-bold font-display [text-wrap:balance]">
              {content.whyDevelopmentHeading || 'Why Professional Development Matters in Aviation'}
            </h2>
            <p className="mt-3 text-slate-200 leading-relaxed">
              {content.whyDevelopmentBody ||
                'Ground handling is a safety-critical discipline where precision, human factors awareness, and procedural readiness directly protect passengers, crew, and aircraft.'}
            </p>
          </div>
          <div className="lg:col-span-4 flex lg:justify-end">
            <Link
              to="/contact"
              className="min-h-[46px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-[#80C040] hover:bg-[#71ad35] text-[#172B4D] font-bold text-sm transition-colors whitespace-nowrap"
            >
              <span>Contact Training Centre</span>
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {/* News & Gallery Two-Column Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold font-display text-[var(--aviance-navy)]">Latest News &amp; Updates</h2>
              <Link to="/news" className="text-xs font-semibold text-[var(--aviance-blue)] hover:underline">
                View All News
              </Link>
            </div>
            <div className="space-y-4">
              {news.map((article: any) => (
                <Link
                  key={article.id}
                  to={`/news/${article.slug}`}
                  className="block p-5 bg-white border border-slate-200/90 rounded-2xl hover:border-[var(--aviance-cyan)] transition-colors"
                >
                  <p className="text-xs text-slate-500">
                    <span className="font-semibold text-[var(--aviance-cyan)]">{article.category}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{formatAccraDate(article.publishedAt || article.createdAt)}</span>
                  </p>
                  <h3 className="mt-1.5 text-base font-bold text-[var(--aviance-navy)]">{article.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-600 line-clamp-2">{article.excerpt}</p>
                </Link>
              ))}
            </div>
          </div>

          <div className="lg:col-span-6 space-y-5">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold font-display text-[var(--aviance-navy)]">Training Gallery</h2>
              <Link to="/gallery" className="text-xs font-semibold text-[var(--aviance-blue)] hover:underline">
                Open Gallery
              </Link>
            </div>
            <div className="grid grid-cols-2 gap-4">
              {gallery.map((img: any) => (
                <Link key={img.id} to="/gallery" className="group relative aspect-[4/3] rounded-2xl overflow-hidden border border-slate-200 bg-slate-100">
                  <img
                    src={img.imageUrl}
                    alt={img.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent flex items-end p-3.5">
                    <span className="text-xs font-medium text-white line-clamp-1">{img.title}</span>
                  </div>
                </Link>
              ))}
            </div>
          </div>
        </div>

        {/* Interactive FAQ Accordion Preview */}
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-xl font-bold font-display text-[var(--aviance-navy)]">Frequently Asked Questions</h2>
              <p className="text-xs text-slate-500 mt-1">Common guidance on training programmes and portal access</p>
            </div>
            <Link to="/faqs" className="text-xs font-semibold text-[var(--aviance-blue)] hover:underline">
              All FAQs
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            {faqs.map((f: any) => (
              <AccordionItem
                key={f.id}
                question={f.question}
                answer={f.answer}
                isOpen={openFaqId === f.id}
                onToggle={() => setOpenFaqId(openFaqId === f.id ? null : f.id)}
              />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
