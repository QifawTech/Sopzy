import { useState } from "react";
import { Send } from "lucide-react";
import { toast } from "sonner";

interface ContactForm {
  name: string;
  email: string;
  phone: string;
  message: string;
}

const initialForm: ContactForm = { name: "", email: "", phone: "", message: "" };

export function ContactSection() {
  const [form, setForm] = useState<ContactForm>(initialForm);
  const [submitting, setSubmitting] = useState(false);

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void {
    setForm((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>): void {
    e.preventDefault();
    setSubmitting(true);

    // TODO: Replace with actual API call
    setTimeout(() => {
      toast.success("Message sent! We'll get back to you soon.");
      setForm(initialForm);
      setSubmitting(false);
    }, 500);
  }

  return (
    <section id="contact" className="py-20 bg-white">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center mb-12">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-coral mb-3">Contact</p>
          <h2 className="text-3xl font-bold text-heading">Have a Question? Let's Talk.</h2>
          <p className="mt-4 text-subtle max-w-2xl mx-auto">
            Have questions about the Enterprise plan or need a custom solution? We'd love to hear from you.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="bg-white rounded-xl border border-card-border p-8 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label htmlFor="contact-name" className="block text-sm font-medium text-heading mb-1.5">
                Name
              </label>
              <input
                id="contact-name"
                name="name"
                type="text"
                required
                value={form.name}
                onChange={handleChange}
                placeholder="Your name"
                className="w-full px-3 py-2.5 text-sm border border-card-border rounded-lg focus:outline-none focus:ring-2 focus:ring-heading/20 focus:border-heading transition-colors"
              />
            </div>
            <div>
              <label htmlFor="contact-email" className="block text-sm font-medium text-heading mb-1.5">
                Email
              </label>
              <input
                id="contact-email"
                name="email"
                type="email"
                required
                value={form.email}
                onChange={handleChange}
                placeholder="you@example.com"
                className="w-full px-3 py-2.5 text-sm border border-card-border rounded-lg focus:outline-none focus:ring-2 focus:ring-heading/20 focus:border-heading transition-colors"
              />
            </div>
          </div>

          <div>
            <label htmlFor="contact-phone" className="block text-sm font-medium text-heading mb-1.5">
              Phone
            </label>
            <input
              id="contact-phone"
              name="phone"
              type="tel"
              value={form.phone}
              onChange={handleChange}
              placeholder="Your phone number (optional)"
              className="w-full px-3 py-2.5 text-sm border border-card-border rounded-lg focus:outline-none focus:ring-2 focus:ring-heading/20 focus:border-heading transition-colors"
            />
          </div>

          <div>
            <label htmlFor="contact-message" className="block text-sm font-medium text-heading mb-1.5">
              Message
            </label>
            <textarea
              id="contact-message"
              name="message"
              required
              rows={4}
              value={form.message}
              onChange={handleChange}
              placeholder="Tell us about your requirements..."
              className="w-full px-3 py-2.5 text-sm border border-card-border rounded-lg focus:outline-none focus:ring-2 focus:ring-heading/20 focus:border-heading transition-colors resize-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-coral rounded-lg hover:bg-coral-hover transition-colors disabled:opacity-50"
          >
            {submitting ? "Sending..." : "Send Message"}
            {!submitting && <Send size={16} />}
          </button>
        </form>
      </div>
    </section>
  );
}
