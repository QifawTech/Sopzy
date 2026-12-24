import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Eye, EyeOff, KeyRound, ChefHat, ShoppingBag, BarChart3 } from "lucide-react";
import { toast } from "sonner";
import { authApi, franchiseAdminApi, storeApi } from "@/lib/api";
import { rootUrl } from "@/lib/domain";
import { roleHome } from "@/lib/permissions";
import { storeAdminHomePath } from "@/lib/storeFeatures";
import { BrandLogo } from "@/components/shared/BrandLogo";
import type { Store, UserRole } from "@/types";

export default function LoginPage() {
  const navigate = useNavigate();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const errs: Record<string, string> = {};
    if (!username.trim()) {
      errs.username = "Username is required";
    }
    if (!password) {
      errs.password = "Password is required";
    }
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent): Promise<void> => {
    e.preventDefault();
    if (!validate()) return;

    setIsLoading(true);
    try {
      const loginResponse = await authApi.login({ username, password });
      localStorage.setItem("access_token", loginResponse.access_token);
      if (loginResponse.refresh_token) {
        localStorage.setItem("refresh_token", loginResponse.refresh_token);
      }

      const profile = await authApi.getProfile();
      localStorage.setItem("user_id", profile.id);
      localStorage.setItem("is_store_admin", String(profile.is_store_admin));
      localStorage.setItem("is_super_admin", String(profile.is_super_admin));
      localStorage.setItem("is_franchise_admin", String(!!profile.is_franchise_admin));
      if (profile.franchise_id) localStorage.setItem("franchise_id", profile.franchise_id);
      localStorage.setItem("user", JSON.stringify({ email: profile.email, username: profile.username }));

      // Prefer the backend-provided role; fall back to deriving it from the legacy booleans.
      const role: UserRole | null =
        profile.role ??
        (profile.is_super_admin
          ? "super_admin"
          : profile.is_store_admin
            ? "store_admin"
            : profile.is_franchise_admin
              ? "franchise_admin"
              : null);
      if (role) {
        localStorage.setItem("user_role", role);
      }
      if (role === "franchise_admin") {
        localStorage.removeItem("store");
        localStorage.removeItem("store_id");
        localStorage.removeItem("store_name");
        try {
          const franchiseProfile = await franchiseAdminApi.getProfile();
          localStorage.setItem("franchise_name", franchiseProfile.name);
        } catch {
          // Sidebar falls back to "Franchise Admin".
        }
      } else {
        localStorage.removeItem("franchise_name");
        localStorage.removeItem("franchise_id");
      }

      let storeInfo: Partial<Store> | null = null;
      if (profile.store) {
        if (typeof profile.store === "object") {
          localStorage.setItem("store", JSON.stringify(profile.store));
          localStorage.setItem("store_id", profile.store._id);
          localStorage.setItem("store_name", profile.store.name);
          storeInfo = profile.store;
        } else {
          localStorage.setItem("store_id", profile.store);
          localStorage.setItem("store", profile.store);
          try {
            const storeData = await storeApi.getById(profile.store);
            localStorage.setItem("store", JSON.stringify(storeData));
            localStorage.setItem("store_name", storeData.name);
            storeInfo = storeData;
          } catch {
            // Store details fetch failed - store_id is still set for API calls
          }
        }
      }

      toast.success(
        <div>
          <strong>Welcome back!</strong>
          <div>Logged in successfully</div>
        </div>
      );

      navigate(role === "store_admin" ? storeAdminHomePath(storeInfo) : roleHome(role));
    } catch (err) {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail;
      toast.error(
        <div>
          <strong>Login Failed</strong>
          <div>{typeof detail === "string" ? detail : "Invalid username or password."}</div>
        </div>
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex">
      <div className="flex-1 flex flex-col bg-white">
        <div className="p-6 flex items-center justify-center lg:justify-start">
          <a href={rootUrl("/")} className="flex items-center">
            <BrandLogo height={48} />
          </a>
        </div>

        <div className="flex-1 flex items-start lg:items-center justify-center px-6 pt-4 lg:pt-0">
          <div className="w-full max-w-sm">
            <div className="mb-8 text-center">
              <h1 className="text-2xl font-bold text-heading mb-2">
                Login to your account
              </h1>
              <p className="text-subtle text-sm">
                Enter your credentials to access your store
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <div>
                <label className="block text-sm font-medium text-heading mb-1.5">
                  Username
                </label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Enter your username"
                  className="w-full px-3 py-2.5 text-sm border border-card-border rounded-lg focus:outline-none focus:ring-2 focus:ring-heading/20 focus:border-heading transition-colors"
                />
                {errors.username && (
                  <p className="text-danger text-xs mt-1">{errors.username}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-sm font-medium text-heading">Password</label>
                  <button type="button" onClick={() => toast.info("Forgot password? Contact Sopzy admin to reset your password.")} className="text-xs text-subtle hover:text-heading transition-colors">Forgot password?</button>
                </div>
                <div className="relative">
                  <input
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full px-3 py-2.5 text-sm pr-10 border border-card-border rounded-lg focus:outline-none focus:ring-2 focus:ring-heading/20 focus:border-heading transition-colors"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-subtle hover:text-heading"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {errors.password && (
                  <p className="text-danger text-xs mt-1">{errors.password}</p>
                )}
              </div>

              <button
                type="submit"
                disabled={isLoading}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold text-white bg-coral rounded-lg hover:bg-coral-hover transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <KeyRound size={16} />
                {isLoading ? "Signing in..." : "Sign in"}
              </button>
            </form>

            <p className="text-center text-sm text-subtle mt-6">
              Don't have a store?{" "}
              <a
                href="/create-store"
                className="text-heading font-medium underline transition-colors"
              >
                Create a store
              </a>
            </p>
          </div>
        </div>
      </div>

      <div className="hidden lg:flex w-[45%] bg-heading relative overflow-hidden flex-col items-center justify-center p-12">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_30%_70%,rgba(247,133,26,0.18),transparent_60%)]" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_20%,rgba(255,153,51,0.12),transparent_50%)]" />

        <div className="relative z-10 max-w-md">
          <div className="bg-white/10 backdrop-blur-sm rounded-2xl p-8 border border-white/10">
            <p className="text-coral text-sm font-medium uppercase tracking-wider mb-4">Welcome Back</p>
            <p className="text-white text-2xl font-bold leading-tight mb-3">
              Less Chaos. More Sales.
            </p>
            <p className="text-white/70 text-sm leading-relaxed">
              Sign in to manage your menu, track orders, and grow your business — all in one place.
            </p>
          </div>

          <div className="mt-8 grid grid-cols-3 gap-4">
            <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/10 text-center">
              <ChefHat size={24} className="text-coral mx-auto mb-2" />
              <p className="text-white text-xs font-medium">Menu</p>
            </div>
            <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/10 text-center">
              <ShoppingBag size={24} className="text-coral mx-auto mb-2" />
              <p className="text-white text-xs font-medium">Orders</p>
            </div>
            <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 border border-white/10 text-center">
              <BarChart3 size={24} className="text-coral mx-auto mb-2" />
              <p className="text-white text-xs font-medium">Analytics</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
