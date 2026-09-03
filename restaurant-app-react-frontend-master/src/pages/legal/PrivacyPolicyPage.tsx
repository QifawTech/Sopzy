export default function PrivacyPolicyPage() {
  return (
    <>
      <h1 className="text-3xl font-bold text-heading mt-4 mb-2 text-center">Privacy Policy</h1>
      <p className="text-xl font-bold text-heading mt-6 mb-6">Last updated: January 22, 2025</p>

      <div className="prose max-w-none text-heading/80 space-y-5">
        <p>
          We, Sopzy ("We," "Us," "Our," "Company"), are committed to protecting the privacy of all individuals who access our website and web application (collectively referred to as the "Sopzy Platforms"). Sopzy Platforms are designed to streamline restaurant and store operations, including menu management, order tracking, analytics, and customer-facing mobile shop pages.
        </p>
        <p>
          This Privacy Policy ("Policy") outlines how we collect, process, use, and safeguard your personal data. By using the Sopzy Platforms or availing of our services ("Services"), you agree to the practices described in this Policy. If you do not agree, you may choose not to use the Sopzy Platforms or Services.
        </p>
        <p>
          This Policy complies with the Information Technology Act, 2000, and aligns with global data protection standards, including the European Union General Data Protection Regulation (GDPR).
        </p>

        <h2 className="text-xl font-bold text-heading mt-12">Personal Information</h2>
        <p>We collect personal data that is essential for providing our Services or required by law. This includes but is not limited to:</p>
        <ul className="list-disc pl-6 space-y-1">
          <li>Name or Store/Business Name</li>
          <li>Email Address</li>
          <li>Phone Number</li>
          <li>Store Address</li>
          <li>Billing and payment details for subscriptions and hardware purchases made through the Sopzy Platforms</li>
        </ul>
        <p>Additionally, we may collect:</p>
        <ul className="list-disc pl-6 space-y-1">
          <li>Feedback provided through surveys, reviews, or comments</li>
          <li>Sensitive data like passwords, financial details, or other identifiers as defined by applicable laws</li>
          <li>Device information, IP address, and usage patterns on the Sopzy Platforms</li>
          <li>Location data when customers access shop pages through mobile devices</li>
          <li>Cookies and similar technologies to enhance user experience and analyze platform performance</li>
        </ul>
        <p>By providing this data, you consent to its collection, use, and sharing as per this Policy.</p>

        <h2 className="text-xl font-bold text-heading mt-12">How We Use Personal Information</h2>
        <p>Your personal data is used to:</p>
        <ul className="list-disc pl-6 space-y-1">
          <li>Deliver, improve, and personalize our Services including the store admin dashboard and customer shop pages</li>
          <li>Process subscription payments and hardware orders (tablets, thermal printers, QR devices)</li>
          <li>Communicate important updates, support, or promotional offers</li>
          <li>Comply with legal or regulatory requirements</li>
          <li>Share necessary information with trusted third-party service providers (payment gateways, delivery partners) to improve service quality</li>
        </ul>
        <p>We do not sell or rent your personal information. Any data shared with third parties will remain secure and confidential.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Your Rights</h2>
        <p>As per GDPR and other privacy laws, you have the following rights regarding your data:</p>
        <ul className="list-disc pl-6 space-y-1">
          <li><strong>Right to be informed:</strong> Receive clear information about data collection and use.</li>
          <li><strong>Right of access:</strong> Access and obtain a copy of your personal data.</li>
          <li><strong>Right to rectification:</strong> Correct any inaccuracies in your data.</li>
          <li><strong>Right to erasure:</strong> Request deletion of your data in certain circumstances.</li>
          <li><strong>Right to restrict processing:</strong> Limit how your data is processed.</li>
          <li><strong>Right to data portability:</strong> Obtain and transfer a copy of your data.</li>
          <li><strong>Right to object:</strong> Object to processing, particularly for direct marketing.</li>
          <li><strong>Rights related to automated decision-making:</strong> Avoid decisions made solely through automated processes.</li>
        </ul>
        <p>To exercise your rights, contact our Data Protection Officer at: <a href="mailto:sales@sopzy.in" className="text-heading font-medium underline">sales@sopzy.in</a></p>

        <h2 className="text-xl font-bold text-heading mt-12">Data Security</h2>
        <p>We employ industry-standard security practices to protect your data from unauthorized access, alteration, or misuse. While we take all reasonable measures, no system can guarantee complete security.</p>
        <p><strong>Note:</strong> It is your responsibility to keep your login credentials secure.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Data Retention</h2>
        <p>We retain personal data only as long as necessary to provide our Services or comply with legal obligations. Personal information will be securely deleted after 10 years from the termination of services.</p>

        <h2 className="text-xl font-bold text-heading mt-12">International Data Transfers</h2>
        <p>Your data may be processed or stored in countries outside your jurisdiction, including locations with varying data protection laws. In such cases, we ensure compliance with international data protection standards.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Third-Party Services</h2>
        <p>Certain features on the Sopzy Platforms may integrate with third-party services such as payment gateways (UPI, online payments) and delivery partners. By using these features, you agree to the privacy policies of the respective third parties.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Policy Updates</h2>
        <p>We may update this Policy from time to time. Any changes will be posted on the Sopzy Platforms and will take effect immediately upon posting. Continued use of our Services signifies your acceptance of the updated Policy.</p>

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
