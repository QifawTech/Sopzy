export default function DigitalProductsPolicyPage() {
  return (
    <>
      <h1 className="text-3xl font-bold text-heading mt-4 mb-2 text-center">Digital Products & Subscriptions Policy</h1>
      <p className="text-xl font-bold text-heading mt-6 mb-6">Last updated: August 25, 2025</p>

      <div className="prose max-w-none text-heading/80 space-y-5">
        <p>This policy governs the purchase and use of subscriptions and digital services offered by Sopzy. By purchasing or activating a subscription, customers agree to the following terms.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Nature of Products</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>Sopzy is a web-based SaaS platform — subscriptions provide access to the store admin dashboard, menu management, order management, analytics, and customer-facing shop pages</li>
          <li>Subscriptions are account-based and accessed via a web browser — no software downloads or installations are required</li>
          <li>Customers must review plan features before purchase</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">Refund Eligibility</h2>
        <p>Refunds are issued only in the following cases:</p>
        <ul className="list-disc pl-6 space-y-1">
          <li><strong>Duplicate Transaction</strong> – Customer is charged twice for the same subscription</li>
          <li><strong>Technical Failure</strong> – Subscription fails to activate or platform is inaccessible despite troubleshooting with Sopzy Support</li>
          <li><strong>Non-Activation</strong> – Subscription not activated within 24 hours of payment</li>
        </ul>
        <p>Activation is deemed successful once the customer can access their store admin dashboard using their registered credentials.</p>

        <p>Refunds are <strong>not</strong> granted in cases of:</p>
        <ul className="list-disc pl-6 space-y-1">
          <li>Change of mind or accidental purchase</li>
          <li>Subscriptions that have already been activated and used</li>
          <li>Incompatible device or browser due to customer oversight</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">Subscription Terms</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>Subscriptions are available in monthly and annual billing cycles</li>
          <li>Customers can manage renewals and cancellations via their Sopzy account or by contacting Support</li>
          <li>Cancellation is effective from the next billing cycle only</li>
          <li>No partial refunds for unused days/months within the current billing period</li>
          <li>A 14-day free trial is available on the Basic plan — no payment required during the trial period</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">Account & Usage</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>Each subscription is tied to a single store and is non-transferable</li>
          <li>Sharing login credentials or providing unauthorized access to third parties is strictly prohibited</li>
          <li>Any misuse or violation of terms will result in account suspension without refund</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">Final Authority</h2>
        <p>All refund or revision requests are subject to verification by Sopzy.</p>
        <p>Sopzy reserves the right to accept, reject, or modify any claim if the eligibility conditions are not met.</p>
        <p>The decision of Sopzy shall be final and binding in all cases.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Support</h2>
        <p>Technical support for subscriptions is available via Sopzy Support (7 AM – 11 PM IST).</p>
        <p>Customers are encouraged to contact support for troubleshooting before raising refund requests.</p>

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
