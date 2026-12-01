import dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });
dotenv.config({ path: '.env' });

import { createClient, type User } from '@supabase/supabase-js';
import {
  BOOTSTRAP_SUPER_ADMIN_EMAIL,
  buildDefaultPublicBootstrap,
  DEFAULT_APP_CONFIG,
  DEFAULT_BRANDING,
  DEFAULT_CATEGORIES,
  DEFAULT_COURSES,
  DEFAULT_DEPARTMENTS,
  DEFAULT_FAQS,
  DEFAULT_GALLERY,
  DEFAULT_NAVIGATION,
  DEFAULT_NEWS,
  DEFAULT_NOTIFICATION_TEMPLATES,
  DEFAULT_PAGES,
  DEFAULT_PERMISSIONS,
  DEFAULT_PUBLIC_COURSES,
  DEFAULT_ROLES,
  DEFAULT_VENUES,
} from '../src/lib/defaultSeedData.ts';

const SUPABASE_URL =
  process.env.SUPABASE_URL ||
  process.env.VITE_SUPABASE_URL ||
  'https://zbzfwgdezpjwizkfgpmb.supabase.co';
const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
if (!SUPABASE_SERVICE_KEY) {
  throw new Error('SUPABASE_SERVICE_ROLE_KEY is required in .env.local to run seedSupabase.');
}

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

async function resolveSuperAdminUid(email: string): Promise<string> {
  const { data, error } = await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (error || !data?.users) {
    return 'superadmin_root';
  }
  const users = data.users as User[];
  const match = users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
  return match?.id || 'superadmin_root';
}

async function runSeed() {
  console.log('Seeding Supabase database...');

  const superAdminEmail = BOOTSTRAP_SUPER_ADMIN_EMAIL.toLowerCase();
  const superAdminUid = await resolveSuperAdminUid(superAdminEmail);
  console.log(`Resolved Super Admin UID: ${superAdminUid}`);

  // 1. Seed Super Admin User
  const { error: userErr } = await supabase.from('users').upsert({
    id: superAdminUid,
    uid: superAdminUid,
    email: superAdminEmail,
    username: 'superadmin',
    full_name: 'Aviance Super Administrator',
    role: 'SUPER_ADMIN',
    status: 'active',
    department_id: 'dept-adm',
    department_name: 'Support & Administration',
    station: 'Accra',
    job_title: 'Super Administrator',
  });
  if (userErr) console.error('Error seeding user:', userErr);
  else console.log('Seeded superadmin user.');

  // 2. Seed Admin Record
  const { error: adminErr } = await supabase.from('admins').upsert({
    uid: superAdminUid,
    email: superAdminEmail,
    admin_role: 'SUPER_ADMIN',
    assigned_by_uid: superAdminUid,
  });
  if (adminErr) console.error('Error seeding admin:', adminErr);
  else console.log('Seeded admin record.');

  // 3. Seed Public Site Bootstrap
  const bootData = buildDefaultPublicBootstrap();
  const { error: pubErr } = await supabase.from('public_site').upsert({
    key: 'bootstrap',
    data: bootData,
    updated_at: new Date().toISOString(),
  });
  if (pubErr) console.error('Error seeding public_site:', pubErr);
  else console.log('Seeded public_site bootstrap.');

  // 4. Seed Portal Indexes
  const portalIndexes = [
    {
      key: 'cms_bundle',
      data: {
        key: 'cms_bundle',
        branding: DEFAULT_BRANDING,
        appConfig: DEFAULT_APP_CONFIG,
        pages: DEFAULT_PAGES,
        publicCourses: DEFAULT_PUBLIC_COURSES,
        navigation: DEFAULT_NAVIGATION,
        news: DEFAULT_NEWS,
        gallery: DEFAULT_GALLERY,
        faqs: DEFAULT_FAQS,
        templates: DEFAULT_NOTIFICATION_TEMPLATES,
      },
    },
    {
      key: 'catalog_options',
      data: {
        key: 'catalog_options',
        categories: DEFAULT_CATEGORIES,
        venues: DEFAULT_VENUES,
        departments: DEFAULT_DEPARTMENTS,
        trainers: [],
      },
    },
    {
      key: 'courses',
      data: {
        key: 'courses',
        items: DEFAULT_COURSES,
      },
    },
    {
      key: 'roles_permissions',
      data: {
        key: 'roles_permissions',
        roles: DEFAULT_ROLES,
        permissions: DEFAULT_PERMISSIONS,
      },
    },
    {
      key: 'directory',
      data: {
        key: 'directory',
        items: [
          {
            id: superAdminUid,
            uid: superAdminUid,
            username: 'superadmin',
            email: superAdminEmail,
            fullName: 'Aviance Super Administrator',
            role: 'SUPER_ADMIN',
            status: 'active',
            departmentId: 'dept-adm',
            departmentName: 'Support & Administration',
            station: 'Accra',
            jobTitle: 'Super Administrator',
            createdAt: new Date().toISOString(),
          },
        ],
      },
    },
    { key: 'enrolments', data: { key: 'enrolments', items: [] } },
    { key: 'sessions', data: { key: 'sessions', items: [] } },
    { key: 'certificates', data: { key: 'certificates', items: [] } },
    { key: 'costs', data: { key: 'costs', items: [] } },
    { key: 'enquiries', data: { key: 'enquiries', items: [] } },
    { key: 'announcements', data: { key: 'announcements', items: [] } },
    { key: 'audit_recent', data: { key: 'audit_recent', logs: [] } },
  ];

  for (const idx of portalIndexes) {
    const { error: idxErr } = await supabase.from('portal_indexes').upsert({
      key: idx.key,
      data: idx.data,
      updated_at: new Date().toISOString(),
    });
    if (idxErr) console.error(`Error seeding portal_index ${idx.key}:`, idxErr);
  }
  console.log('Seeded portal indexes.');

  // 5. Seed Courses Table
  for (const [idx, c] of DEFAULT_COURSES.entries()) {
    const { error: courseErr } = await supabase.from('courses').upsert({
      id: c.id,
      code: c.code,
      title: c.title,
      slug: c.slug,
      category_id: c.categoryId || 'cat-general',
      category_name: c.categoryName || 'General',
      summary: c.description || '',
      description: c.description || '',
      objectives: c.objectives || '',
      syllabus: c.syllabus || '',
      intended_audience: c.intendedAudience || '',
      duration_label: c.durationLabel || '',
      default_venue_id: c.defaultVenueId || null,
      venue_name: c.venueName || null,
      capacity: Number(c.capacity || 25),
      prerequisites: c.prerequisites || null,
      level: 'All Levels',
      delivery_mode: c.deliveryMode || 'In-Person',
      duration_hours: Number(c.durationHours || 8),
      price_ghs: Number(c.priceGhs || 0),
      is_featured: idx < 4,
      is_mandatory: false,
      is_published: c.status === 'published',
      status: c.status || 'published',
      image_url: c.imageUrl || null,
    });
    if (courseErr) console.error(`Error seeding course ${c.code}:`, courseErr);
  }
  console.log(`Seeded ${DEFAULT_COURSES.length} courses.`);

  console.log('Seeding completed successfully!');
}

runSeed().catch((err) => {
  console.error('Seed script failed:', err);
  process.exit(1);
});
