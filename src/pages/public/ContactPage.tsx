import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Mail, MapPin, Phone, Clock, CheckCircle2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { usePublicData } from '../../context/PublicDataContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { Button, Card, Input, Textarea } from '../../components/ui/Primitives.tsx';

export const ContactPage: React.FC = () => {
  const { data } = usePublicData();
  const [params] = useSearchParams();
  const contactInfo = data?.branding?.contactInfo || {};

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState(params.get('subject') || '');
  const [message, setMessage] = useState('');
  const [website, setWebsite] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await apiFetch('/api/public/enquiries', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, phone, subject, message, website }),
      });
      setSubmitted(true);
      toast.success('Enquiry submitted successfully.');
    } catch (err: any) {
      toast.error(err.message || 'Unable to submit enquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
      <div className="max-w-2xl mb-10">
        <p className="text-xs font-semibold uppercase tracking-wider text-[var(--aviance-cyan)]">Aviance Ghana Training Centre</p>
        <h1 className="mt-1.5 text-3xl sm:text-4xl font-bold font-display text-[var(--aviance-navy)]">Contact Us</h1>
        <p className="mt-3 text-slate-600 leading-relaxed">
          Reach our Training Centre administration for programme enquiries, facility information, or corporate training requests.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-5 space-y-6">
          <Card className="p-6 sm:p-7 space-y-5">
            <h2 className="text-lg font-bold font-display text-[var(--aviance-navy)]">Training Centre Details</h2>
            <div className="space-y-4 text-sm text-slate-600">
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#284898]/10 text-[#284898] flex items-center justify-center shrink-0">
                  <MapPin className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-semibold text-[var(--aviance-navy)]">Head Office &amp; Training Centre</p>
                  <p>{contactInfo.headOffice || 'Kotoka International Airport, Accra, Ghana'}</p>
                  <p className="text-xs text-slate-500 mt-0.5">{contactInfo.stations || 'Accra · Kumasi · Tamale'}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#00B0D8]/12 text-[#0086a6] flex items-center justify-center shrink-0">
                  <Mail className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-semibold text-[var(--aviance-navy)]">Training Enquiries Email</p>
                  <p className="break-all">{contactInfo.trainingEmail || 'training@avianceghana.com'}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#284898]/10 text-[#284898] flex items-center justify-center shrink-0">
                  <Phone className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-semibold text-[var(--aviance-navy)]">Telephone</p>
                  <p>{contactInfo.phone || '+233 (0) 302 778 023'}</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-8 h-8 rounded-lg bg-[#80C040]/15 text-[#467815] flex items-center justify-center shrink-0">
                  <Clock className="w-4 h-4" />
                </div>
                <div>
                  <p className="font-semibold text-[var(--aviance-navy)]">Office Hours</p>
                  <p>{contactInfo.officeHours || 'Monday – Friday, 08:00 – 17:00 GMT (Africa/Accra)'}</p>
                </div>
              </div>
            </div>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <Card className="p-6 sm:p-8">
            {submitted ? (
              <div className="py-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-[#80C040]/15 text-[#467815] flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h2 className="text-xl font-bold font-display text-[var(--aviance-navy)]">Enquiry Received</h2>
                <p className="text-sm text-slate-600 max-w-md mx-auto">
                  Thank you for contacting Aviance Ghana Training Centre. Authorized personnel will review your message and respond promptly.
                </p>
                <Button
                  variant="outline"
                  className="mt-4"
                  onClick={() => {
                    setSubmitted(false);
                    setSubject('');
                    setMessage('');
                  }}
                >
                  Send Another Enquiry
                </Button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-4">
                <h2 className="text-lg font-bold font-display text-[var(--aviance-navy)] mb-2">Send an Enquiry</h2>
                <div className="hidden" aria-hidden="true">
                  <label htmlFor="contact-website">Website</label>
                  <input id="contact-website" type="text" tabIndex={-1} autoComplete="off" value={website} onChange={(e) => setWebsite(e.target.value)} />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1.5">Full Name *</label>
                    <Input required value={fullName} onChange={(e) => setFullName(e.target.value)} placeholder="Your full name" />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1.5">Email Address *</label>
                    <Input required type="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@company.com" />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1.5">Telephone Number (Optional)</label>
                    <Input type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+233 ..." />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1.5">Subject *</label>
                    <Input required value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Programme or facility enquiry" />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[var(--aviance-navy)] mb-1.5">Message *</label>
                  <Textarea required rows={5} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Describe your training enquiry..." />
                </div>

                <div className="pt-2 flex justify-end">
                  <Button type="submit" loading={submitting} size="lg" className="w-full sm:w-auto">
                    <Send className="w-4 h-4" />
                    <span>Submit Enquiry</span>
                  </Button>
                </div>
              </form>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
};
