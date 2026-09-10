import { Link } from "react-router-dom";
import { Instagram, Mail, Phone, MapPin } from "lucide-react";
import { BrandLogo } from "@/components/shared/BrandLogo";

export function LandingFooter() {
  return (
    <footer className="bg-white border-t border-card-border py-16">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-12">
          <div>
            <div className="flex items-center mb-4">
              <BrandLogo height={40} />
            </div>
            <p className="text-sm text-subtle leading-relaxed">
              The all-in-one platform for tea shops, restaurants, and cafes. Manage your menu, track orders, and grow your business.
            </p>
          </div>

          <div>
            <h4 className="relative inline-block text-base font-semibold text-heading mb-5 pb-2 after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-10 after:h-0.5 after:bg-coral after:rounded-full">Product</h4>
            <ul className="space-y-2">
              <li><a href="/#features" className="text-sm text-subtle hover:text-coral transition-colors">Features</a></li>
              <li><a href="/#pricing" className="text-sm text-subtle hover:text-coral transition-colors">Pricing</a></li>
              <li><a href="/#how-it-works" className="text-sm text-subtle hover:text-coral transition-colors">How It Works</a></li>
            </ul>
          </div>

          <div>
            <h4 className="relative inline-block text-base font-semibold text-heading mb-5 pb-2 after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-10 after:h-0.5 after:bg-coral after:rounded-full">Legal</h4>
            <ul className="space-y-2">
              <li><Link to="/privacy-policy" className="text-sm text-subtle hover:text-coral transition-colors">Privacy Policy</Link></li>
              <li><Link to="/terms-of-use" className="text-sm text-subtle hover:text-coral transition-colors">Terms of Use</Link></li>
              <li><Link to="/refund-policy" className="text-sm text-subtle hover:text-coral transition-colors">Refund & Cancellation</Link></li>
              {/* Temporarily hidden - uncomment to restore:
              <li><Link to="/return-policy" className="text-sm text-subtle hover:text-coral transition-colors">Return & Replacement</Link></li>
              <li><Link to="/digital-products-policy" className="text-sm text-subtle hover:text-coral transition-colors">Digital Products & Subscriptions</Link></li>
              <li><Link to="/custom-orders-policy" className="text-sm text-subtle hover:text-coral transition-colors">Custom Orders & Personalized Solutions Policy</Link></li>
              */}
            </ul>
          </div>

          <div>
            <h4 className="relative inline-block text-base font-semibold text-heading mb-5 pb-2 after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-10 after:h-0.5 after:bg-coral after:rounded-full">Contact</h4>
            <ul className="space-y-2">
              <li><a href="mailto:sales@sopzy.in" className="flex items-center gap-2 text-sm text-subtle hover:text-coral transition-colors"><Mail size={14} className="shrink-0" />sales@sopzy.in</a></li>
              <li><a href="tel:+919965604236" className="flex items-center gap-2 text-sm text-subtle hover:text-coral transition-colors"><Phone size={14} className="shrink-0" />+91 9965604236</a></li>
              <li><span className="flex items-center gap-2 text-sm text-subtle"><MapPin size={14} className="shrink-0" />Trichy, Tamil Nadu, India</span></li>
            </ul>
            <h4 className="relative inline-block text-base font-semibold text-heading mt-6 mb-4 pb-2 after:content-[''] after:absolute after:bottom-0 after:left-0 after:w-10 after:h-0.5 after:bg-coral after:rounded-full">Follow Us</h4>
            <div className="flex items-center gap-3">
              <a href="https://www.instagram.com/sopzy_india?igsh=MW1scW1heXZwMmM3Zg==" target="_blank" rel="noopener noreferrer" className="text-subtle hover:text-coral transition-colors">
                <Instagram size={20} />
              </a>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-8 border-t border-card-border text-center">
          <p className="text-sm text-subtle">
            &copy; {new Date().getFullYear()} Sopzy. All rights reserved. Powered by <strong className="text-coral">Qifaw Technologies</strong>
          </p>
        </div>
      </div>
    </footer>
  );
}
