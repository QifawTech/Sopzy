import { Link } from "react-router-dom";
import { AlertCircle } from "lucide-react";
import { PoweredBySopzy } from "@/components/shared/PoweredBySopzy";

export function InvalidStore() {
  return (
    <div className="min-h-screen flex flex-col p-4">
      <div className="flex-1 flex flex-col items-center justify-center gap-4">
        <AlertCircle size={48} className="text-danger" />
        <h1 className="text-2xl font-bold text-heading">Store Not Found</h1>
        <p className="text-subtle text-center">The store you're looking for doesn't exist or has been removed.</p>
        <Link to="/" className="px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
          Go Home
        </Link>
      </div>
      <div className="text-center pt-4">
        <PoweredBySopzy />
      </div>
    </div>
  );
}
