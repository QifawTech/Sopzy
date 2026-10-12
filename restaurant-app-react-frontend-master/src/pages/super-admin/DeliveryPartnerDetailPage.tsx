import { useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CheckCircle, XCircle, Loader2, ZoomIn } from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Breadcrumb } from "@/components/layout/Breadcrumb";
import { ImageViewer } from "@/components/shared/ImageViewer";
import { deliveryPartnerApi } from "@/lib/api";
import type { DeliveryPartner } from "@/types";

export default function DeliveryPartnerDetailPage() {
  const { partnerId } = useParams<{ partnerId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [rejectionReason, setRejectionReason] = useState("");
  const [showRejectForm, setShowRejectForm] = useState(false);
  const [imageToView, setImageToView] = useState<{ src: string; alt: string } | null>(null);

  const { data: partner, isLoading } = useQuery({
    queryKey: ["delivery-partner", partnerId],
    queryFn: () => deliveryPartnerApi.getById(partnerId!),
    enabled: !!partnerId,
  });

  const { data: trips } = useQuery({
    queryKey: ["delivery-partner-trips", partnerId],
    queryFn: () => deliveryPartnerApi.getOrders(partnerId!),
    enabled: !!partnerId,
  });

  const approveMutation = useMutation({
    mutationFn: () => deliveryPartnerApi.update(partner!.id, { is_active: true, is_approved: true }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["delivery-partner", partnerId] });
      queryClient.invalidateQueries({ queryKey: ["delivery-partners"] });
      toast.success("Delivery partner approved!");
    },
    onError: () => toast.error("Failed to approve partner"),
  });

  const rejectMutation = useMutation({
    mutationFn: () =>
      deliveryPartnerApi.update(partner!.id, {
        is_active: false,
        is_approved: false,
        rejection_reason: rejectionReason || "Rejected by admin",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["delivery-partner", partnerId] });
      queryClient.invalidateQueries({ queryKey: ["delivery-partners"] });
      toast.success("Delivery partner rejected");
      setShowRejectForm(false);
    },
    onError: () => toast.error("Failed to reject partner"),
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 size={24} className="animate-spin text-heading" />
      </div>
    );
  }

  if (!partner) {
    return (
      <div className="text-center py-12 text-subtle">
        <p>Delivery partner not found.</p>
        <button onClick={() => navigate("/admin/delivery-partners")} className="mt-2 text-coral underline">
          Back to list
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb items={[
        { label: "Admin", to: "/admin" },
        { label: "Delivery Partners", to: "/admin/delivery-partners" },
        { label: partner.name },
      ]} />

      <div className="flex items-center gap-4">
        <button
          onClick={() => navigate("/admin/delivery-partners")}
          className="p-2 hover:bg-muted-bg rounded-lg transition-colors"
        >
          <ArrowLeft size={20} className="text-heading" />
        </button>
        <h1 className="text-2xl font-semibold text-heading">Delivery Partner Details</h1>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl border border-card-border p-6 space-y-6">
            <h2 className="text-base font-semibold text-heading">Personal Information</h2>
            <div className="grid grid-cols-2 gap-4">
              <InfoField label="Full Name" value={partner.name} />
              <InfoField label="Email" value={partner.email} />
              <InfoField label="Phone" value={partner.phone} />
              <InfoField label="User ID" value={partner.user_id} />
              <InfoField label="Registered On" value={partner.created_at ? new Date(partner.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-"} />
              <InfoField label="Vehicle Type" value={partner.vehicle_type ? partner.vehicle_type.charAt(0).toUpperCase() + partner.vehicle_type.slice(1) : "-"} />
              <InfoField label="Vehicle Name" value={partner.vehicle_name || "-"} />
              <InfoField label="Aadhar Number" value={partner.aadhar_number || "-"} />
              <InfoField label="Driving License" value={partner.driving_license_number || "-"} />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-card-border p-6 space-y-6">
            <h2 className="text-base font-semibold text-heading">Documents</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {partner.aadhar_image && (
                <DocumentPreview
                  label="Aadhar Card"
                  src={partner.aadhar_image}
                  onView={() => setImageToView({ src: partner.aadhar_image!, alt: "Aadhar Card" })}
                />
              )}
              {partner.driving_license_image && (
                <DocumentPreview
                  label="Driving License"
                  src={partner.driving_license_image}
                  onView={() => setImageToView({ src: partner.driving_license_image!, alt: "Driving License" })}
                />
              )}
            </div>
          </div>

          {partner.rejection_reason && (
            <div className="bg-red-50 border border-red-200 rounded-xl p-4">
              <p className="text-xs font-semibold text-red-600 uppercase mb-1">Rejection Reason</p>
              <p className="text-sm text-red-700">{partner.rejection_reason}</p>
            </div>
          )}

          <div className="bg-white rounded-xl border border-card-border overflow-hidden">
            <div className="px-5 py-4 border-b border-card-border">
              <h3 className="text-sm font-semibold text-heading">Delivered Orders ({trips?.length ?? 0})</h3>
            </div>
            {!trips || trips.length === 0 ? (
              <p className="text-sm text-subtle text-center py-6">No deliveries yet</p>
            ) : (
              <div className="divide-y divide-card-border">
                {trips.map((o) => (
                  <button
                    key={o._id || o.order_id}
                    onClick={() => navigate(`/admin/orders/${o.order_id || o._id}`)}
                    className="w-full flex items-center justify-between px-5 py-3 hover:bg-muted-bg transition-colors text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-heading truncate">{o.order_id}</p>
                      <p className="text-xs text-subtle capitalize">{o.status}</p>
                    </div>
                    <div className="text-right shrink-0 ml-3">
                      <p className="text-sm font-semibold text-heading">{(o.rider_payout ?? 0) > 0 ? `Rs. ${o.rider_payout}` : ""}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-card-border p-6 space-y-4">
            <h2 className="text-base font-semibold text-heading">Account Status</h2>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-subtle">Approval Status</span>
                {partner.is_approved ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-green-50 text-green-700">
                    <CheckCircle size={12} /> Approved
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-yellow-50 text-yellow-700">
                    Pending
                  </span>
                )}
              </div>
              <div className="flex items-center justify-between">
                <span className="text-sm text-subtle">Account Active</span>
                {partner.is_active ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-green-50 text-green-700">
                    <CheckCircle size={12} /> Active
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium rounded-full bg-gray-100 text-gray-700">
                    <XCircle size={12} /> Inactive
                  </span>
                )}
              </div>
            </div>

            <div className="pt-4 border-t border-card-border space-y-2">
              <button
                onClick={() => approveMutation.mutate()}
                disabled={approveMutation.isPending || partner.is_approved}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
              >
                {approveMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <CheckCircle size={16} />}
                {partner.is_approved ? "Approved" : "Approve Partner"}
              </button>
              <button
                onClick={() => setShowRejectForm(!showRejectForm)}
                disabled={!partner.is_approved === false && partner.is_approved}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
              >
                <XCircle size={16} />
                Reject Partner
              </button>
            </div>

            {showRejectForm && (
              <div className="pt-4 border-t border-card-border space-y-2">
                <p className="text-sm font-medium text-heading">Rejection Reason (optional)</p>
                <textarea
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Enter reason for rejection..."
                  className="w-full px-3 py-2 text-sm border border-card-border rounded-lg resize-none focus:outline-none focus:ring-2 focus:ring-red-500"
                  rows={3}
                />
                <button
                  onClick={() => rejectMutation.mutate()}
                  disabled={rejectMutation.isPending}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-red-600 text-white text-sm font-medium rounded-lg hover:bg-red-700 transition-colors disabled:opacity-50"
                >
                  {rejectMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : null}
                  Confirm Rejection
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {imageToView && (
        <ImageViewer
          src={imageToView.src}
          alt={imageToView.alt}
          onClose={() => setImageToView(null)}
        />
      )}
    </div>
  );
}

function InfoField({ label, value }: { label: string; value: string }) {
  return (
    <div className="space-y-1">
      <p className="text-xs font-medium text-subtle uppercase">{label}</p>
      <p className="text-sm font-medium text-heading">{value || "-"}</p>
    </div>
  );
}

function DocumentPreview({ label, src, onView }: { label: string; src: string; onView: () => void }) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-subtle uppercase">{label}</p>
      <div className="relative group">
        <img
          src={src}
          alt={label}
          className="w-full h-32 object-cover rounded-lg border border-card-border cursor-pointer hover:border-coral transition-colors"
          onClick={onView}
        />
        <button
          onClick={onView}
          className="absolute inset-0 flex items-center justify-center bg-black/0 group-hover:bg-black/40 rounded-lg transition-colors"
        >
          <span className="opacity-0 group-hover:opacity-100 flex items-center gap-1 text-white text-sm font-medium transition-opacity">
            <ZoomIn size={16} /> View Full
          </span>
        </button>
      </div>
    </div>
  );
}
