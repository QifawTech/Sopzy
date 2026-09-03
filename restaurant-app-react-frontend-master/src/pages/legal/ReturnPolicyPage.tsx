export default function ReturnPolicyPage() {
  return (
    <>
      <h1 className="text-3xl font-bold text-heading mt-4 mb-2 text-center">Return & Replacement Policy</h1>
      <p className="text-xl font-bold text-heading mt-6 mb-6">Last updated: August 25, 2025</p>

      <div className="prose max-w-none text-heading/80 space-y-5">
        <p>At Sopzy, we aim to deliver quality products with complete customer satisfaction. This policy covers physical hardware provided along with your store subscription, including tablets, thermal printers, and QR code devices. In case you receive a defective, damaged, or incorrect product, our return and replacement policy ensures a smooth resolution.</p>

        <h2 className="text-xl font-bold text-heading mt-12">Eligibility for Return/Replacement</h2>
        <p>A request will be accepted only if:</p>
        <ul className="list-disc pl-6 space-y-1">
          <li>Raised within 7 days of delivery</li>
          <li>For DOA (Dead on Arrival) / transit damage: within 48 hours</li>
          <li>Product is unused, in original packaging, with all manuals and accessories intact</li>
          <li>Serial/IMEI numbers match the invoice and show no tampering</li>
          <li>Purchase was made directly through Sopzy (India only)</li>
          <li>Clear photos/videos are shared for defect/damage claims</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">Non-Returnable Items</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>Opened/used consumables (e.g., thermal rolls, batteries)</li>
          <li>Products showing physical damage, scratches, dents, or misuse</li>
          <li>Devices with altered software/firmware, rooted/jailbroken systems, or broken warranty seals (except DOA verification)</li>
          <li>Hardware purchased from third-party sellers</li>
          <li>Software subscriptions (covered under our <a href="/digital-products-policy" className="text-heading font-medium underline">Digital Products & Subscriptions Policy</a>)</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">Damaged, Defective, or Wrong Item</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>Must be reported within 48 hours of delivery with photos/videos</li>
          <li>Transit damage claims valid only if courier delivery was accepted with a "Damaged" remark</li>
          <li>Verified cases qualify for free replacement or correction</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">Process to Raise a Return/Replacement</h2>
        <ol className="list-decimal pl-6 space-y-2">
          <li>
            Contact Sopzy Support (7 AM – 11 PM IST) with:
            <ul className="list-disc pl-6 mt-1 space-y-1">
              <li>Order ID</li>
              <li>Product details (tablet, printer, QR device)</li>
              <li>Issue description + photos/videos evidence</li>
            </ul>
          </li>
          <li>If approved, you'll receive an RMA (Return Merchandise Authorization) ID and return instructions.</li>
          <li>Keep the product in original packaging and ensure all personal accounts are signed out.</li>
        </ol>

        <h2 className="text-xl font-bold text-heading mt-12">Shipping & Inspection</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li><strong>Our fault / DOA:</strong> Free pickup arranged by Sopzy</li>
          <li><strong>Customer remorse / wrong order:</strong> Customer to self-ship with insurance, at their cost</li>
          <li><strong>Inspection timeline:</strong> Up to 3 business days after product is received</li>
          <li><strong>Replacement dispatch:</strong> Within 2–4 days post verification</li>
          <li><strong>Refund timeline:</strong> Within 5–7 business days to the original payment method</li>
          <li>COD refunds processed via bank transfer</li>
          <li>Rejected cases: Returned to customer with a reason</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">Conditions After Return Window</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li>After 7 days of delivery, claims will be handled under the manufacturer's warranty</li>
          <li>Return/replacement is not applicable on complimentary items or promotional offers</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">Hardware Deliveries</h2>
        <p>For physical items such as tablets, thermal printers, QR devices, or setup kits provided with your store subscription:</p>
        <ul className="list-disc pl-6 space-y-1">
          <li>Orders are typically processed within 24 hours of store registration and payment confirmation</li>
          <li>Delivery time: Customers can expect to receive their hardware within 3 to 5 working days, depending on the delivery location</li>
          <li>Tracking details will be shared via registered email or WhatsApp once dispatched</li>
          <li>Any delays caused by courier service providers or external factors (such as strikes, natural calamities, or regional restrictions) are beyond Sopzy's control, but our support team will assist in tracking your parcel</li>
        </ul>

        <h2 className="text-xl font-bold text-heading mt-12">Final Authority</h2>
        <p>All return, replacement, refund, or revision requests are subject to verification by Sopzy.</p>
        <p>Sopzy reserves the right to accept, reject, or modify any claim if the eligibility conditions are not met.</p>
        <p>The decision of Sopzy shall be final and binding in all cases.</p>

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
