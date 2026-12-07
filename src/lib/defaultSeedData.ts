import { doc, getDoc, serverTimestamp, writeBatch, db, handleFirestoreError, OperationType } from './supabaseAdapter.ts';

export const BOOTSTRAP_SUPER_ADMIN_EMAIL =
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_BOOTSTRAP_SUPER_ADMIN_EMAIL
    ? String(import.meta.env.VITE_BOOTSTRAP_SUPER_ADMIN_EMAIL).trim().toLowerCase()
    : 'korantengabrahamagyei@gmail.com');

export const DEFAULT_BRANDING = {
  companyName: 'Aviance Ghana Limited',
  trainingCentreName: 'Aviance Ghana Training Centre',
  tagline: 'Developing People. Strengthening Aviation.',
  logoUrl: '/assets/aistudio/AVIANCEGHANA_4662d3c8.jpg' as string | null,
  faviconUrl: '/pwa-192x192.png' as string | null,
  primaryBlue: '#284898',
  cyanAccent: '#00B0D8',
  skyLight: '#88D0E8',
  avianceGreen: '#80C040',
  darkNavy: '#172B4D',
  lightBg: '#F5F8FC',
  footerText:
    'Aviance Ghana Limited — Providing safe, secure and competitive aircraft ground-handling and cargo services across Accra, Kumasi and Tamale since 1994.',
  socialLinks: {
    website: 'https://www.avianceghana.com/',
    linkedin: 'https://www.linkedin.com',
    facebook: '',
    x: '',
  },
  contactInfo: {
    headOffice: 'Kotoka International Airport, Accra, Ghana',
    stations: 'Accra (ACC) · Kumasi (KMS) · Tamale (TML)',
    email: 'info@avianceghana.com',
    trainingEmail: 'training@avianceghana.com',
    phone: '+233 (0) 302 778 023 (Editable placeholder — verify with administrator)',
    officeHours: 'Monday – Friday, 08:00 – 17:00 GMT (Africa/Accra)',
  },
};

export const DEFAULT_APP_CONFIG = {
  defaultTimezone: 'Africa/Accra',
  sessionTimeoutMinutes: 45,
  enforcePasswordComplexity: true,
  allowGoogleSignIn: true,
  publicEnquiriesEnabled: true,
  maintenanceMode: false,
  certificatePrefix: 'AVG-TRN',
  signatoryName: 'Head of Training & Development',
  signatoryTitle: 'Aviance Ghana Training Centre',
  publicPortalUrl: 'https://ais-pre-4ewzjvc7ien6ve2ehd2vfi-409228940318.europe-west2.run.app',
};

export const DEFAULT_ROLES = [
  {
    id: 'role-super-admin',
    code: 'SUPER_ADMIN',
    name: 'Super Administrator',
    description:
      'Complete system governance, public website CMS, role permissions, security settings, and full training oversight.',
    isSystem: true,
  },
  {
    id: 'role-training-admin',
    code: 'TRAINING_ADMIN',
    name: 'Training Administrator',
    description:
      'Manages staff records, courses, enrolments, schedules, attendance, assessments, certificates, and recorded training costs.',
    isSystem: true,
  },
  {
    id: 'role-trainer',
    code: 'TRAINER',
    name: 'Trainer / Instructor',
    description:
      'Delivers assigned courses, uploads learning materials, records session attendance, grades assessments, and provides trainee feedback.',
    isSystem: true,
  },
  {
    id: 'role-staff',
    code: 'STAFF',
    name: 'Staff / Trainee',
    description:
      'Accesses assigned courses, learning materials, attendance records, assessment results, certificates, and personal Training Passport.',
    isSystem: true,
  },
  {
    id: 'role-management',
    code: 'MANAGEMENT',
    name: 'Management / Report Viewer',
    description:
      'Read-only executive reporting access covering completion rates, departmental participation, training hours, and cost analytics.',
    isSystem: true,
  },
];

export const DEFAULT_PERMISSIONS = (() => {
  const rows: Array<{ id: string; roleCode: string; resource: string; action: string; allowed: boolean }> = [];
  let seq = 1;
  for (const resource of [
    'users', 'roles', 'staff', 'courses', 'enrolments', 'sessions', 'attendance',
    'assessments', 'results', 'certificates', 'materials', 'costs', 'cms',
    'enquiries', 'reports', 'audit_logs', 'settings',
  ]) {
    for (const action of ['view', 'create', 'edit', 'delete', 'export']) {
      rows.push({
        id: `perm-${seq++}`,
        roleCode: 'SUPER_ADMIN',
        resource,
        action,
        allowed: !(resource === 'audit_logs' && (action === 'edit' || action === 'delete')),
      });
    }
  }
  for (const resource of [
    'staff', 'courses', 'enrolments', 'sessions', 'attendance',
    'assessments', 'results', 'certificates', 'materials', 'costs', 'reports',
  ]) {
    for (const action of ['view', 'create', 'edit', 'export']) {
      rows.push({
        id: `perm-${seq++}`,
        roleCode: 'TRAINING_ADMIN',
        resource,
        action,
        allowed: true,
      });
    }
  }
  rows.push({ id: `perm-${seq++}`, roleCode: 'TRAINING_ADMIN', resource: 'enquiries', action: 'view', allowed: true });

  for (const resource of ['courses', 'sessions', 'attendance', 'assessments', 'results', 'materials', 'reports']) {
    for (const action of ['view', 'create', 'edit']) {
      rows.push({
        id: `perm-${seq++}`,
        roleCode: 'TRAINER',
        resource,
        action,
        allowed: !(resource === 'courses' && action !== 'view'),
      });
    }
  }

  for (const [resource, action] of [
    ['courses', 'view'],
    ['materials', 'view'],
    ['attendance', 'view'],
    ['results', 'view'],
    ['certificates', 'view'],
    ['certificates', 'export'],
  ] as const) {
    rows.push({ id: `perm-${seq++}`, roleCode: 'STAFF', resource, action, allowed: true });
  }

  for (const resource of ['reports', 'costs', 'courses', 'staff', 'attendance', 'results']) {
    for (const action of ['view', 'export']) {
      rows.push({
        id: `perm-${seq++}`,
        roleCode: 'MANAGEMENT',
        resource,
        action,
        allowed: action === 'view' || resource === 'reports',
      });
    }
  }

  return rows;
})();

export const DEFAULT_DEPARTMENTS = [
  { id: 'dept-rmp', name: 'Ramp & Ground Operations', code: 'RMP', description: 'Aircraft turnaround, marshalling, airside driving, and GSE operations.' },
  { id: 'dept-pax', name: 'Passenger & Customer Services', code: 'PAX', description: 'Check-in, boarding, arrivals, and airline customer experience.' },
  { id: 'dept-cgo', name: 'Cargo & Mail Handling', code: 'CGO', description: 'Air cargo acceptance, ULD build-up, documentation, and warehouse handling.' },
  { id: 'dept-sms', name: 'Safety, Security & Compliance', code: 'SMS', description: 'Safety Management Systems, human factors, and regulatory compliance.' },
  { id: 'dept-trn', name: 'Training & Development', code: 'TRN', description: 'Aviance Ghana Training Centre instructional and curriculum team.' },
  { id: 'dept-adm', name: 'Support & Administration', code: 'ADM', description: 'Corporate operations, HR, finance, and station administration.' },
];

export const DEFAULT_VENUES = [
  {
    id: 'venue-large',
    name: 'Large Training Room',
    location: 'Aviance Ghana Training Centre, Kotoka International Airport, Accra',
    capacity: 25,
    roomType: 'Large Classroom',
    equipment: 'Audio-visual projection, dual presentation displays, airside briefing boards',
    isActive: true,
  },
  {
    id: 'venue-standard',
    name: 'Standard Training Room',
    location: 'Aviance Ghana Training Centre, Kotoka International Airport, Accra',
    capacity: 12,
    roomType: 'Standard Classroom',
    equipment: 'Interactive display, whiteboard, modular seating',
    isActive: true,
  },
  {
    id: 'venue-small',
    name: 'Small Training Room',
    location: 'Aviance Ghana Training Centre, Kotoka International Airport, Accra',
    capacity: 6,
    roomType: 'Seminar / Assessment Room',
    equipment: 'Presentation screen, small-group assessment workstations',
    isActive: true,
  },
  {
    id: 'venue-airside',
    name: 'Airside Practical Training Zone',
    location: 'Kotoka International Airport Apron Operational Area, Accra',
    capacity: 15,
    roomType: 'Practical Airside Bay',
    equipment: 'Ground Support Equipment (GSE) practical cones, marshalling & safety briefing gear',
    isActive: true,
  },
];

export const DEFAULT_CATEGORIES = [
  { id: 'cat-sms', name: 'Safety & Human Factors', slug: 'safety-human-factors', description: 'Core aviation safety management, human factors, and airside risk prevention.', sortOrder: 1 },
  { id: 'cat-ramp', name: 'Ramp & Airside Operations', slug: 'ramp-airside-operations', description: 'Aircraft turnaround coordination, ramp safety, airside driving, and tractor operations.', sortOrder: 2 },
  { id: 'cat-pax', name: 'Passenger & Customer Services', slug: 'passenger-customer-services', description: 'Frontline passenger handling and airline customer service standards.', sortOrder: 3 },
  { id: 'cat-cargo', name: 'Cargo & Mail Operations', slug: 'cargo-mail-operations', description: 'Cargo and mail acceptance, handling procedures, and warehouse safety.', sortOrder: 4 },
];

export const DEFAULT_COURSES = [
  {
    id: 'crs-sms-101',
    code: 'AVG-SMS-101',
    title: 'Safety Management Systems',
    slug: 'safety-management-systems',
    categoryId: 'cat-sms',
    categoryName: 'Safety & Human Factors',
    description:
      'Foundational and operational Safety Management Systems (SMS) principles supporting hazard identification, safety reporting, and risk mitigation across ground-handling operations. (Editable template — administrator review recommended.)',
    objectives:
      'Understand SMS pillars, recognize airside hazards, apply proactive risk assessment, and uphold Aviance Ghana safety reporting responsibilities.',
    syllabus:
      'Module 1: Safety Policy & Objectives\nModule 2: Hazard Identification & Risk Management\nModule 3: Safety Assurance & Reporting\nModule 4: Safety Promotion & Just Culture',
    intendedAudience: 'All operational, supervisory, and administrative aviation personnel.',
    durationHours: 8,
    durationLabel: 'Duration configured by administrator',
    deliveryMode: 'In-Person',
    defaultVenueId: 'venue-large',
    venueName: 'Large Training Room',
    primaryTrainerId: null as string | null,
    trainerUid: null as string | null,
    trainerName: null as string | null,
    capacity: 25,
    prerequisites: 'None',
    priceGhs: 0,
    status: 'published',
    imageUrl: '/src/assets/images/training_centre_classroom_1795820250509.jpg',
  },
  {
    id: 'crs-hmf-102',
    code: 'AVG-HMF-102',
    title: 'Human Factors',
    slug: 'human-factors',
    categoryId: 'cat-sms',
    categoryName: 'Safety & Human Factors',
    description:
      'Examines human performance, communication, fatigue awareness, situational awareness, and error prevention in high-tempo aviation ground environments. (Editable template — administrator review recommended.)',
    objectives:
      'Identify human factors contributing to operational errors, strengthen crew communication, and apply situational awareness tools.',
    syllabus:
      'Module 1: Introduction to Aviation Human Factors\nModule 2: Situational Awareness & Decision Making\nModule 3: Fatigue, Stress & Distraction Management\nModule 4: Team Communication & Error Chains',
    intendedAudience: 'Ramp agents, passenger service officers, cargo handlers, and supervisors.',
    durationHours: 8,
    durationLabel: 'Duration configured by administrator',
    deliveryMode: 'In-Person',
    defaultVenueId: 'venue-large',
    venueName: 'Large Training Room',
    primaryTrainerId: null as string | null,
    trainerUid: null as string | null,
    trainerName: null as string | null,
    capacity: 25,
    prerequisites: 'None',
    priceGhs: 0,
    status: 'published',
    imageUrl: '/src/assets/images/training_centre_classroom_1795820250509.jpg',
  },
  {
    id: 'crs-rmp-103',
    code: 'AVG-RMP-103',
    title: 'Ramp Safety',
    slug: 'ramp-safety',
    categoryId: 'cat-ramp',
    categoryName: 'Ramp & Airside Operations',
    description:
      'Comprehensive airside apron safety procedures covering aircraft danger zones, PPE compliance, FOD prevention, chocking, and safe GSE positioning. (Editable template — administrator review recommended.)',
    objectives:
      'Operate safely around live aircraft, enforce Foreign Object Debris (FOD) control, and execute standard apron safety protocols.',
    syllabus:
      'Module 1: Apron Hazards & Aircraft Danger Zones\nModule 2: Personal Protective Equipment & FOD Control\nModule 3: Aircraft Arrival, Chocking & Departure Safety\nModule 4: Emergency Response on the Ramp',
    intendedAudience: 'Ramp handlers, equipment operators, and airside supervisory teams.',
    durationHours: 12,
    durationLabel: 'Duration configured by administrator',
    deliveryMode: 'Blended',
    defaultVenueId: 'venue-large',
    venueName: 'Large Training Room',
    primaryTrainerId: null as string | null,
    trainerUid: null as string | null,
    trainerName: null as string | null,
    capacity: 25,
    prerequisites: 'Safety Management Systems',
    priceGhs: 0,
    status: 'published',
    imageUrl: '/src/assets/images/ramp_safety_training_1795820251226.jpg',
  },
  {
    id: 'crs-csv-104',
    code: 'AVG-CSV-104',
    title: 'Customer Service',
    slug: 'customer-service',
    categoryId: 'cat-pax',
    categoryName: 'Passenger & Customer Services',
    description:
      'Service excellence standards for frontline aviation staff, emphasizing professional communication, empathy, cultural awareness, and service recovery. (Editable template — administrator review recommended.)',
    objectives:
      'Deliver courteous, consistent passenger interactions, handle service disruptions calmly, and represent airline partner standards.',
    syllabus:
      'Module 1: Service Excellence in Aviation\nModule 2: Professional Communication & Body Language\nModule 3: Managing Disruptions & De-escalation\nModule 4: Supporting Passengers with Special Needs',
    intendedAudience: 'Passenger service agents, lounge staff, and frontline representatives.',
    durationHours: 8,
    durationLabel: 'Duration configured by administrator',
    deliveryMode: 'In-Person',
    defaultVenueId: 'venue-large',
    venueName: 'Large Training Room',
    primaryTrainerId: null as string | null,
    trainerUid: null as string | null,
    trainerName: null as string | null,
    capacity: 25,
    prerequisites: 'None',
    priceGhs: 0,
    status: 'published',
    imageUrl: '/src/assets/images/passenger_service_training_1795820251884.jpg',
  },
  {
    id: 'crs-pax-105',
    code: 'AVG-PAX-105',
    title: 'Passenger Handling',
    slug: 'passenger-handling',
    categoryId: 'cat-pax',
    categoryName: 'Passenger & Customer Services',
    description:
      'End-to-end passenger processing workflows covering check-in, travel document awareness, boarding gate coordination, baggage acceptance, and arrivals support. (Editable template — administrator review recommended.)',
    objectives:
      'Execute accurate check-in and boarding procedures while maintaining safety, security awareness, and on-time departure support.',
    syllabus:
      'Module 1: Check-In & Baggage Acceptance Standards\nModule 2: Boarding Gate Procedures & Load Reconciliation\nModule 3: Irregular Operations & Passenger Care\nModule 4: Arrivals & Baggage Service',
    intendedAudience: 'Passenger handling agents and duty officers.',
    durationHours: 16,
    durationLabel: 'Duration configured by administrator',
    deliveryMode: 'In-Person',
    defaultVenueId: 'venue-large',
    venueName: 'Large Training Room',
    primaryTrainerId: null as string | null,
    trainerUid: null as string | null,
    trainerName: null as string | null,
    capacity: 25,
    prerequisites: 'Customer Service',
    priceGhs: 0,
    status: 'published',
    imageUrl: '/src/assets/images/passenger_service_training_1795820251884.jpg',
  },
  {
    id: 'crs-trn-106',
    code: 'AVG-TRN-106',
    title: 'Turnaround Coordination',
    slug: 'turnaround-coordination',
    categoryId: 'cat-ramp',
    categoryName: 'Ramp & Airside Operations',
    description:
      'Structured coordination of aircraft ground turnaround timelines, multi-team communication, load control liaison, and safe on-time dispatch readiness. (Editable template — administrator review recommended.)',
    objectives:
      'Coordinate ramp, fuelling, catering, cleaning, and passenger teams effectively against turnaround milestones.',
    syllabus:
      'Module 1: Turnaround Timeline & Critical Path\nModule 2: Pre-Arrival Briefing & Stand Inspection\nModule 3: Multi-Team Coordination & Safety Checks\nModule 4: Dispatch Readiness & Post-Departure Review',
    intendedAudience: 'Turnaround coordinators, ramp supervisors, and dispatch leads.',
    durationHours: 16,
    durationLabel: 'Duration configured by administrator',
    deliveryMode: 'Blended',
    defaultVenueId: 'venue-standard',
    venueName: 'Standard Training Room',
    primaryTrainerId: null as string | null,
    trainerUid: null as string | null,
    trainerName: null as string | null,
    capacity: 12,
    prerequisites: 'Ramp Safety',
    priceGhs: 0,
    status: 'published',
    imageUrl: '/src/assets/images/hero_aviation_ground_handling_1795820250481.jpg',
  },
  {
    id: 'crs-asd-107',
    code: 'AVG-ASD-107',
    title: 'Airside Driving',
    slug: 'airside-driving',
    categoryId: 'cat-ramp',
    categoryName: 'Ramp & Airside Operations',
    description:
      'Rules, markings, right-of-way priorities, speed discipline, and low-visibility safety procedures for operating vehicles within airside movement areas. (Editable template — administrator review recommended.)',
    objectives:
      'Interpret airside markings and signage accurately and maintain strict aircraft right-of-way and speed compliance.',
    syllabus:
      'Module 1: Airside Layout, Markings & Signage\nModule 2: Aircraft Right-of-Way & Speed Limits\nModule 3: Apron Traffic Discipline & Night/Low-Visibility Rules\nModule 4: Practical Airside Driving Assessment',
    intendedAudience: 'Authorized personnel required to drive vehicles airside.',
    durationHours: 8,
    durationLabel: 'Duration configured by administrator',
    deliveryMode: 'Practical',
    defaultVenueId: 'venue-airside',
    venueName: 'Airside Practical Training Zone',
    primaryTrainerId: null as string | null,
    trainerUid: null as string | null,
    trainerName: null as string | null,
    capacity: 12,
    prerequisites: 'Valid driver licence & Ramp Safety',
    priceGhs: 0,
    status: 'published',
    imageUrl: '/src/assets/images/ramp_safety_training_1795820251226.jpg',
  },
  {
    id: 'crs-trc-108',
    code: 'AVG-TRC-108',
    title: 'Tractor Driving',
    slug: 'tractor-driving',
    categoryId: 'cat-ramp',
    categoryName: 'Ramp & Airside Operations',
    description:
      'Safe operation, pre-use inspection, coupling, towing dynamics, and manoeuvring of baggage and cargo tow tractors in congested apron areas. (Editable template — administrator review recommended.)',
    objectives:
      'Perform thorough pre-operation checks, safely couple dollies/carts, and manoeuvre tow tractors without incident.',
    syllabus:
      'Module 1: Tow Tractor Systems & Daily Inspections\nModule 2: Safe Hitching & Dolly Train Limits\nModule 3: Braking, Turning Radius & Aircraft Clearance\nModule 4: Practical Manoeuvring Evaluation',
    intendedAudience: 'Baggage and cargo equipment operators.',
    durationHours: 8,
    durationLabel: 'Duration configured by administrator',
    deliveryMode: 'Practical',
    defaultVenueId: 'venue-airside',
    venueName: 'Airside Practical Training Zone',
    primaryTrainerId: null as string | null,
    trainerUid: null as string | null,
    trainerName: null as string | null,
    capacity: 12,
    prerequisites: 'Airside Driving',
    priceGhs: 0,
    status: 'published',
    imageUrl: '/src/assets/images/ramp_safety_training_1795820251226.jpg',
  },
  {
    id: 'crs-cgo-109',
    code: 'AVG-CGO-109',
    title: 'Cargo and Mail Handling',
    slug: 'cargo-and-mail-handling',
    categoryId: 'cat-cargo',
    categoryName: 'Cargo & Mail Operations',
    description:
      'Procedures for air cargo and mail acceptance, ULD handling, documentation accuracy, warehouse safety, and secure ramp transfer. (Editable template — administrator review recommended.)',
    objectives:
      'Handle air cargo and mail consignments safely, inspect ULD integrity, and maintain accurate handling documentation.',
    syllabus:
      'Module 1: Cargo & Mail Acceptance Fundamentals\nModule 2: ULD Handling, Restraint & Storage\nModule 3: Warehouse Safety & Manual Handling\nModule 4: Documentation & Ramp Transfer Coordination',
    intendedAudience: 'Cargo warehouse staff, mail handlers, and load supervisors.',
    durationHours: 12,
    durationLabel: 'Duration configured by administrator',
    deliveryMode: 'In-Person',
    defaultVenueId: 'venue-large',
    venueName: 'Large Training Room',
    primaryTrainerId: null as string | null,
    trainerUid: null as string | null,
    trainerName: null as string | null,
    capacity: 25,
    prerequisites: 'None',
    priceGhs: 0,
    status: 'published',
    imageUrl: '/src/assets/images/cargo_operations_training_1795820251806.jpg',
  },
];

export const DEFAULT_PUBLIC_COURSES = DEFAULT_COURSES.map((c, idx) => ({
  id: `pub-${c.id}`,
  courseId: c.id,
  categoryId: c.categoryId,
  title: c.title,
  slug: c.slug,
  summary: c.description.replace(' (Editable template — administrator review recommended.)', ''),
  description: c.description,
  learningObjectives: c.objectives,
  courseContent: c.syllabus,
  intendedAudience: c.intendedAudience,
  generalDuration: 'Contact Training Centre for approved session duration',
  showDuration: true,
  imageUrl: c.imageUrl,
  enquiryContactEmail: 'training@avianceghana.com',
  isFeatured: idx < 4,
  status: 'published',
  sortOrder: idx + 1,
}));

export const DEFAULT_NAVIGATION = [
  { id: 'nav-1', label: 'Home', path: '/', sortOrder: 1, isVisible: true },
  { id: 'nav-2', label: 'About', path: '/about', sortOrder: 2, isVisible: true },
  { id: 'nav-3', label: 'Training Programmes', path: '/programmes', sortOrder: 3, isVisible: true },
  { id: 'nav-4', label: 'Facilities', path: '/facilities', sortOrder: 4, isVisible: true },
  { id: 'nav-5', label: 'News & Updates', path: '/news', sortOrder: 5, isVisible: true },
  { id: 'nav-6', label: 'Contact', path: '/contact', sortOrder: 6, isVisible: true },
];

export const DEFAULT_PAGES = [
  {
    id: 'page-home',
    slug: 'home',
    title: 'Home',
    heroEyebrow: 'Aviance Ghana Training Centre · Established 1994',
    heroTitle: 'Developing People. Strengthening Aviation.',
    heroSubtitle:
      'Building professional competence, operational excellence and a culture of continuous learning through aviation-focused training and development across Accra, Kumasi, and Tamale.',
    heroImageUrl: '/src/assets/images/hero_aviation_ground_handling_1795820250481.jpg',
    seoTitle: 'Aviance Ghana Training & Development | Aviation Ground-Handling Training',
    seoDescription:
      'Official Training & Development portal for Aviance Ghana Limited. Explore aviation training programmes, facilities, and enterprise staff portal access.',
    status: 'published',
    sortOrder: 1,
    isSystemPage: true,
    contentJson: {
      primaryCtaLabel: 'Explore Programmes',
      primaryCtaPath: '/programmes',
      secondaryCtaLabel: 'Staff Portal Access',
      secondaryCtaPath: '/portal-access',
      aboutHeading: 'About Aviance Ghana Limited',
      aboutSummary:
        'Established in 1994, Aviance Ghana Limited provides aviation, ground-handling, and cargo-related services supporting airline operations across Accra, Kumasi, and Tamale.',
      visionText:
        'To become a leading and reliable provider of aircraft ground-handling services on the African continent.',
      missionText:
        'Delivering safe, secure, and competitive ground-handling services grounded in operational discipline and continuous staff development.',
      values: [
        { title: 'Safety', description: 'Uncompromising priority across every ramp, cargo, and passenger procedure.' },
        { title: 'Integrity', description: 'Accountable conduct, transparent compliance, and ethical aviation standards.' },
        { title: 'Quality', description: 'Consistent, reliable service execution aligned with international airline expectations.' },
        { title: 'Teamwork', description: 'Coordinated multi-unit collaboration across airside, terminal, and cargo teams.' },
      ],
      whyDevelopmentHeading: 'Why Professional Development Matters in Aviation',
      whyDevelopmentBody:
        'Ground handling is a safety-critical discipline where precision, human factors awareness, and procedural readiness directly protect passengers, crew, and aircraft.',
    },
  },
  {
    id: 'page-about',
    slug: 'about',
    title: 'About Aviance Ghana',
    heroEyebrow: 'Corporate Heritage · Since 1994',
    heroTitle: 'Grounded in Safety, Integrity, Quality and Teamwork.',
    heroSubtitle:
      'Aviance Ghana Limited supports airline ground-handling, passenger, ramp, and cargo operations across Ghana’s primary aviation gateways.',
    heroImageUrl: '/src/assets/images/passenger_service_training_1795820251884.jpg',
    seoTitle: 'About Aviance Ghana Limited | Aviation Ground Handling',
    seoDescription:
      'Learn about Aviance Ghana Limited, established in 1994, supporting Accra, Kumasi, and Tamale with safe, secure, and competitive ground-handling services.',
    status: 'published',
    sortOrder: 2,
    isSystemPage: true,
    contentJson: {
      overview:
        'Founded in 1994, Aviance Ghana Limited delivers comprehensive aircraft ground-handling and cargo-related services supporting operations in Accra, Kumasi, and Tamale.',
      stations: ['Accra (Kotoka International Airport)', 'Kumasi', 'Tamale'],
      noteForAdmin: 'Editable CMS page — Super Administrators can update corporate narrative and station notes directly in the CMS.',
    },
  },
  {
    id: 'page-training-centre',
    slug: 'training-centre',
    title: 'About the Training Centre',
    heroEyebrow: 'Aviance Ghana Training Centre',
    heroTitle: 'Dedicated Aviation Learning & Operational Readiness.',
    heroSubtitle:
      'Equipping operational personnel with structured classroom instruction and practical airside competence.',
    heroImageUrl: '/src/assets/images/training_centre_classroom_1795820250509.jpg',
    seoTitle: 'About the Training Centre | Aviance Ghana',
    seoDescription:
      'Discover the Aviance Ghana Training Centre, dedicated classrooms, and core aviation training areas.',
    status: 'published',
    sortOrder: 3,
    isSystemPage: true,
    contentJson: {
      overview:
        'The Aviance Ghana Training Centre coordinates structured induction, recurrent, and specialist aviation ground-handling training for internal personnel and approved enquiries.',
      disclaimer:
        'Operational ground-handling services and Training Centre courses are maintained distinctly. Public course availability is managed by the Super Administrator.',
    },
  },
  {
    id: 'page-training-areas',
    slug: 'training-areas',
    title: 'Training Areas',
    heroEyebrow: 'Core Competencies',
    heroTitle: 'Nine Core Aviation Ground-Handling Training Areas.',
    heroSubtitle:
      'Structured training domains covering safety management, ramp operations, passenger care, equipment handling, and air cargo.',
    heroImageUrl: '/src/assets/images/ramp_safety_training_1795820251226.jpg',
    seoTitle: 'Training Areas | Aviance Ghana Training Centre',
    seoDescription:
      'Explore Safety Management Systems, Human Factors, Ramp Safety, Passenger Handling, Airside Driving, and Cargo training areas.',
    status: 'published',
    sortOrder: 4,
    isSystemPage: true,
    contentJson: {
      summary: 'Each training area is maintained by the Training Centre administration and published selectively for public review.',
    },
  },
  {
    id: 'page-facilities',
    slug: 'facilities',
    title: 'Training Facilities',
    heroEyebrow: 'Learning Environment',
    heroTitle: 'Purpose-Built Rooms for Focused Aviation Instruction.',
    heroSubtitle:
      'Three dedicated classroom capacities complemented by practical airside briefing capabilities.',
    heroImageUrl: '/src/assets/images/training_centre_classroom_1795820250509.jpg',
    seoTitle: 'Training Facilities | Aviance Ghana Training Centre',
    seoDescription:
      'View Aviance Ghana Training Centre facilities including Large (25), Standard (12), and Small (6) training rooms.',
    status: 'published',
    sortOrder: 5,
    isSystemPage: true,
    contentJson: {
      summary:
        'Our training facility features flexible learning spaces sized for full cohorts, focused operational workshops, and small-group practical assessments.',
    },
  },
  {
    id: 'page-privacy',
    slug: 'privacy-policy',
    title: 'Privacy Policy',
    heroEyebrow: 'Governance & Data Protection',
    heroTitle: 'Privacy & Data Stewardship Policy.',
    heroSubtitle: 'How Aviance Ghana Limited handles training records and public enquiries.',
    heroImageUrl: null as string | null,
    seoTitle: 'Privacy Policy | Aviance Ghana Training & Development',
    seoDescription: 'Privacy policy governing public enquiries and authorized employee training records.',
    status: 'published',
    sortOrder: 6,
    isSystemPage: true,
    contentJson: {
      sections: [
        {
          heading: 'Public Website & Enquiries',
          body: 'Information submitted through the public Contact Us form is used strictly to respond to your enquiry and is accessible only to authorized Aviance Ghana administrators.',
        },
        {
          heading: 'Employee Training Records',
          body: 'Employee profiles, attendance logs, assessment results, and training passports are confidential corporate records protected by role-based access controls and audit logging.',
        },
        {
          heading: 'Certificate Verification',
          body: 'Public certificate verification reveals only the minimum details needed to confirm certificate authenticity without exposing private staff files.',
        },
      ],
    },
  },
  {
    id: 'page-terms',
    slug: 'terms-of-use',
    title: 'Terms of Use',
    heroEyebrow: 'Portal Governance',
    heroTitle: 'Terms of Use & Acceptable Access.',
    heroSubtitle: 'Rules governing use of the public website and the private Aviance training portal.',
    heroImageUrl: null as string | null,
    seoTitle: 'Terms of Use | Aviance Ghana Training & Development',
    seoDescription: 'Terms of use for Aviance Ghana public website visitors and authorized portal users.',
    status: 'published',
    sortOrder: 7,
    isSystemPage: true,
    contentJson: {
      sections: [
        {
          heading: 'Authorized Portal Access',
          body: 'Access to the Staff Training & Development Management Portal is strictly restricted to employees, trainers, administrators, and managers provisioned by Aviance Ghana Limited.',
        },
        {
          heading: 'Public Training Information',
          body: 'Publicly displayed training programmes are informational. Course availability, scheduling, and staff enrolments are administered exclusively by authorized Training Administrators.',
        },
      ],
    },
  },
];

export const DEFAULT_NEWS = [
  {
    id: 'news-1',
    slug: 'continuous-ramp-safety-and-turnaround-readiness',
    title: 'Strengthening Airside Ramp Safety & Turnaround Discipline Across Stations',
    excerpt:
      'An overview of how structured classroom briefings and practical apron reviews support safe ground operations across Accra, Kumasi, and Tamale.',
    content:
      'Aviance Ghana Limited places operational safety at the core of every aircraft turnaround. Through coordinated Safety Management Systems, Human Factors, and Ramp Safety instruction, ground-handling personnel reinforce consistent hazard awareness and communication practices across all stations.\n\n[Editable CMS article — Super Administrators can edit, publish, unpublish, or replace this update inside the Public Website CMS.]',
    category: 'Safety & Operations',
    coverImageUrl: '/src/assets/images/ramp_safety_training_1795820251226.jpg',
    authorName: 'Aviance Ghana Training Centre',
    status: 'published',
    publishedAt: new Date('2026-11-01T09:00:00Z').toISOString(),
  },
  {
    id: 'news-2',
    slug: 'training-centre-learning-spaces-overview',
    title: 'Dedicated Learning Spaces Supporting Aviation Competence',
    excerpt:
      'Inside our three configurable classroom capacities designed for cohort instruction, specialist workshops, and targeted assessments.',
    content:
      'The Aviance Ghana Training Centre operates Large (25-person), Standard (12-person), and Small (6-person) training rooms to match instructional requirements across safety, passenger handling, cargo operations, and equipment training.\n\n[Editable CMS article — Super Administrators can update or archive this announcement in the CMS.]',
    category: 'Training Facilities',
    coverImageUrl: '/src/assets/images/training_centre_classroom_1795820250509.jpg',
    authorName: 'Aviance Ghana Training Centre',
    status: 'published',
    publishedAt: new Date('2026-11-10T09:00:00Z').toISOString(),
  },
];

export const DEFAULT_GALLERY = [
  {
    id: 'gal-1',
    title: 'Aircraft Turnaround & Apron Coordination',
    caption: 'Ground-handling operations supporting safe aircraft turnaround.',
    category: 'Ramp Operations',
    imageUrl: '/src/assets/images/hero_aviation_ground_handling_1795820250481.jpg',
    sortOrder: 1,
    status: 'published',
  },
  {
    id: 'gal-2',
    title: 'Large Training Room Instruction',
    caption: 'Structured classroom learning inside the Aviance Ghana Training Centre.',
    category: 'Facilities',
    imageUrl: '/src/assets/images/training_centre_classroom_1795820250509.jpg',
    sortOrder: 2,
    status: 'published',
  },
  {
    id: 'gal-3',
    title: 'Airside Ramp Safety Briefing',
    caption: 'Practical safety briefing and ground support equipment awareness.',
    category: 'Safety Training',
    imageUrl: '/src/assets/images/ramp_safety_training_1795820251226.jpg',
    sortOrder: 3,
    status: 'published',
  },
  {
    id: 'gal-4',
    title: 'Cargo & Mail Handling Operations',
    caption: 'ULD container inspection and air cargo handling standards.',
    category: 'Cargo Operations',
    imageUrl: '/src/assets/images/cargo_operations_training_1795820251806.jpg',
    sortOrder: 4,
    status: 'published',
  },
  {
    id: 'gal-5',
    title: 'Passenger Service & Check-In Excellence',
    caption: 'Frontline customer service and passenger handling standards.',
    category: 'Passenger Services',
    imageUrl: '/src/assets/images/passenger_service_training_1795820251884.jpg',
    sortOrder: 5,
    status: 'published',
  },
];

export const DEFAULT_FAQS = [
  {
    id: 'faq-1',
    question: 'How do Aviance Ghana staff members access the Training Portal?',
    answer:
      'There is no public self-registration. Authorized Training Administrators or Super Administrators create staff accounts and issue a secure activation code. Once activated with Google SSO, staff sign in through Portal Access.',
    category: 'Portal Access',
    sortOrder: 1,
    status: 'published',
  },
  {
    id: 'faq-2',
    question: 'Can staff or visitors enrol themselves in a training course online?',
    answer:
      'No. Course assignments and enrolments are managed exclusively by authorized Training Administrators and Super Administrators to ensure capacity, eligibility, and schedule compliance.',
    category: 'Enrolment',
    sortOrder: 2,
    status: 'published',
  },
  {
    id: 'faq-3',
    question: 'Which airports does Aviance Ghana support?',
    answer:
      'Aviance Ghana Limited supports aviation ground-handling and cargo-related operations in Accra, Kumasi, and Tamale.',
    category: 'Company',
    sortOrder: 3,
    status: 'published',
  },
  {
    id: 'faq-4',
    question: 'What training room capacities are available at the Training Centre?',
    answer:
      'The Training Centre maintains three classroom configurations: the Large Training Room (25 people), Standard Training Room (12 people), and Small Training Room (6 people).',
    category: 'Facilities',
    sortOrder: 4,
    status: 'published',
  },
  {
    id: 'faq-5',
    question: 'How can an issued Aviance training certificate be verified?',
    answer:
      'Use the public Certificate Verification page and enter the unique verification identifier printed on the certificate. Only minimal authenticity details are displayed.',
    category: 'Certificates',
    sortOrder: 5,
    status: 'published',
  },
];

export const DEFAULT_NOTIFICATION_TEMPLATES = [
  {
    id: 'tpl-1',
    eventKey: 'account_created',
    name: 'Employee Account Invitation',
    subjectTemplate: 'Welcome to Aviance Ghana Training Portal — Activate Your Account',
    bodyTemplate: 'Hello {{fullName}}, an administrator has provisioned your Aviance Ghana Training Portal account. Use your secure activation code to activate access.',
    inAppEnabled: true,
    emailEnabled: true,
  },
  {
    id: 'tpl-2',
    eventKey: 'account_activated',
    name: 'Account Activated Confirmation',
    subjectTemplate: 'Aviance Ghana Training Portal — Account Activated',
    bodyTemplate: 'Hello {{fullName}}, your training portal account is now active.',
    inAppEnabled: true,
    emailEnabled: true,
  },
  {
    id: 'tpl-3',
    eventKey: 'course_assigned',
    name: 'Course Assignment Notice',
    subjectTemplate: 'New Course Assigned: {{courseTitle}}',
    bodyTemplate: 'You have been enrolled in {{courseTitle}}. Check your portal for venue, schedule, and learning materials.',
    inAppEnabled: true,
    emailEnabled: true,
  },
  {
    id: 'tpl-4',
    eventKey: 'upcoming_training',
    name: 'Upcoming Training Reminder',
    subjectTemplate: 'Upcoming Session Reminder: {{courseTitle}}',
    bodyTemplate: 'Reminder: Your session for {{courseTitle}} is scheduled for {{sessionDate}} (Africa/Accra) at {{venueName}}.',
    inAppEnabled: true,
    emailEnabled: true,
  },
  {
    id: 'tpl-5',
    eventKey: 'schedule_changed',
    name: 'Schedule Change Alert',
    subjectTemplate: 'Schedule Update: {{courseTitle}}',
    bodyTemplate: 'Please note a schedule update for {{courseTitle}}. Review the Training Calendar for the latest time and venue.',
    inAppEnabled: true,
    emailEnabled: true,
  },
  {
    id: 'tpl-6',
    eventKey: 'material_uploaded',
    name: 'New Learning Material',
    subjectTemplate: 'New Learning Material Added: {{courseTitle}}',
    bodyTemplate: 'A new learning resource ({{materialTitle}}) has been published for {{courseTitle}}.',
    inAppEnabled: true,
    emailEnabled: true,
  },
  {
    id: 'tpl-7',
    eventKey: 'assessment_deadline',
    name: 'Assessment Scheduled',
    subjectTemplate: 'Assessment Notice: {{assessmentTitle}}',
    bodyTemplate: 'An assessment ({{assessmentTitle}}) has been scheduled for {{courseTitle}} on {{assessmentDate}}.',
    inAppEnabled: true,
    emailEnabled: true,
  },
  {
    id: 'tpl-8',
    eventKey: 'results_published',
    name: 'Assessment Results Published',
    subjectTemplate: 'Results Published: {{courseTitle}}',
    bodyTemplate: 'Your evaluation results for {{assessmentTitle}} are now available in your portal.',
    inAppEnabled: true,
    emailEnabled: true,
  },
  {
    id: 'tpl-9',
    eventKey: 'certificate_issued',
    name: 'Training Certificate Issued',
    subjectTemplate: 'Certificate Issued: {{courseTitle}}',
    bodyTemplate: 'Congratulations! Your certificate ({{certificateNumber}}) for {{courseTitle}} is now available for download.',
    inAppEnabled: true,
    emailEnabled: true,
  },
  {
    id: 'tpl-10',
    eventKey: 'admin_announcement',
    name: 'Administrative Announcement',
    subjectTemplate: 'Aviance Training Centre Notice: {{title}}',
    bodyTemplate: '{{message}}',
    inAppEnabled: true,
    emailEnabled: true,
  },
];

export function buildDefaultPublicBootstrap() {
  const publishedPubCourses = DEFAULT_PUBLIC_COURSES.filter((c) => c.status === 'published');
  return {
    branding: DEFAULT_BRANDING,
    publicEnquiriesEnabled: DEFAULT_APP_CONFIG.publicEnquiriesEnabled,
    allowGoogleSignIn: DEFAULT_APP_CONFIG.allowGoogleSignIn,
    navigation: DEFAULT_NAVIGATION.filter((n) => n.isVisible),
    pages: DEFAULT_PAGES.filter((p) => p.status === 'published'),
    categories: DEFAULT_CATEGORIES,
    featuredCourses: publishedPubCourses.filter((c) => c.isFeatured),
    courses: publishedPubCourses,
    news: DEFAULT_NEWS.filter((n) => n.status === 'published'),
    faqs: DEFAULT_FAQS.filter((f) => f.status === 'published'),
    gallery: DEFAULT_GALLERY.filter((g) => g.status === 'published'),
    venues: DEFAULT_VENUES.filter((v) => v.isActive),
  };
}

let seedPromise: Promise<void> | null = null;

export async function ensureFirestoreSeeded(
  superAdminUid: string,
  superAdminEmail: string,
  superAdminName?: string | null
): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    const emailLower = superAdminEmail.trim().toLowerCase();
    const displayName = superAdminName?.trim() || 'Aviance Super Administrator';

    try {
      // 1. Always ensure admins/{uid} & users/{uid} exist for bootstrapped Super Admin first
      const adminRef = doc(db, 'admins', superAdminUid);
      const userRef = doc(db, 'users', superAdminUid);
      const [adminSnap, userSnap] = await Promise.all([getDoc(adminRef), getDoc(userRef)]);

      if (!adminSnap.exists() || !userSnap.exists()) {
        const batch = writeBatch(db);
        if (!adminSnap.exists()) {
          batch.set(adminRef, {
            uid: superAdminUid,
            email: emailLower,
            adminRole: 'SUPER_ADMIN',
            inviteId: null,
            assignedByUid: superAdminUid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        if (!userSnap.exists()) {
          batch.set(userRef, {
            uid: superAdminUid,
            username: 'superadmin',
            email: emailLower,
            fullName: displayName,
            phone: null,
            role: 'SUPER_ADMIN',
            status: 'active',
            avatarUrl: null,
            departmentId: 'dept-adm',
            departmentName: 'Support & Administration',
            employeeId: null,
            employeeCode: null,
            station: 'Accra',
            jobTitle: 'Super Administrator',
            emergencyContact: null,
            trainerId: null,
            trainerCode: null,
            specialization: null,
            bio: null,
            inviteId: null,
            lastLoginAt: new Date().toISOString(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        await batch.commit();
      }

      // 2. Seed public_site/bootstrap & portal_indexes if missing
      const cmsIndexSnap = await getDoc(doc(db, 'portal_indexes', 'cms_bundle'));
      if (!cmsIndexSnap.exists()) {
        const batch = writeBatch(db);
        const boot = buildDefaultPublicBootstrap();
        batch.set(doc(db, 'public_site', 'bootstrap'), {
          ...boot,
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'portal_indexes', 'cms_bundle'), {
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
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'portal_indexes', 'catalog_options'), {
          key: 'catalog_options',
          categories: DEFAULT_CATEGORIES,
          venues: DEFAULT_VENUES,
          departments: DEFAULT_DEPARTMENTS,
          trainers: [],
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'portal_indexes', 'courses'), {
          key: 'courses',
          items: DEFAULT_COURSES,
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'portal_indexes', 'roles_permissions'), {
          key: 'roles_permissions',
          roles: DEFAULT_ROLES,
          permissions: DEFAULT_PERMISSIONS,
          updatedAt: serverTimestamp(),
        });

        batch.set(doc(db, 'portal_indexes', 'directory'), {
          key: 'directory',
          items: [
            {
              id: superAdminUid,
              uid: superAdminUid,
              inviteId: null,
              username: 'superadmin',
              email: emailLower,
              fullName: displayName,
              phone: null,
              role: 'SUPER_ADMIN',
              status: 'active',
              departmentId: 'dept-adm',
              departmentName: 'Support & Administration',
              employeeId: null,
              employeeCode: null,
              jobTitle: 'Super Administrator',
              station: 'Accra',
              trainerId: null,
              trainerCode: null,
              specialization: null,
              createdAt: new Date().toISOString(),
            },
          ],
          updatedAt: serverTimestamp(),
        });

        for (const key of ['enrolments', 'sessions', 'certificates', 'costs', 'enquiries', 'announcements'] as const) {
          batch.set(doc(db, 'portal_indexes', key), {
            key,
            items: [],
            updatedAt: serverTimestamp(),
          });
        }

        batch.set(doc(db, 'portal_indexes', 'audit_recent'), {
          key: 'audit_recent',
          logs: [],
          updatedAt: serverTimestamp(),
        });

        // Also seed individual /courses/{courseId} docs so relational exists() in rules passes!
        for (const c of DEFAULT_COURSES) {
          batch.set(doc(db, 'courses', c.id), {
            ...c,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
      }
    } catch (err) {
      seedPromise = null;
      handleFirestoreError(err, OperationType.WRITE, 'portal_indexes/cms_bundle');
    }
  })();

  return seedPromise;
}
