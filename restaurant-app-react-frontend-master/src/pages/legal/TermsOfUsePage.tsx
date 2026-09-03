import { Link } from "react-router-dom";

export default function TermsOfUsePage() {
  return (
    <>
      <h1 className="text-3xl font-bold text-heading mt-4 mb-2 text-center">Terms of Use</h1>
      <p className="text-xl font-bold text-heading mt-6 mb-6">Last updated: January 22, 2025</p>

      <div className="prose max-w-none text-heading/80 space-y-5">
        <p>
          Sopzy is a web-based platform for managing restaurants, tea shops, and cafes. We offer store management tools including menu management, order tracking, analytics, customer-facing mobile shop pages, and optional hardware (tablets, thermal printers, QR devices). Below are the Terms and Conditions governing these services:
        </p>

        <h2 className="text-xl font-bold text-heading mt-12">Introduction</h2>
        <p>
          These Terms of Service ("Terms") outline your legal rights and responsibilities when accessing or using the website at sopzy.in ("Site") and any related web applications provided by Sopzy ("the App"). By using the App, you agree to these Terms, the Privacy Policy, and the License Agreement.
        </p>
        <p>
          If you have any questions about these Terms, please contact us using the information provided at the end of this document. If you disagree with any part of these Terms, please stop using the App immediately.
        </p>

        <h2 className="text-xl font-bold text-heading mt-12">Definitions</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li><strong>Services:</strong> Includes the Sopzy web application for store management — menu management, order management, analytics dashboard, customer-facing mobile shop pages, and hardware provisioning (tablets, thermal printers, QR devices).</li>
          <li><strong>Content:</strong> Refers to materials created by Sopzy, including visual elements, interactive features, software, and aggregate data related to your account.</li>
          <li><strong>User Content:</strong> Refers to any content you upload or share via the App, such as menu items, images, store details, or order data.</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">General Rules of Conduct</h2>
        <p>Sopzy grants you a personal, non-transferable right to use the App and Services solely as described in these Terms. You agree to:</p>
        <ul className="list-disc pl-6 space-y-1">
          <li>Use the Services in compliance with applicable laws.</li>
          <li>Avoid any unauthorized access or tampering with the App.</li>
          <li>Refrain from activities such as copyright infringement or reverse engineering.</li>
        </ul>
        <p>You indemnify Sopzy against any loss or damage resulting from the misuse of the App or violation of these Terms.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Intellectual Property</h2>
        <p>Sopzy owns all intellectual property rights to the Services and Content. By submitting User Content, you grant Sopzy a perpetual, royalty-free license to use your content for any purpose, including partnerships with third parties. You remain responsible for the accuracy and legality of your content.</p>
        <p>Sopzy is not liable for third-party content or external links. We are also not responsible for any loss or damage resulting from reliance on third-party information.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Free Trial and Fees</h2>
        <p>The App offers a free 14-day trial on the Basic plan. At the end of the trial, you may choose to subscribe to a paid plan to continue using the Services.</p>
        <p>Subscription fees are non-refundable, even for partial periods. Refer to our <Link to="/digital-products-policy" className="text-heading font-medium underline">Digital Products & Subscriptions Policy</Link> for full details.</p>
        <p>Sopzy reserves the right to modify pricing and subscription plans at any time.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Hardware</h2>
        <p>Sopzy provides optional hardware (tablets, thermal printers, QR devices) along with store subscriptions. Hardware is subject to our <Link to="/return-policy" className="text-heading font-medium underline">Return & Replacement Policy</Link>.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Privacy Policy</h2>
        <p>We take your privacy seriously. By using the App, you agree to the terms outlined in our <Link to="/privacy-policy" className="text-heading font-medium underline">Privacy Policy</Link>. Sopzy will only use your personal information in accordance with this policy.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Disclaimer and Liability</h2>
        <p>The App is provided "as is" without any warranties. Sopzy disclaims liability for any indirect or consequential losses, including economic loss, goodwill damage, or service unavailability. Your statutory rights remain unaffected.</p>
        <p>If Sopzy is found liable for damages, the total liability will not exceed the amount paid for the App or associated services.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Service Suspension</h2>
        <p>Sopzy reserves the right to suspend or terminate any service with or without notice and will not be held responsible for any resulting inconvenience.</p>

        <h2 className="text-xl font-bold text-heading mt-12">General Provisions</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>Sopzy may update these Terms at any time. Continued use of the App constitutes acceptance of the updated Terms.</li>
          <li>Communication regarding your account will primarily be electronic.</li>
          <li>These Terms are governed by Indian law, with exclusive jurisdiction in Trichy, Tamil Nadu, India.</li>
          <li>If any part of these Terms is deemed invalid, the remaining provisions will continue in effect. Sopzy's failure to enforce any term does not constitute a waiver of that term.</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">Purpose of Outbound Communication</h2>
        <p>Sopzy may contact users for support, promotions, or service updates via calls or SMS. These communications will be made only after obtaining user consent.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Lead Collection & Storage</h2>
        <p>User contact details may be collected through website forms, sign-up pages, or inquiries and stored securely in our database. Sopzy ensures compliance with TRAI's Digital Consent Acquisition (DCA) guidelines.</p>

        <h2 className="text-xl font-bold text-heading mt-12">User Consent & Opt-in</h2>
        <p>By signing up or submitting their contact details, users explicitly agree to receive communications from Sopzy. Consent records are maintained and cannot be older than six months.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Opt-out Policy</h2>
        <p>Users can revoke consent anytime by contacting support or using the opt-out feature in messages.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Contact Us</h2>
        <p>For inquiries or further details, please reach out to us:</p>
        <ul className="list-none space-y-1">
          <li><strong>Email:</strong> <a href="mailto:sales@sopzy.in" className="text-heading font-medium underline">sales@sopzy.in</a></li>
          <li><strong>Phone:</strong> <a href="tel:+919965604236" className="text-heading font-medium underline">+91 9965604236</a></li>
          <li><strong>Address:</strong> Trichy, Tamil Nadu, India</li>
        </ul>
      </div>
    </>
  );
}
