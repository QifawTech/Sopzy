import { useEffect } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Loader2 } from "lucide-react";
import { useStorePageBySlug } from "@/lib/queries";
import { SafeHtml } from "@/components/shared/SafeHtml";
import { InvalidStore } from "@/components/shared/InvalidStore";
import { PoweredBySopzy } from "@/components/shared/PoweredBySopzy";

export default function StorePagePage() {
  const { store_id, slug } = useParams<{ store_id: string; slug: string }>();
  const { data: page, isLoading, isError } = useStorePageBySlug(store_id ?? "", slug ?? "");

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [slug]);

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-muted-bg">
        <Loader2 size={28} className="animate-spin text-heading" />
      </div>
    );
  }

  if (isError || !page) return <InvalidStore />;

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-10 bg-white border-b border-card-border">
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
          <Link
            to={`/shop/${store_id}`}
            className="p-1.5 -ml-1.5 rounded-md text-subtle hover:text-heading hover:bg-muted-bg transition-colors"
            aria-label="Back to shop"
          >
            <ArrowLeft size={20} />
          </Link>
          <h1 className="text-base font-semibold text-heading truncate">{page.title}</h1>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 py-6">
        <SafeHtml html={page.content} />
      </main>

      <footer className="border-t border-card-border mt-8 py-5 text-center">
        <PoweredBySopzy />
      </footer>
    </div>
  );
}
