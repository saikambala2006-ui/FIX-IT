'use client';
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useEffect, useState } from 'react';
import { AppShell } from '@/components/app-shell';
import { apiFetch } from '@/lib/api';

export default function AiUsagePage() {
  const [data, setData] = useState<any>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<any>('/ai/usage').then(setData).catch((e) => setError(e.message));
  }, []);

  return (
    <AppShell allowedRoles={['ADMIN']}>
      <div className="space-y-6">
        <div><h1 className="text-2xl font-bold">AI Usage</h1><p className="text-sm text-muted-foreground">Recorded FIX IT AI activity</p></div>
        {error && <div className="rounded-md border border-destructive/30 p-3 text-sm text-destructive">{error}</div>}
        {data && (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <Metric label="Total AI requests" value={data.total_requests} />
              <Metric label="API errors" value={data.api_errors} />
              <Metric label="Developers" value={data.by_developer?.length || 0} />
            </div>
            <div className="grid gap-6 lg:grid-cols-2">
              <TableCard title="Requests by developer" headers={['Developer','Requests','Errors']} rows={(data.by_developer || []).map((x: any) => [x.name,x.requests,x.errors])} />
              <TableCard title="Feature usage" headers={['Feature','Requests','Errors']} rows={(data.by_feature || []).map((x: any) => [x.feature,x.requests,x.errors])} />
            </div>
            <TableCard title="Recent AI activity" headers={['Developer','Feature','Status','Error','Time']} rows={(data.recent_activity || []).map((x: any) => [x.developer_name,x.feature,x.status,x.error_code || '-',x.created_at])} />
          </>
        )}
      </div>
    </AppShell>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return <div className="rounded-xl border border-border bg-card p-5"><p className="text-xs uppercase text-muted-foreground">{label}</p><p className="mt-2 text-3xl font-bold">{value}</p></div>;
}

function TableCard({ title, headers, rows }: { title: string; headers: string[]; rows: any[][] }) {
  return (
    <div className="rounded-xl border border-border bg-card overflow-hidden">
      <h2 className="border-b border-border p-4 font-semibold">{title}</h2>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead><tr>{headers.map((h) => <th key={h} className="px-4 py-3 text-left text-xs text-muted-foreground">{h}</th>)}</tr></thead>
          <tbody className="divide-y divide-border">{rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j} className="px-4 py-3">{String(cell)}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}
