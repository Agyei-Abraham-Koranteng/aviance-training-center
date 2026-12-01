import assert from 'node:assert/strict';

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3000';

async function req(path: string, init: RequestInit = {}, token?: string) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((init.headers as Record<string, string>) || {}),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;
  const res = await fetch(`${BASE_URL}${path}`, { ...init, headers });
  const text = await res.text();
  let json: any = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }
  return { status: res.status, data: json };
}

async function run() {
  console.log(`Running Aviance Ghana RBAC & Security verification against ${BASE_URL}...`);

  // 1. Public bootstrap & zero internal price/schedule leak
  const boot = await req('/api/public/bootstrap');
  assert.equal(boot.status, 200, 'Public bootstrap must return 200');
  assert.ok(Array.isArray(boot.data.courses), 'Public courses list present');
  for (const c of boot.data.courses) {
    assert.equal(c.priceGhs, undefined, 'Public courses must NOT expose internal priceGhs');
  }
  assert.equal(boot.data.isPreviewMode, false, 'Anonymous bootstrap must not enter preview mode');

  // Preview query without token must NOT expose drafts
  const anonPreview = await req('/api/public/bootstrap?preview=1');
  assert.equal(anonPreview.status, 200);
  assert.equal(anonPreview.data.isPreviewMode, false, 'Unauthenticated preview=1 must be ignored');

  // 1b. Public homepage HTML and courses API
  const homeRes = await fetch(`${BASE_URL}/`);
  assert.equal(homeRes.status, 200, 'Public homepage must return 200');
  const homeHtml = await homeRes.text();
  assert.ok(homeHtml.includes('Aviance Ghana'), 'Homepage HTML title/meta must include Aviance Ghana');

  const pubCourses = await req('/api/public/courses');
  assert.equal(pubCourses.status, 200, 'Public courses catalogue must return 200');
  assert.ok(Array.isArray(pubCourses.data) && pubCourses.data.length >= 6, 'Seeded public courses must be present');
  for (const c of pubCourses.data) {
    assert.equal(c.priceGhs, undefined, 'Public course catalogue must not expose internal priceGhs');
  }

  const missingCert = await req('/api/public/certificates/verify/VER-DOESNOTEXIST');
  assert.equal(missingCert.status, 404, 'Unknown certificate code must return 404');

  // 2. Protected routes must return 401 without token
  for (const protectedPath of [
    '/api/auth/me',
    '/api/admin/overview',
    '/api/admin/users',
    '/api/admin/cms/bundle',
    '/api/admin/audit-logs',
    '/api/staff/dashboard',
    '/api/staff/passport',
    '/api/trainer/dashboard',
    '/api/reports/executive',
  ]) {
    const unauth = await req(protectedPath);
    assert.equal(unauth.status, 401, `${protectedPath} must reject unauthenticated requests with 401`);
  }

  // 3. Invalid login & activation token checks
  const badLogin = await req('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ identifier: 'unknown@avianceghana.com', password: 'WrongPassword1!' }),
  });
  assert.equal(badLogin.status, 401, 'Unknown login must return 401');

  const badActivate = await req('/api/auth/activate', {
    method: 'POST',
    body: JSON.stringify({ token: 'invalid-token-value-12345', password: 'StrongPassword1!' }),
  });
  assert.equal(badActivate.status, 400, 'Invalid activation token must return 400');

  // 4. Honeypot check on public enquiry endpoint
  const honeypot = await req('/api/public/enquiries', {
    method: 'POST',
    body: JSON.stringify({
      fullName: 'Spam Bot',
      email: 'bot@example.com',
      subject: 'Automated spam test',
      message: 'This message should be silently ignored by the honeypot check.',
      website: 'https://spam-link.example.com',
    }),
  });
  assert.equal(honeypot.status, 200, 'Honeypot should return 200 without persisting');

  // 5. Check bootstrap status endpoint
  const bootStatus = await req('/api/auth/bootstrap-status');
  assert.equal(bootStatus.status, 200);
  assert.equal(bootStatus.data.superAdminEmail, 'korantengabrahamagyei@gmail.com');

  console.log('All anonymous, public isolation, and 401 security checks passed!');

  // Optional live RBAC test when SUPER_ADMIN_TEST_PASSWORD is provided (or when unclaimed, do not mutate prod state unintentionally)
  const adminPassword = process.env.SUPER_ADMIN_TEST_PASSWORD;
  if (adminPassword) {
    const login = await req('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier: 'korantengabrahamagyei@gmail.com', password: adminPassword }),
    });
    assert.equal(login.status, 200, 'Super Admin login failed');
    const adminToken = login.data.token;

    const health = await req('/api/admin/system-health', {}, adminToken);
    assert.equal(health.status, 200);
    assert.equal(health.data.databaseConnected, true);

    const permsRes = await req('/api/admin/roles-permissions', {}, adminToken);
    assert.equal(permsRes.status, 200);
    const auditEditPerm = permsRes.data.permissions.find(
      (p: any) => p.resource === 'audit_logs' && p.action === 'edit'
    );
    if (auditEditPerm) {
      const attempt = await req(
        `/api/admin/permissions/${auditEditPerm.id}`,
        { method: 'PATCH', body: JSON.stringify({ allowed: true }) },
        adminToken
      );
      assert.equal(attempt.status, 403, 'Audit log immutability rule must block editing permission');
    }
    console.log('Authenticated Super Admin & audit-immutability checks passed!');
  } else {
    console.log('Skipped live Super Admin mutation checks (SUPER_ADMIN_TEST_PASSWORD not set).');
  }
}

run().catch((err) => {
  console.error('RBAC/Security test failed:', err);
  process.exit(1);
});
