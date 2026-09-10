export default function RefundPolicyPage() {
  return (
    <>
      <h1 className="text-3xl font-bold text-heading mt-4 mb-2 text-center">Refund & Cancellation Policy</h1>
      <p className="text-xl font-bold text-heading mt-6 mb-6">Effective Date: September 9, 2026</p>

      <div className="prose max-w-none text-heading/80 space-y-5">
        <p>
          Thank you for choosing SOPZY. This Refund & Cancellation Policy explains how subscription cancellations and refunds are handled for all SOPZY software and related services.
        </p>

        <h2 className="text-xl font-bold text-heading mt-12">1. Free Trial</h2>
        <p>
          SOPZY offers a 14-day free trial for eligible customers. During this period, you can evaluate the platform and determine whether it meets your business requirements.
        </p>
        <p>
          Since the trial provides full access to evaluate the product, customers are encouraged to assess all features before purchasing a paid subscription.
        </p>

        <h2 className="text-xl font-bold text-heading mt-12">2. Yearly Subscription</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>Payments made for Yearly Subscription Plans are non-refundable.</li>
          <li>Once a yearly subscription has been activated, no full or partial refund will be provided, regardless of whether the customer stops using the service after 3 months or at any other time during the subscription period.</li>
          <li>The subscription will remain active until the end of the paid billing term.</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">3. Monthly Subscription</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>Monthly subscriptions may be cancelled by the customer.</li>
          <li>To discontinue the service, customers must provide at least 30 days prior written notice before the intended cancellation date.</li>
          <li>Monthly subscription charges will continue during the notice period.</li>
          <li>No refunds will be issued for any monthly subscription payments already made.</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">4. Non-Refundable Charges</h2>
        <p>The following payments are non-refundable:</p>
        <ul className="list-disc pl-6 space-y-1">
          <li>Subscription fees (Monthly and Yearly)</li>
          <li>Setup and onboarding charges</li>
          <li>Custom development charges</li>
          <li>Domain registration and renewal fees</li>
          <li>Hosting charges</li>
          <li>Third-party service fees</li>
          <li>SMS, WhatsApp, Email, Payment Gateway, Cloud, or API usage charges</li>
          <li>Hardware supplied by SOPZY (unless covered under a separate warranty or return policy)</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">5. Exceptional Circumstances</h2>
        <p>
          Refunds, if any, will be considered solely at SOPZY&apos;s discretion in cases where required by applicable law or if SOPZY is unable to provide the subscribed service due to reasons solely attributable to SOPZY.
        </p>

        <h2 className="text-xl font-bold text-heading mt-12">6. Contact</h2>
        <p>
          For cancellation requests or billing-related queries, please contact the SOPZY support team using the official support channels provided in your subscription agreement or on the SOPZY website.
        </p>
      </div>
    </>
  );
}
