class LegalSection {
  final String heading;
  final List<String> paragraphs;
  final List<String> bullets;

  const LegalSection({
    required this.heading,
    this.paragraphs = const [],
    this.bullets = const [],
  });
}

class LegalDocument {
  final String title;
  final String updated;
  final List<LegalSection> sections;

  const LegalDocument({
    required this.title,
    required this.updated,
    required this.sections,
  });
}

class SopzyLegal {
  static const terms = LegalDocument(
    title: 'Terms of Use',
    updated: 'Last updated: January 22, 2025',
    sections: [
      LegalSection(
        heading: 'Introduction',
        paragraphs: [
          'Sopzy is a web-based platform for managing restaurants, tea shops, and cafes. We offer store management tools including menu management, order tracking, analytics, customer-facing mobile shop pages, and optional hardware (tablets, thermal printers, QR devices). Below are the Terms and Conditions governing these services.',
          'These Terms of Service outline your legal rights and responsibilities when accessing or using the website at sopzy.in and any related web applications provided by Sopzy. By using the App, you agree to these Terms, the Privacy Policy, and the License Agreement.',
          'If you have any questions about these Terms, please contact us using the information provided at the end of this document. If you disagree with any part of these Terms, please stop using the App immediately.',
        ],
      ),
      LegalSection(
        heading: 'Definitions',
        bullets: [
          'Services: Includes the Sopzy web application for store management - menu management, order management, analytics dashboard, customer-facing mobile shop pages, and hardware provisioning (tablets, thermal printers, QR devices).',
          'Content: Refers to materials created by Sopzy, including visual elements, interactive features, software, and aggregate data related to your account.',
          'User Content: Refers to any content you upload or share via the App, such as menu items, images, store details, or order data.',
        ],
      ),
      LegalSection(
        heading: 'General Rules of Conduct',
        paragraphs: [
          'Sopzy grants you a personal, non-transferable right to use the App and Services solely as described in these Terms. You agree to:',
        ],
        bullets: [
          'Use the Services in compliance with applicable laws.',
          'Avoid any unauthorized access or tampering with the App.',
          'Refrain from activities such as copyright infringement or reverse engineering.',
        ],
      ),
      LegalSection(
        heading: 'Indemnity',
        paragraphs: [
          'You indemnify Sopzy against any loss or damage resulting from the misuse of the App or violation of these Terms.',
        ],
      ),
      LegalSection(
        heading: 'Intellectual Property',
        paragraphs: [
          'Sopzy owns all intellectual property rights to the Services and Content. By submitting User Content, you grant Sopzy a perpetual, royalty-free license to use your content for any purpose, including partnerships with third parties. You remain responsible for the accuracy and legality of your content.',
          'Sopzy is not liable for third-party content or external links. We are also not responsible for any loss or damage resulting from reliance on third-party information.',
        ],
      ),
      LegalSection(
        heading: 'Free Trial and Fees',
        paragraphs: [
          'The App offers a free 14-day trial on the Basic plan. At the end of the trial, you may choose to subscribe to a paid plan to continue using the Services.',
          'Subscription fees are non-refundable, even for partial periods. Refer to our Digital Products & Subscriptions Policy for full details.',
          'Sopzy reserves the right to modify pricing and subscription plans at any time.',
        ],
      ),
      LegalSection(
        heading: 'Hardware',
        paragraphs: [
          'Sopzy provides optional hardware (tablets, thermal printers, QR devices) along with store subscriptions. Hardware is subject to our Return & Replacement Policy.',
        ],
      ),
      LegalSection(
        heading: 'Privacy Policy',
        paragraphs: [
          'We take your privacy seriously. By using the App, you agree to the terms outlined in our Privacy Policy. Sopzy will only use your personal information in accordance with this policy.',
        ],
      ),
      LegalSection(
        heading: 'Disclaimer and Liability',
        paragraphs: [
          'The App is provided "as is" without any warranties. Sopzy disclaims liability for any indirect or consequential losses, including economic loss, goodwill damage, or service unavailability. Your statutory rights remain unaffected.',
          'If Sopzy is found liable for damages, the total liability will not exceed the amount paid for the App or associated services.',
        ],
      ),
      LegalSection(
        heading: 'Service Suspension',
        paragraphs: [
          'Sopzy reserves the right to suspend or terminate any service with or without notice and will not be held responsible for any resulting inconvenience.',
        ],
      ),
      LegalSection(
        heading: 'General Provisions',
        bullets: [
          'Sopzy may update these Terms at any time. Continued use of the App constitutes acceptance of the updated Terms.',
          'Communication regarding your account will primarily be electronic.',
          'These Terms are governed by Indian law, with exclusive jurisdiction in Trichy, Tamil Nadu, India.',
          'If any part of these Terms is deemed invalid, the remaining provisions will continue in effect. Sopzy\'s failure to enforce any term does not constitute a waiver of that term.',
        ],
      ),
      LegalSection(
        heading: 'Purpose of Outbound Communication',
        paragraphs: [
          'Sopzy may contact users for support, promotions, or service updates via calls or SMS. These communications will be made only after obtaining user consent.',
        ],
      ),
      LegalSection(
        heading: 'Lead Collection & Storage',
        paragraphs: [
          'User contact details may be collected through website forms, sign-up pages, or inquiries and stored securely in our database. Sopzy ensures compliance with TRAI\'s Digital Consent Acquisition (DCA) guidelines.',
        ],
      ),
      LegalSection(
        heading: 'User Consent & Opt-in',
        paragraphs: [
          'By signing up or submitting their contact details, users explicitly agree to receive communications from Sopzy. Consent records are maintained and cannot be older than six months.',
        ],
      ),
      LegalSection(
        heading: 'Opt-out Policy',
        paragraphs: [
          'Users can revoke consent anytime by contacting support or using the opt-out feature in messages.',
        ],
      ),
      LegalSection(
        heading: 'Contact Us',
        paragraphs: [
          'For inquiries or further details, please reach out to us:',
          'Email: sales@sopzy.in\nPhone: +91 99656 04236\nAddress: Trichy, Tamil Nadu, India',
        ],
      ),
    ],
  );

  static const privacy = LegalDocument(
    title: 'Privacy Policy',
    updated: 'Last updated: January 22, 2025',
    sections: [
      LegalSection(
        heading: 'Overview',
        paragraphs: [
          'We, Sopzy ("We," "Us," "Our," "Company"), are committed to protecting the privacy of all individuals who access our website and web application (collectively referred to as the "Sopzy Platforms"). Sopzy Platforms are designed to streamline restaurant and store operations, including menu management, order tracking, analytics, and customer-facing mobile shop pages.',
          'This Privacy Policy outlines how we collect, process, use, and safeguard your personal data. By using the Sopzy Platforms or availing of our services, you agree to the practices described in this Policy. If you do not agree, you may choose not to use the Sopzy Platforms or Services.',
          'This Policy complies with the Information Technology Act, 2000, and aligns with global data protection standards, including the European Union General Data Protection Regulation (GDPR).',
        ],
      ),
      LegalSection(
        heading: 'Personal Information',
        paragraphs: [
          'We collect personal data that is essential for providing our Services or required by law. This includes but is not limited to:',
        ],
        bullets: [
          'Name or Store/Business Name',
          'Email Address',
          'Phone Number',
          'Store Address',
          'Billing and payment details for subscriptions and hardware purchases made through the Sopzy Platforms',
        ],
      ),
      LegalSection(
        heading: 'Additional Information',
        paragraphs: ['Additionally, we may collect:'],
        bullets: [
          'Feedback provided through surveys, reviews, or comments',
          'Sensitive data like passwords, financial details, or other identifiers as defined by applicable laws',
          'Device information, IP address, and usage patterns on the Sopzy Platforms',
          'Location data when customers access shop pages through mobile devices',
          'Cookies and similar technologies to enhance user experience and analyze platform performance',
        ],
      ),
      LegalSection(
        heading: 'Consent',
        paragraphs: [
          'By providing this data, you consent to its collection, use, and sharing as per this Policy.',
        ],
      ),
      LegalSection(
        heading: 'How We Use Personal Information',
        paragraphs: ['Your personal data is used to:'],
        bullets: [
          'Deliver, improve, and personalize our Services including the store admin dashboard and customer shop pages',
          'Process subscription payments and hardware orders (tablets, thermal printers, QR devices)',
          'Communicate important updates, support, or promotional offers',
          'Comply with legal or regulatory requirements',
          'Share necessary information with trusted third-party service providers (payment gateways, delivery partners) to improve service quality',
        ],
      ),
      LegalSection(
        heading: 'Data Sharing',
        paragraphs: [
          'We do not sell or rent your personal information. Any data shared with third parties will remain secure and confidential.',
        ],
      ),
      LegalSection(
        heading: 'Your Rights',
        paragraphs: [
          'As per GDPR and other privacy laws, you have the following rights regarding your data:',
          'To exercise your rights, contact our Data Protection Officer at sales@sopzy.in.',
        ],
        bullets: [
          'Right to be informed: Receive clear information about data collection and use.',
          'Right of access: Access and obtain a copy of your personal data.',
          'Right to rectification: Correct any inaccuracies in your data.',
          'Right to erasure: Request deletion of your data in certain circumstances.',
          'Right to restrict processing: Limit how your data is processed.',
          'Right to data portability: Obtain and transfer a copy of your data.',
          'Right to object: Object to processing, particularly for direct marketing.',
          'Rights related to automated decision-making: Avoid decisions made solely through automated processes.',
        ],
      ),
      LegalSection(
        heading: 'Data Security',
        paragraphs: [
          'We employ industry-standard security practices to protect your data from unauthorized access, alteration, or misuse. While we take all reasonable measures, no system can guarantee complete security.',
          'Note: It is your responsibility to keep your login credentials secure.',
        ],
      ),
      LegalSection(
        heading: 'Data Retention',
        paragraphs: [
          'We retain personal data only as long as necessary to provide our Services or comply with legal obligations. Personal information will be securely deleted after 10 years from the termination of services.',
        ],
      ),
      LegalSection(
        heading: 'International Data Transfers',
        paragraphs: [
          'Your data may be processed or stored in countries outside your jurisdiction, including locations with varying data protection laws. In such cases, we ensure compliance with international data protection standards.',
        ],
      ),
      LegalSection(
        heading: 'Third-Party Services',
        paragraphs: [
          'Certain features on the Sopzy Platforms may integrate with third-party services such as payment gateways (UPI, online payments) and delivery partners. By using these features, you agree to the privacy policies of the respective third parties.',
        ],
      ),
      LegalSection(
        heading: 'Policy Updates',
        paragraphs: [
          'We may update this Policy from time to time. Any changes will be posted on the Sopzy Platforms and will take effect immediately upon posting. Continued use of our Services signifies your acceptance of the updated Policy.',
        ],
      ),
      LegalSection(
        heading: 'Contact Us',
        paragraphs: [
          'For inquiries or further details, please reach out to us:',
          'Email: sales@sopzy.in\nPhone: +91 99656 04236\nAddress: Trichy, Tamil Nadu, India',
        ],
      ),
    ],
  );

  static const refund = LegalDocument(
    title: 'Refund & Cancellation Policy',
    updated: 'Effective Date: September 9, 2026',
    sections: [
      LegalSection(
        heading: 'Overview',
        paragraphs: [
          'Thank you for choosing SOPZY. This Refund & Cancellation Policy explains how subscription cancellations and refunds are handled for all SOPZY software and related services.',
        ],
      ),
      LegalSection(
        heading: 'Free Trial',
        paragraphs: [
          'SOPZY offers a 14-day free trial for eligible customers. During this period, you can evaluate the platform and determine whether it meets your business requirements.',
          'Since the trial provides full access to evaluate the product, customers are encouraged to assess all features before purchasing a paid subscription.',
        ],
      ),
      LegalSection(
        heading: 'Yearly Subscription',
        bullets: [
          'Payments made for Yearly Subscription Plans are non-refundable.',
          'Once a yearly subscription has been activated, no full or partial refund will be provided, regardless of whether the customer stops using the service after 3 months or at any other time during the subscription period.',
          'The subscription will remain active until the end of the paid billing term.',
        ],
      ),
      LegalSection(
        heading: 'Monthly Subscription',
        bullets: [
          'Monthly subscriptions may be cancelled by the customer.',
          'To discontinue the service, customers must provide at least 30 days prior written notice before the intended cancellation date.',
          'Monthly subscription charges will continue during the notice period.',
          'No refunds will be issued for any monthly subscription payments already made.',
        ],
      ),
      LegalSection(
        heading: 'Non-Refundable Charges',
        paragraphs: ['The following payments are non-refundable:'],
        bullets: [
          'Subscription fees (Monthly and Yearly)',
          'Setup and onboarding charges',
          'Custom development charges',
          'Domain registration and renewal fees',
          'Hosting charges',
          'Third-party service fees',
          'SMS, WhatsApp, Email, Payment Gateway, Cloud, or API usage charges',
          'Hardware supplied by SOPZY (unless covered under a separate warranty or return policy)',
        ],
      ),
      LegalSection(
        heading: 'Exceptional Circumstances',
        paragraphs: [
          'Refunds, if any, will be considered solely at SOPZY\'s discretion in cases where required by applicable law or if SOPZY is unable to provide the subscribed service due to reasons solely attributable to SOPZY.',
        ],
      ),
      LegalSection(
        heading: 'Contact',
        paragraphs: [
          'For cancellation requests or billing-related queries, please contact the SOPZY support team using the official support channels provided in your subscription agreement or on the SOPZY website.',
        ],
      ),
    ],
  );
}
