import { useState, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  Store, Eye, EyeOff, Loader2, Utensils, CreditCard, Globe,
  ImagePlus, X, Phone, ArrowRight, Check, UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import { isPhoneOtpConfigured, sendPhoneOtp, verifyPhoneOtp, resetPhoneOtp, OTP_BYPASS } from "@/lib/firebase";
import { handleImageUpload } from "@/lib/upload";
import { storeApi, foodcourtApi } from "@/lib/api";
import { rootUrl } from "@/lib/domain";
import { cn } from "@/lib/utils";
import type { StoreType } from "@/types";
import { BrandLogo } from "@/components/shared/BrandLogo";

interface FormData {
  name: string;
  type: StoreType;
  email: string;
  phone: string;
  gstin: string;
  fssai_number: string;
  address: string;
  admin_username: string;
  admin_password: string;
}

const STEPS = [
  { label: "Verify", icon: Phone },
  { label: "Store Details", icon: Store },
  { label: "Admin Setup", icon: UserPlus },
] as const;

export default function CreateStorePage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const planSlug = searchParams.get("plan") || "basic";
  const billingCycle = searchParams.get("billing") || "monthly";

  const [step, setStep] = useState(1);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState<string[]>(["", "", "", "", "", ""]);
  const [isOtpVerified, setIsOtpVerified] = useState(false);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  const [formData, setFormData] = useState<FormData>({
    name: "",
    type: "tea_shop",
    email: "",
    phone: "",
    gstin: "",
    fssai_number: "",
    address: "",
    admin_username: "",
    admin_password: "",
  });
  const [logoBase64, setLogoBase64] = useState<string>("");
  const [logoPreview, setLogoPreview] = useState<string>("");
  // Food court join: code box, hall name confirm, Yes to link.
  const [courtCode, setCourtCode] = useState("");
  const [courtName, setCourtName] = useState<string | null>(null);
  const [courtLinked, setCourtLinked] = useState(false);
  const [courtChecking, setCourtChecking] = useState(false);
  // Food Court Counter: UI-only type. Submits as restaurant + code.
  const [uiType, setUiType] = useState<string>(formData.type);
  const isCounterJoin = uiType === "food_court_counter" && courtLinked;
  const [menuFile] = useState<File | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const handleChange = (field: keyof FormData, value: string): void => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[field];
        return next;
      });
    }
  };

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = await handleImageUpload(file, setUploading);
    if (url) {
      setLogoBase64(url);
      setLogoPreview(url);
    }
  };

  const removeLogo = (): void => {
    setLogoBase64("");
    setLogoPreview("");
  };

  const checkCourtCode = async (): Promise<void> => {
    const code = courtCode.trim().toUpperCase();
    if (!code) return;
    setCourtChecking(true);
    setCourtName(null);
    setCourtLinked(false);
    try {
      const hall = await foodcourtApi.lookupCode(code);
      setCourtName(hall.name);
    } catch {
      toast.error("Invalid food court code");
    } finally {
      setCourtChecking(false);
    }
  };

  const handleSendOtp = async (): Promise<void> => {
    if (formData.phone.length !== 10) {
      setErrors({ phone: "Enter a valid 10-digit phone number" });
      return;
    }
    if (!isPhoneOtpConfigured() && !OTP_BYPASS) {
      setErrors({ phone: "Phone OTP is not configured yet" });
      return;
    }
    setErrors({});
    setIsSendingOtp(true);
    try {
      await sendPhoneOtp(formData.phone);
      setOtpSent(true);
      toast.success("OTP sent to +91 " + formData.phone);
      setTimeout(() => otpRefs.current[0]?.focus(), 100);
    } catch (err) {
      setErrors({ phone: err instanceof Error ? err.message : "Failed to send OTP" });
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleOtpChange = (index: number, value: string): void => {
    if (value && !/^\d$/.test(value)) return;
    const newOtp = [...otp];
    newOtp[index] = value;
    setOtp(newOtp);
    if (errors.otp) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next.otp;
        return next;
      });
    }
    if (value && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>): void => {
    if (e.key === "Backspace" && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>): void => {
    e.preventDefault();
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!pasted) return;
    const newOtp = [...otp];
    for (let i = 0; i < 6; i++) {
      newOtp[i] = pasted[i] || "";
    }
    setOtp(newOtp);
    const focusIdx = Math.min(pasted.length, 5);
    otpRefs.current[focusIdx]?.focus();
  };

  const handleVerifyOtp = async (): Promise<void> => {
    const enteredOtp = otp.join("");
    if (enteredOtp.length !== 6) {
      setErrors({ otp: "Enter the 6-digit OTP" });
      return;
    }
    setIsVerifyingOtp(true);
    try {
      await verifyPhoneOtp(enteredOtp);
      setIsOtpVerified(true);
      setIsVerifyingOtp(false);
      toast.success("Phone number verified!");
      setTimeout(() => setStep(2), 400);
    } catch {
      setIsVerifyingOtp(false);
      setErrors({ otp: "Invalid OTP. Check the SMS and try again." });
    }
  };

  const handleResendOtp = async (): Promise<void> => {
    setOtp(["", "", "", "", "", ""]);
    setErrors({});
    resetPhoneOtp();
    setIsSendingOtp(true);
    try {
      await sendPhoneOtp(formData.phone);
      toast.success("OTP resent to +91 " + formData.phone);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to resend OTP");
    } finally {
      setIsSendingOtp(false);
    }
    otpRefs.current[0]?.focus();
  };

  const validateStep2 = (): boolean => {
    const errs: Record<string, string> = {};
    if (!formData.name.trim()) errs.name = "Store name is required";
    if (!formData.email.trim()) errs.email = "Email is required";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email)) errs.email = "Invalid email format";
    if (uiType === "food_court_counter" && !courtLinked) errs.courtCode = "Check code and tap Yes";
    if (!isCounterJoin) {
      if (!formData.fssai_number.trim()) errs.fssai_number = "FSSAI number is required";
      if (!formData.address.trim()) errs.address = "Address is required";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const validateStep3 = (): boolean => {
    const errs: Record<string, string> = {};
    if (!formData.admin_username.trim()) errs.admin_username = "Username is required";
    if (!formData.admin_password) errs.admin_password = "Password is required";
    else if (formData.admin_password.length < 8) errs.admin_password = "Password must be at least 8 characters";
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleNext = (): void => {
    if (step === 2 && validateStep2()) {
      setStep(3);
    }
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!validateStep3()) return;

    setIsLoading(true);
    try {
      const store = await storeApi.register({
        ...formData,
        type: uiType === "food_court_counter" ? "restaurant" : formData.type,
        phone: `+91${formData.phone}`,
        logo: logoBase64 || undefined,
        court_code: isCounterJoin && courtCode.trim() ? courtCode.trim().toUpperCase() : undefined,
        subscription: { plan_slug: planSlug, billing_cycle: billingCycle },
      });
      if (menuFile) {
        await storeApi.importMenuFile(store.id, menuFile);
      }

      toast.success(
        <div>
          <strong>Store created!</strong>
          <div>You can now log in with your admin credentials.</div>
        </div>
      );
      navigate("/login");
    } catch (err) {
      const message =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        "Failed to create store. Please try again.";
      toast.error(message);
    } finally {
      setIsLoading(false);
    }
  };

  const inputClass = "w-full px-3 py-2.5 text-sm border border-card-border rounded-lg focus:outline-none focus:ring-2 focus:ring-heading/20 focus:border-heading transition-colors";

  return (
    <div className="min-h-screen flex">
      <div className="flex-1 flex flex-col bg-white">
        <div className="p-6 flex items-center justify-center lg:justify-start">
          <a href={rootUrl("/")} className="flex items-center">
            <BrandLogo height={48} />
          </a>
        </div>

        <div className="flex-1 flex items-start justify-center px-6 pb-12 overflow-y-auto">
          <div className="w-full max-w-xl">
            <div className="mb-8 text-center">
              <h1 className="text-2xl font-bold text-heading">Create your store</h1>
              <p className="text-subtle text-sm mt-2">Get started in 3 simple steps</p>
            </div>

            <div className="flex items-center justify-center mb-10 px-4">
              {STEPS.map((s, i) => {
                const stepNum = i + 1;
                const isActive = step === stepNum;
                const isCompleted = step > stepNum;
                const Icon = s.icon;
                return (
                  <div key={s.label} className="flex items-center">
                    <div className="flex flex-col items-center">
                      <div
                        className={cn(
                          "w-10 h-10 rounded-full flex items-center justify-center border-2 transition-all",
                          isCompleted && "bg-heading border-heading text-white",
                          isActive && "border-heading text-heading bg-heading/5",
                          !isActive && !isCompleted && "border-card-border text-subtle"
                        )}
                      >
                        {isCompleted ? <Check size={18} /> : <Icon size={18} />}
                      </div>
                      <span
                        className={cn(
                          "text-[10px] sm:text-xs mt-2 font-medium text-center",
                          isActive || isCompleted ? "text-heading" : "text-subtle"
                        )}
                      >
                        {s.label}
                      </span>
                    </div>
                    {i < STEPS.length - 1 && (
                      <div
                        className={cn(
                          "w-16 sm:w-24 h-0.5 mx-2 mb-5 transition-colors",
                          step > stepNum ? "bg-heading" : "bg-card-border"
                        )}
                      />
                    )}
                  </div>
                );
              })}
            </div>

            {step === 1 && (
              <div className="space-y-6">
                {/* <div className="text-center mb-2">
                  <ShieldCheck size={40} className="mx-auto text-heading mb-3" />
                  <h2 className="text-lg font-semibold text-heading">Verify your phone number</h2>
                  <p className="text-subtle text-sm mt-1">We'll send a 6-digit OTP to verify your number</p>
                </div> */}

                <div className="max-w-sm mx-auto space-y-4">
                  <div id="otp-recaptcha" />
                  <div>
                    <label className="block text-sm font-medium text-heading mb-1.5">Phone Number</label>
                    <div className="flex">
                      <span className="inline-flex items-center gap-1.5 px-3 text-sm text-heading bg-muted-bg border border-r-0 border-card-border rounded-l-lg select-none">
                        <span className="text-base leading-none">🇮🇳</span>
                        <span>+91</span>
                      </span>
                      <input
                        type="tel"
                        value={formData.phone}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, "").slice(0, 10);
                          handleChange("phone", digits);
                        }}
                        placeholder="9876543210"
                        maxLength={10}
                        disabled={isOtpVerified}
                        className={cn(inputClass, "rounded-l-none", isOtpVerified && "bg-muted-bg opacity-60")}
                      />
                    </div>
                    {errors.phone && <p className="text-danger text-xs mt-1">{errors.phone}</p>}
                  </div>

                  {!otpSent && !isOtpVerified && (
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={isSendingOtp || formData.phone.length !== 10}
                      className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-coral rounded-lg hover:bg-coral-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      {isSendingOtp ? <Loader2 size={16} className="animate-spin" /> : null}
                      {isSendingOtp ? "Sending OTP..." : "Get OTP"}
                    </button>
                  )}

                  {otpSent && !isOtpVerified && (
                    <div className="space-y-4">
                      <div>
                        <label className="block text-sm font-medium text-heading mb-2">Enter OTP</label>
                        <div className="flex justify-center gap-2">
                          {otp.map((digit, i) => (
                            <input
                              key={i}
                              ref={(el) => { otpRefs.current[i] = el; }}
                              type="text"
                              inputMode="numeric"
                              maxLength={1}
                              value={digit}
                              onChange={(e) => handleOtpChange(i, e.target.value)}
                              onKeyDown={(e) => handleOtpKeyDown(i, e)}
                              onPaste={i === 0 ? handleOtpPaste : undefined}
                              className="w-11 h-12 text-center text-lg font-semibold border border-card-border rounded-lg focus:outline-none focus:ring-2 focus:ring-heading/20 focus:border-heading transition-colors"
                            />
                          ))}
                        </div>
                        {errors.otp && <p className="text-danger text-xs mt-2 text-center">{errors.otp}</p>}
                      </div>

                      <button
                        type="button"
                        onClick={handleVerifyOtp}
                        disabled={isVerifyingOtp || otp.join("").length !== 6}
                        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-coral rounded-lg hover:bg-coral-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        {isVerifyingOtp ? <Loader2 size={16} className="animate-spin" /> : null}
                        {isVerifyingOtp ? "Verifying..." : "Verify OTP"}
                      </button>

                      <p className="text-center text-sm text-subtle">
                        Didn't receive OTP?{" "}
                        <button
                          type="button"
                          onClick={handleResendOtp}
                          disabled={isSendingOtp}
                          className="text-heading font-medium underline hover:opacity-80 disabled:opacity-50"
                        >
                          Resend
                        </button>
                      </p>
                    </div>
                  )}

                  {isOtpVerified && (
                    <div className="flex items-center gap-2 p-3 bg-green-50 border border-green-200 rounded-lg">
                      <Check size={18} className="text-success" />
                      <span className="text-sm font-medium text-success">Phone number verified</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-5">
                <div className="flex items-start gap-5">
                  <div className="shrink-0">
                    {logoPreview ? (
                      <div className="relative group">
                        <img src={logoPreview} alt="Logo preview" className="w-20 h-20 rounded-xl object-cover border-2 border-card-border" />
                        <button
                          type="button"
                          onClick={removeLogo}
                          className="absolute -top-2 -right-2 w-5 h-5 bg-heading text-white rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <X size={12} />
                        </button>
                      </div>
                    ) : (
                      <label className="w-20 h-20 rounded-xl border-2 border-dashed border-card-border flex flex-col items-center justify-center cursor-pointer hover:border-heading hover:bg-muted-bg transition-colors">
                        <ImagePlus size={20} className="text-subtle" />
                        <span className="text-[10px] text-subtle mt-1">Logo</span>
                        <input type="file" accept="image/*" onChange={handleLogoChange} className="hidden" />
                      </label>
                    )}
                  </div>

                  <div className="flex-1 space-y-1">
                    <label className="block text-sm font-medium text-heading">Store Name <span className="text-danger">*</span></label>
                    <input type="text" value={formData.name} onChange={(e) => handleChange("name", e.target.value)} placeholder="e.g. Chai Corner" className={inputClass} />
                    {errors.name && <p className="text-danger text-xs mt-1">{errors.name}</p>}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-heading mb-1.5">Store Type</label>
                    <select
                      value={uiType}
                      onChange={(e) => {
                        const v = e.target.value;
                        setUiType(v);
                        setCourtName(null);
                        setCourtLinked(false);
                        if (v !== "food_court_counter") handleChange("type", v);
                      }}
                      className={inputClass}
                    >
                      <option value="restaurant">Restaurant</option>
                      <option value="tea_shop">Tea Shop</option>
                      <option value="cafe">Cafe</option>
                      <option value="theatre">Theatre</option>
                      <option value="food_court">Food Court (hall)</option>
                      <option value="food_court_counter">Food Court Counter</option>
                    </select>
                  </div>
                  {!isCounterJoin && (
                  <div>
                    <label className="block text-sm font-medium text-heading mb-1.5">GSTIN</label>
                    <input type="text" value={formData.gstin} onChange={(e) => handleChange("gstin", e.target.value)} placeholder="Optional" className={inputClass} />
                  </div>
                  )}
                </div>

                {uiType === "food_court_counter" && (
                  <div>
                    <label className="block text-sm font-medium text-heading mb-1.5">Food court code</label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={courtCode}
                        onChange={(e) => { setCourtCode(e.target.value.toUpperCase()); setCourtName(null); setCourtLinked(false); }}
                        placeholder="FC-XXXX"
                        className={inputClass}
                      />
                      <button type="button" onClick={checkCourtCode} disabled={courtChecking || !courtCode.trim()} className="px-4 py-2.5 text-sm font-medium rounded-lg border border-card-border hover:bg-muted-bg disabled:opacity-50">
                        {courtChecking ? "..." : "Check"}
                      </button>
                    </div>
                    {courtName && !courtLinked && (
                      <div className="mt-2 p-3 rounded-lg bg-green-50 border border-green-200 flex items-center gap-2">
                        <p className="text-sm text-heading flex-1">Join <strong>{courtName}</strong>?</p>
                        <button type="button" onClick={() => setCourtLinked(true)} className="px-4 py-1.5 text-sm font-semibold rounded-lg bg-coral text-white">Yes</button>
                      </div>
                    )}
                    {courtLinked && courtName && (
                      <p className="text-xs text-green-700 mt-1.5">Linked to {courtName}. Hall sets your % after signup.</p>
                    )}
                    {errors.courtCode && <p className="text-danger text-xs mt-1">{errors.courtCode}</p>}
                  </div>
                )}

                {!isCounterJoin && (
                <div>
                  <label className="block text-sm font-medium text-heading mb-1.5">FSSAI Number <span className="text-danger">*</span></label>
                  <input type="text" value={formData.fssai_number} onChange={(e) => handleChange("fssai_number", e.target.value)} placeholder="14-digit FSSAI license number" className={inputClass} />
                  {errors.fssai_number && <p className="text-danger text-xs mt-1">{errors.fssai_number}</p>}
                </div>
                )}

                <div>
                  <label className="block text-sm font-medium text-heading mb-1.5">Email <span className="text-danger">*</span></label>
                  <input type="email" value={formData.email} onChange={(e) => handleChange("email", e.target.value)} placeholder="store@example.com" className={inputClass} />
                  {errors.email && <p className="text-danger text-xs mt-1">{errors.email}</p>}
                </div>

                {!isCounterJoin && (
                <div>
                  <label className="block text-sm font-medium text-heading mb-1.5">Address <span className="text-danger">*</span></label>
                  <textarea value={formData.address} onChange={(e) => handleChange("address", e.target.value)} placeholder="Full store address" rows={2} className={inputClass} />
                  {errors.address && <p className="text-danger text-xs mt-1">{errors.address}</p>}
                </div>
                )}

                <button
                  type="button"
                  onClick={handleNext}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-coral rounded-lg hover:bg-coral-hover transition-colors mt-2"
                >
                  Continue
                  <ArrowRight size={16} />
                </button>
              </div>
            )}

            {step === 3 && (
              <form onSubmit={handleSubmit} className="space-y-5">
                {/* <div className="text-center mb-2">
                  <h2 className="text-lg font-semibold text-heading">Set up admin credentials</h2>
                  <p className="text-subtle text-sm mt-1">These will be used to log in to your store dashboard</p>
                </div> */}

                <div>
                  <label className="block text-sm font-medium text-heading mb-1.5">Username <span className="text-danger">*</span></label>
                  <input type="text" value={formData.admin_username} onChange={(e) => handleChange("admin_username", e.target.value)} placeholder="admin" className={inputClass} />
                  {errors.admin_username && <p className="text-danger text-xs mt-1">{errors.admin_username}</p>}
                </div>

                <div>
                  <label className="block text-sm font-medium text-heading mb-1.5">Password <span className="text-danger">*</span></label>
                  <div className="relative">
                    <input type={showPassword ? "text" : "password"} value={formData.admin_password} onChange={(e) => handleChange("admin_password", e.target.value)} placeholder="Min 8 characters" className={`${inputClass} pr-10`} />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle hover:text-heading">
                      {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                    </button>
                  </div>
                  {errors.admin_password && <p className="text-danger text-xs mt-1">{errors.admin_password}</p>}
                </div>

                <button
                  type="submit"
                  disabled={isLoading || uploading}
                  className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-coral rounded-lg hover:bg-coral-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed mt-2"
                >
                  {isLoading ? <Loader2 size={16} className="animate-spin" /> : null}
                  {isLoading ? "Creating Store..." : "Create Store"}
                </button>
              </form>
            )}

            <p className="text-center text-sm text-subtle mt-8">
              Already have a store?{" "}
              <Link to="/login" className="text-heading font-medium underline transition-colors">
                Login
              </Link>
            </p>
          </div>
        </div>
      </div>

      <div className="hidden lg:flex w-[40%] bg-heading relative overflow-hidden flex-col items-center justify-center p-12">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_70%,rgba(247,133,26,0.18),transparent_60%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(255,153,51,0.12),transparent_50%)]" />

        <div className="relative z-10 max-w-sm">
          <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-8 border border-white/10">
            <p className="text-coral text-sm font-medium uppercase tracking-wider mb-4">Get Started</p>
            <p className="text-white text-2xl font-bold leading-tight mb-3">
              Less Chaos. More Sales.
            </p>
            <p className="text-white/70 text-sm leading-relaxed">
              Launch your store online and offline in minutes. Sell anywhere, manage everything in one place.
            </p>
            <div className="mt-6 pt-6 border-t border-white/10">
              <p className="text-white font-semibold">Free 14-day trial</p>
              <p className="text-white/50 text-sm">No credit card required</p>
            </div>
          </div>

          <div className="mt-8 space-y-3">
            <div className="flex items-center gap-4 bg-white/10 backdrop-blur-sm rounded-xl px-5 py-4 border border-white/10">
              <Utensils size={22} className="text-coral shrink-0" />
              <div>
                <p className="text-white text-sm font-medium">Digital Menu</p>
                <p className="text-white/50 text-xs">QR-based ordering for your customers</p>
              </div>
            </div>
            <div className="flex items-center gap-4 bg-white/10 backdrop-blur-sm rounded-xl px-5 py-4 border border-white/10">
              <CreditCard size={22} className="text-coral shrink-0" />
              <div>
                <p className="text-white text-sm font-medium">UPI Payments</p>
                <p className="text-white/50 text-xs">Accept payments via dynamic QR codes</p>
              </div>
            </div>
            <div className="flex items-center gap-4 bg-white/10 backdrop-blur-sm rounded-xl px-5 py-4 border border-white/10">
              <Globe size={22} className="text-coral shrink-0" />
              <div>
                <p className="text-white text-sm font-medium">Online Presence</p>
                <p className="text-white/50 text-xs">Your own shop page for online orders</p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
