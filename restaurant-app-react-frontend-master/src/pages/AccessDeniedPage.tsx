import { Link } from "react-router-dom";
import { ShieldOff } from "lucide-react";

export default function AccessDeniedPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 p-4">
      <ShieldOff size={48} className="text-danger" />
      <h1 className="text-2xl font-bold text-heading">Access Denied</h1>
      <p className="text-subtle text-center">You don't have permission to access this page.</p>
      <Link to="/" className="px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
        Go Home
      </Link>
    </div>
  );
}
