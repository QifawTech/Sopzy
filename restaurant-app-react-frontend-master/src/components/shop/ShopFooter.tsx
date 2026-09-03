import { Link } from "react-router-dom";
import { useStorePagesPublic } from "@/lib/queries";

interface ShopFooterProps {
  storeIdentifier: string;
  storeName: string;
}

export function ShopFooter({ storeIdentifier, storeName }: ShopFooterProps) {
  const { data: pages = [] } = useStorePagesPublic(storeIdentifier);

  if (pages.length === 0) {
    return (
      <footer className="px-4 pb-10 pt-4 text-center text-xs text-subtle dark:text-gray-500">
        © {new Date().getFullYear()} {storeName}, All rights reserved. Powered by <Link to="https://sopzy.in"><strong className="text-coral">Sopzy</strong></Link>
      </footer>
    );
  }

  return (
    <footer className="mt-2 px-4 pb-10 pt-6 border-t border-card-border dark:border-gray-800">
      <ul className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
        {pages.map((p) => (
          <li key={p._id}>
            <Link
              to={`/shop/${storeIdentifier}/page/${p.slug}`}
              className="text-xs text-subtle dark:text-gray-400 hover:text-heading dark:hover:text-white transition-colors"
            >
              {p.title}
            </Link>
          </li>
        ))}
      </ul>
      <p className="text-center text-[11px] text-subtle dark:text-gray-500 mt-4">
        © {new Date().getFullYear()} {storeName}, All rights reserved. Powered by <Link to="https://sopzy.in"><strong className="text-coral">Sopzy</strong></Link>
      </p>
    </footer>
  );
}
