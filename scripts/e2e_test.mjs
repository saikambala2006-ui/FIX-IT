import assert from 'node:assert/strict';

const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000/api/v1';

async function req(path, { method = 'GET', token, body } = {}) {
  const headers = {};
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (body && !(body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers,
    body: body ? (body instanceof FormData ? body : JSON.stringify(body)) : undefined,
  });
  const data = res.status === 204 ? null : await res.json().catch(() => ({}));
  return { status: res.status, data };
}

async function run() {
  console.log('1. Health check...');
  const health = await req('/health');
  assert.equal(health.status, 200);
  assert.equal(health.data.database, 'connected');

  console.log('2. Security: unauthenticated request rejected...');
  const unauth = await req('/projects');
  assert.equal(unauth.status, 401);

  console.log('3. Admin logs in...');
  const adminLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: 'admin@fixit.dev', password: 'Admin@123' },
  });
  assert.equal(adminLogin.status, 200);
  const adminToken = adminLogin.data.access_token;

  console.log('4. Admin creates new Manager and Developer accounts...');
  const suffix = Date.now();
  const mgrRes = await req('/users', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Test Manager',
      email: `mgr.${suffix}@fixit.dev`,
      password: 'Password@123',
      role: 'MANAGER',
      job_title: 'QA Engineering Manager',
      technologies: ['Python', 'SQL'],
    },
  });
  assert.equal(mgrRes.status, 201);

  const devRes = await req('/users', {
    method: 'POST',
    token: adminToken,
    body: {
      name: 'Test Developer',
      email: `dev.${suffix}@fixit.dev`,
      password: 'Password@123',
      role: 'DEVELOPER',
      job_title: 'Full-Stack Developer',
      technologies: ['React', 'Python'],
    },
  });
  assert.equal(devRes.status, 201);
  const devId = devRes.data.id;

  console.log('5. Manager logs in...');
  const mgrLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: `mgr.${suffix}@fixit.dev`, password: 'Password@123' },
  });
  assert.equal(mgrLogin.status, 200);
  const mgrToken = mgrLogin.data.access_token;

  console.log('6. Security: Manager cannot access admin-only /users endpoint...');
  const mgrUsers = await req('/users', { token: mgrToken });
  assert.equal(mgrUsers.status, 403);

  console.log('7. Manager creates a software project...');
  const projRes = await req('/projects', {
    method: 'POST',
    token: mgrToken,
    body: {
      name: `Auth Service ${suffix}`,
      description: 'Core OAuth and session management service',
      project_type: 'Backend API',
      technologies: ['Python', 'SQL'],
      status: 'ACTIVE',
    },
  });
  assert.equal(projRes.status, 201);
  const projId = projRes.data.id;

  console.log('8. Manager adds developer to project...');
  const addMem = await req(`/projects/${projId}/members`, {
    method: 'POST',
    token: mgrToken,
    body: { user_id: devId, role_in_project: 'Backend Developer' },
  });
  assert.equal(addMem.status, 201);

  console.log('9. Manager creates a bug ticket and assigns to developer...');
  const ticketRes = await req('/tickets', {
    method: 'POST',
    token: mgrToken,
    body: {
      title: 'Fix JWT expiry edge case',
      project_id: projId,
      category: 'BUG',
      priority: 'HIGH',
      difficulty: 'INTERMEDIATE',
      assigned_developer_id: devId,
      description: 'Tokens expiring within 1 second fail refresh check.',
      problem_statement: 'Clock skew tolerance missing in JWT verification.',
      expected_behaviour: 'Valid tokens within skew window succeed.',
      actual_behaviour: 'Returns 401 prematurely.',
      reproduction_steps: '1. Issue token\n2. Verify at boundary',
      technologies: ['Python'],
    },
  });
  assert.equal(ticketRes.status, 201);
  assert.equal(ticketRes.data.status, 'ASSIGNED');
  const ticketId = ticketRes.data.id;

  console.log('10. Developer logs in...');
  const devLogin = await req('/auth/login', {
    method: 'POST',
    body: { email: `dev.${suffix}@fixit.dev`, password: 'Password@123' },
  });
  assert.equal(devLogin.status, 200);
  const devToken = devLogin.data.access_token;

  console.log('11. Security: Developer cannot create tickets or access admin logs...');
  const devCreateTicket = await req('/tickets', {
    method: 'POST',
    token: devToken,
    body: { title: 'Unauthorized', project_id: projId, category: 'BUG' },
  });
  assert.equal(devCreateTicket.status, 403);
  const devLogs = await req('/activity-logs', { token: devToken });
  assert.equal(devLogs.status, 403);

  console.log('12. Developer starts working on ticket...');
  const startRes = await req(`/tickets/${ticketId}/start`, {
    method: 'POST',
    token: devToken,
  });
  assert.equal(startRes.status, 200);
  assert.equal(startRes.data.status, 'IN_PROGRESS');

  console.log('13. Security: Upload rejects executable .exe file...');
  const badForm = new FormData();
  badForm.append('file', new Blob(['MZ'], { type: 'application/octet-stream' }), 'malware.exe');
  const badUpload = await req('/uploads', { method: 'POST', token: devToken, body: badForm });
  assert.equal(badUpload.status, 400);

  console.log('14. Developer submits v1 solution...');
  const sub1 = await req(`/tickets/${ticketId}/submissions`, {
    method: 'POST',
    token: devToken,
    body: {
      explanation: 'Added leeway=30 seconds to jwt.decode verification.',
      github_repo_url: 'https://github.com/fixit-corp/auth-service',
      github_pr_url: 'https://github.com/fixit-corp/auth-service/pull/1',
      code_snippets: { 'security.py': 'jwt.decode(token, key, leeway=30)' },
    },
  });
  assert.equal(sub1.status, 201);
  assert.equal(sub1.data.version, 1);
  const sub1Id = sub1.data.id;

  console.log('15. Security: Developer cannot approve their own submission...');
  const devReview = await req(`/submissions/${sub1Id}/review`, {
    method: 'POST',
    token: devToken,
    body: { decision: 'APPROVED', feedback: 'Self approve attempt' },
  });
  assert.equal(devReview.status, 403);

  console.log('16. Manager rejects v1 without feedback -> 400, then rejects with feedback -> 200...');
  const badReject = await req(`/submissions/${sub1Id}/review`, {
    method: 'POST',
    token: mgrToken,
    body: { decision: 'REJECTED', feedback: '' },
  });
  assert.equal(badReject.status, 400);

  const rejectRes = await req(`/submissions/${sub1Id}/review`, {
    method: 'POST',
    token: mgrToken,
    body: { decision: 'REJECTED', feedback: 'Please reduce leeway to 10s and add unit test.' },
  });
  assert.equal(rejectRes.status, 200);
  assert.equal(rejectRes.data.status, 'REJECTED');

  console.log('17. Ticket returned to IN_PROGRESS; Developer submits v2...');
  const tAfterReject = await req(`/tickets/${ticketId}`, { token: devToken });
  assert.equal(tAfterReject.data.status, 'IN_PROGRESS');

  const sub2 = await req(`/tickets/${ticketId}/submissions`, {
    method: 'POST',
    token: devToken,
    body: {
      explanation: 'Reduced leeway to 10s and added boundary unit tests.',
      github_pr_url: 'https://github.com/fixit-corp/auth-service/pull/2',
    },
  });
  assert.equal(sub2.status, 201);
  assert.equal(sub2.data.version, 2);

  console.log('18. Manager approves v2; ticket becomes APPROVED...');
  const approveRes = await req(`/submissions/${sub2.data.id}/review`, {
    method: 'POST',
    token: mgrToken,
    body: { decision: 'APPROVED', feedback: 'Looks great, approved.' },
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.status, 'APPROVED');

  const tFinal = await req(`/tickets/${ticketId}`, { token: devToken });
  assert.equal(tFinal.data.status, 'APPROVED');

  console.log('19. Admin sees updated database statistics...');
  const adminDash = await req('/reports/dashboard', { token: adminToken });
  assert.equal(adminDash.status, 200);
  assert.ok(adminDash.data.stats.approved_tickets >= 2);

  console.log('ALL E2E WORKFLOW & SECURITY TESTS PASSED!');
}

run().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});
