import { FormEvent, useEffect, useState } from 'react';
import {
  ArrowUpRight,
  CheckCircle2,
  Instagram,
  Mail,
  MessageCircle,
  Send,
} from 'lucide-react';
import { BRAND, SERVICE_OPTIONS, buildWhatsAppUrl } from '../data/agencyData';

interface ContactSectionProps {
  selectedService: string;
}

interface FormState {
  name: string;
  email: string;
  service: string;
  message: string;
}

interface FormErrors {
  name?: string;
  email?: string;
  message?: string;
}

export function ContactSection({ selectedService }: ContactSectionProps) {
  const [form, setForm] = useState<FormState>({
    name: '',
    email: '',
    service: selectedService || SERVICE_OPTIONS[0],
    message: '',
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [submittedData, setSubmittedData] = useState<FormState | null>(null);

  useEffect(() => {
    if (selectedService) {
      setForm((prev) => ({ ...prev, service: selectedService }));
      setSubmittedData(null);
    }
  }, [selectedService]);

  const validate = (): FormErrors => {
    const next: FormErrors = {};
    if (!form.name.trim() || form.name.trim().length < 2) {
      next.name = 'Please enter your name.';
    }
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!form.email.trim() || !emailPattern.test(form.email.trim())) {
      next.email = 'Please enter a valid email address.';
    }
    if (!form.message.trim() || form.message.trim().length < 10) {
      next.message = 'Please share a short project brief (at least 10 characters).';
    }
    return next;
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validationErrors = validate();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }
    setErrors({});
    setSubmittedData({
      name: form.name.trim(),
      email: form.email.trim(),
      service: form.service,
      message: form.message.trim(),
    });
  };

  const buildInquiryText = (data: FormState) =>
    `Hi VEXORA,\n\nName: ${data.name}\nEmail: ${data.email}\nService: ${data.service}\n\nProject Details:\n${data.message}`;

  const buildMailtoHref = (data: FormState) => {
    const subject = `VEXORA Inquiry: ${data.service} — ${data.name}`;
    return `mailto:${BRAND.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(buildInquiryText(data))}`;
  };

  const handleReset = () => {
    setSubmittedData(null);
    setForm({
      name: '',
      email: '',
      service: selectedService || SERVICE_OPTIONS[0],
      message: '',
    });
    setErrors({});
  };

  return (
    <section
      id="contact"
      className="relative py-20 sm:py-28 px-5 sm:px-8 bg-[#080808] border-t border-white/10"
    >
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          {/* Exact contact channels column */}
          <div className="lg:col-span-5">
            <p className="text-xs sm:text-sm font-medium text-[#EFFE00] mb-3 tracking-wide">
              Contact Us
            </p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-[2.65rem] leading-[1.08] tracking-tight text-white text-balance">
              Let’s build something unforgettable.
            </h2>
            <p className="mt-4 text-sm sm:text-base text-neutral-400 leading-relaxed max-w-md">
              Reach out directly on WhatsApp, Instagram, or Gmail—or fill out the project form to
              prepare your brief in seconds.
            </p>

            <div className="mt-10 divide-y divide-white/10 border-y border-white/10">
              <a
                href={BRAND.whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-4 py-5 group hover:text-[#EFFE00] transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#EFFE00] shrink-0 group-hover:bg-[#EFFE00] group-hover:text-[#050505] transition-colors">
                    <MessageCircle className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-xs text-neutral-400">WhatsApp</span>
                    <span className="block font-mono tabular-nums text-base font-medium text-white group-hover:text-[#EFFE00] truncate">
                      {BRAND.whatsappDisplay}
                    </span>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-neutral-500 group-hover:text-[#EFFE00] shrink-0" aria-hidden="true" />
              </a>

              <a
                href={BRAND.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-4 py-5 group hover:text-[#EFFE00] transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#EFFE00] shrink-0 group-hover:bg-[#EFFE00] group-hover:text-[#050505] transition-colors">
                    <Instagram className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-xs text-neutral-400">Instagram</span>
                    <span className="block text-base font-medium text-white group-hover:text-[#EFFE00] truncate">
                      {BRAND.instagramHandle}
                    </span>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-neutral-500 group-hover:text-[#EFFE00] shrink-0" aria-hidden="true" />
              </a>

              <a
                href={BRAND.emailUrl}
                className="flex items-center justify-between gap-4 py-5 group hover:text-[#EFFE00] transition-colors"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <span className="w-11 h-11 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-[#EFFE00] shrink-0 group-hover:bg-[#EFFE00] group-hover:text-[#050505] transition-colors">
                    <Mail className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <div className="min-w-0">
                    <span className="block text-xs text-neutral-400">Gmail</span>
                    <span className="block text-base font-medium text-white group-hover:text-[#EFFE00] truncate">
                      {BRAND.email}
                    </span>
                  </div>
                </div>
                <ArrowUpRight className="w-4 h-4 text-neutral-500 group-hover:text-[#EFFE00] shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>

          {/* Functional contact form column */}
          <div className="lg:col-span-7">
            <div className="vexora-glass rounded-2xl p-7 sm:p-10">
              {submittedData ? (
                <div className="py-4">
                  <div className="flex items-center gap-3 text-[#EFFE00] mb-4">
                    <CheckCircle2 className="w-6 h-6 shrink-0" aria-hidden="true" />
                    <span className="font-display font-bold text-xl text-white">
                      Brief ready to send
                    </span>
                  </div>

                  <p className="text-sm sm:text-base text-neutral-300 leading-relaxed mb-6">
                    Thanks, <span className="text-white font-semibold">{submittedData.name}</span>.
                    Your inquiry for{' '}
                    <span className="text-[#EFFE00] font-medium">{submittedData.service}</span> is
                    formatted and ready. Send it now directly via WhatsApp or Gmail for the fastest
                    response.
                  </p>

                  <div className="rounded-xl bg-[#050505]/80 border border-white/10 p-5 text-sm text-neutral-300 space-y-2 mb-7">
                    <p>
                      <span className="text-neutral-500">Email:</span> {submittedData.email}
                    </p>
                    <p>
                      <span className="text-neutral-500">Service:</span> {submittedData.service}
                    </p>
                    <p className="pt-2 border-t border-white/10 text-neutral-200 whitespace-pre-line">
                      {submittedData.message}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    <a
                      href={buildWhatsAppUrl(buildInquiryText(submittedData))}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-lg bg-[#EFFE00] text-[#050505] text-sm font-bold neon-glow-btn hover:bg-white whitespace-nowrap"
                    >
                      <MessageCircle className="w-4 h-4" aria-hidden="true" />
                      <span>Send via WhatsApp</span>
                    </a>

                    <a
                      href={buildMailtoHref(submittedData)}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-lg border border-white/15 bg-white/5 text-white text-sm font-semibold hover:border-[#EFFE00]/60 hover:text-[#EFFE00] transition-colors whitespace-nowrap"
                    >
                      <Mail className="w-4 h-4" aria-hidden="true" />
                      <span>Send via Gmail</span>
                    </a>
                  </div>

                  <button
                    type="button"
                    onClick={handleReset}
                    className="mt-5 text-xs text-neutral-400 hover:text-[#EFFE00] underline underline-offset-4 cursor-pointer"
                  >
                    Edit or start a new message
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate className="space-y-5">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                    <div>
                      <label
                        htmlFor="contact-name"
                        className="block text-xs font-medium text-neutral-300 mb-2"
                      >
                        Name
                      </label>
                      <input
                        id="contact-name"
                        type="text"
                        autoComplete="name"
                        value={form.name}
                        onChange={(e) => {
                          setForm((prev) => ({ ...prev, name: e.target.value }));
                          if (errors.name) setErrors((prev) => ({ ...prev, name: undefined }));
                        }}
                        placeholder="Your full name"
                        aria-invalid={Boolean(errors.name)}
                        className={`w-full rounded-xl bg-[#050505] border px-4 py-3 text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#EFFE00] transition-colors ${
                          errors.name ? 'border-red-400' : 'border-white/12'
                        }`}
                      />
                      {errors.name && (
                        <p role="alert" className="mt-1.5 text-xs text-red-400">
                          {errors.name}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor="contact-email"
                        className="block text-xs font-medium text-neutral-300 mb-2"
                      >
                        Email
                      </label>
                      <input
                        id="contact-email"
                        type="email"
                        autoComplete="email"
                        value={form.email}
                        onChange={(e) => {
                          setForm((prev) => ({ ...prev, email: e.target.value }));
                          if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
                        }}
                        placeholder="you@example.com"
                        aria-invalid={Boolean(errors.email)}
                        className={`w-full rounded-xl bg-[#050505] border px-4 py-3 text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#EFFE00] transition-colors ${
                          errors.email ? 'border-red-400' : 'border-white/12'
                        }`}
                      />
                      {errors.email && (
                        <p role="alert" className="mt-1.5 text-xs text-red-400">
                          {errors.email}
                        </p>
                      )}
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="contact-service"
                      className="block text-xs font-medium text-neutral-300 mb-2"
                    >
                      Service
                    </label>
                    <select
                      id="contact-service"
                      value={form.service}
                      onChange={(e) => setForm((prev) => ({ ...prev, service: e.target.value }))}
                      className="w-full rounded-xl bg-[#050505] border border-white/12 px-4 py-3 text-sm text-white focus:outline-none focus:border-[#EFFE00] transition-colors cursor-pointer"
                    >
                      {SERVICE_OPTIONS.map((option) => (
                        <option key={option} value={option} className="bg-[#0D0D0D] text-white">
                          {option}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="contact-message"
                      className="block text-xs font-medium text-neutral-300 mb-2"
                    >
                      Message
                    </label>
                    <textarea
                      id="contact-message"
                      rows={5}
                      value={form.message}
                      onChange={(e) => {
                        setForm((prev) => ({ ...prev, message: e.target.value }));
                        if (errors.message) setErrors((prev) => ({ ...prev, message: undefined }));
                      }}
                      placeholder="Tell us about your brand, goal, and preferred deadline..."
                      aria-invalid={Boolean(errors.message)}
                      className={`w-full rounded-xl bg-[#050505] border px-4 py-3 text-sm text-white placeholder:text-neutral-600 focus:outline-none focus:border-[#EFFE00] transition-colors resize-y ${
                        errors.message ? 'border-red-400' : 'border-white/12'
                      }`}
                    />
                    {errors.message && (
                      <p role="alert" className="mt-1.5 text-xs text-red-400">
                        {errors.message}
                      </p>
                    )}
                  </div>

                  <button
                    type="submit"
                    className="w-full inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-lg bg-[#EFFE00] text-[#050505] text-sm sm:text-base font-bold neon-glow-btn hover:bg-white cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EFFE00]"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    <span>Prepare Project Enquiry</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
