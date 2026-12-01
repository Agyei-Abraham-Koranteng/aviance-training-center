import React, { useState } from 'react';
import { ShieldCheck, Search, AlertCircle } from 'lucide-react';
import { apiFetch, formatAccraDate } from '../../lib/api.ts';
import { Button, Card, Input, StatusLabel } from '../../components/ui/Primitives.tsx';

export const VerifyCertificatePage: React.FC = () => {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim()) return;
    setLoading(true);
    setError(null);
    setResult(null);
    try {
      const data = await apiFetch(`/api/public/certificates/verify/${encodeURIComponent(code.trim())}`);
      setResult(data);
    } catch (err: any) {
      setError(err.message || 'Certificate verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-14 space-y-8">
      <div className="text-center space-y-3">
        <div className="w-12 h-12 rounded-2xl bg-[#284898]/10 text-[var(--aviance-blue)] flex items-center justify-center mx-auto">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <h1 className="text-3xl font-bold font-display text-[var(--aviance-navy)]">Certificate Verification</h1>
        <p className="text-sm text-slate-600 leading-relaxed max-w-lg mx-auto">
          Enter the Verification ID printed on an Aviance Ghana Training Centre certificate to verify its authenticity. Only minimal verification details are displayed.
        </p>
      </div>

      <Card className="p-6">
        <form onSubmit={handleVerify} className="flex flex-col sm:flex-row gap-3">
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="Enter verification ID (e.g. VER-A1B2C3D4)"
            className="font-mono uppercase"
          />
          <Button type="submit" loading={loading} size="lg" className="sm:w-auto">
            <Search className="w-4 h-4" />
            <span>Verify</span>
          </Button>
        </form>
      </Card>

      {error && (
        <Card className="p-6 border-red-200 bg-red-50/60 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-bold text-red-800">Verification Failed</p>
            <p className="text-xs text-red-700 mt-1">{error}</p>
          </div>
        </Card>
      )}

      {result && (
        <Card className="p-6 sm:p-7 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div className="space-y-1">
              <p className="text-xs text-slate-500">Verification Status</p>
              <StatusLabel status={result.verified ? 'valid' : 'revoked'} />
            </div>
            <span className="font-mono text-xs font-semibold text-[var(--aviance-blue)]">{result.verificationCode}</span>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
            <div>
              <dt className="text-xs text-slate-500">Certificate Number</dt>
              <dd className="font-mono font-semibold text-[var(--aviance-navy)] mt-0.5">{result.certificateNumber}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Issued Date</dt>
              <dd className="font-medium text-[var(--aviance-navy)] mt-0.5">{formatAccraDate(result.issuedDate)}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Recipient</dt>
              <dd className="font-semibold text-[var(--aviance-navy)] mt-0.5">{result.recipientName}</dd>
            </div>
            <div>
              <dt className="text-xs text-slate-500">Programme Completed</dt>
              <dd className="font-semibold text-[var(--aviance-navy)] mt-0.5">{result.courseTitle}</dd>
            </div>
          </dl>
        </Card>
      )}
    </div>
  );
};
