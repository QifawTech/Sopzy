import { Link } from "react-router-dom";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4">
      <h1 className="text-6xl font-bold text-heading">404</h1>
      <p className="text-xl text-subtle">Page not found</p>
      <Link to="/" className="px-4 py-2.5 bg-coral text-white text-sm font-medium rounded-lg hover:bg-coral-hover transition-colors">
        Go Home
      </Link>
    </div>
  );
}
